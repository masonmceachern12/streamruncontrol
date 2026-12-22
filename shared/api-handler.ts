import {
  createSessionToken,
  hashPassword,
  randomHex,
  timingSafeEqual,
  verifyPasswordHash,
  verifySessionToken,
} from './crypto-auth';
import { callStreamrun, isSafeId } from './streamrun-api';
import type { AuthStatus } from './types';

export interface RuntimeEnv {
  STREAMRUN_API_KEY?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  runtime: 'cloudflare' | 'node';
}

interface ClaimedAdmin {
  email: string;
  passwordHash: string;
}

interface RateEntry {
  count: number;
  resetAt: number;
}

// In-memory runtime state (ephemeral across cold starts / restarts).
// Configured environment variables / Cloudflare secrets always take precedence.
let claimedAdmin: ClaimedAdmin | null = null;
let sessionStreamrunKey: string | null = null;
let fallbackSessionSecret: string | null = null;
const loginAttempts = new Map<string, RateEntry>();

const MAX_LOGIN_ATTEMPTS = 10;
const RATE_WINDOW_MS = 15 * 60 * 1000;

function getSessionSecret(env: RuntimeEnv): string {
  const configured = env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (!fallbackSessionSecret) {
    fallbackSessionSecret = randomHex(32);
  }
  return fallbackSessionSecret;
}

function getEffectiveStreamrunKey(env: RuntimeEnv): {
  key: string | null;
  source: 'env' | 'session' | 'none';
} {
  const envKey = env.STREAMRUN_API_KEY?.trim();
  if (envKey) return { key: envKey, source: 'env' };
  if (sessionStreamrunKey) return { key: sessionStreamrunKey, source: 'session' };
  return { key: null, source: 'none' };
}

function maskKeySuffix(key: string | null): string | null {
  if (!key) return null;
  if (key.length <= 6) return '••••';
  return `••••${key.slice(-5)}`;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) return false;
  entry.count += 1;
  return true;
}

function clearRateLimit(key: string): void {
  loginAttempts.delete(key);
}

async function readJsonBody(request: Request): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; error: string }> {
  try {
    const text = await request.text();
    if (!text) return { ok: true, body: {} };
    if (text.length > 64_000) {
      return { ok: false, error: 'Request payload is too large.' };
    }
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'JSON object body required.' };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, error: 'Invalid JSON request body.' };
  }
}

function extractBearer(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function getClientKey(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function buildAuthStatus(env: RuntimeEnv): AuthStatus {
  const hasEnvPassword = Boolean(env.ADMIN_PASSWORD?.trim());
  const configured = hasEnvPassword || Boolean(claimedAdmin);
  const { key, source } = getEffectiveStreamrunKey(env);
  return {
    configured,
    requiresSetup: !configured,
    defaultEmailHint: env.ADMIN_EMAIL?.trim() || claimedAdmin?.email || null,
    streamrunConfigured: Boolean(key),
    streamrunSource: source,
    streamrunKeySuffix: maskKeySuffix(key),
    runtime: env.runtime,
  };
}

function extractRequestId(location: string | null): string | null {
  if (!location) return null;
  const match = location.match(/\/instance-requests\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

function forwardResult(result: { status: number; data: unknown; location: string | null }): Response {
  if (result.status === 204) {
    return jsonResponse({ ok: true }, 200);
  }
  const payload = result.data ?? { ok: result.status < 400 };
  if (result.location) {
    return jsonResponse(
      typeof payload === 'object' && payload !== null && !Array.isArray(payload)
        ? { ...(payload as Record<string, unknown>), location: result.location, requestId: extractRequestId(result.location) }
        : { data: payload, location: result.location, requestId: extractRequestId(result.location) },
      result.status
    );
  }
  return jsonResponse(payload, result.status);
}

const ALLOWED_ACTIONS = new Set([
  'RELOAD_OVERLAY',
  'START_PULL',
  'STOP_PULL',
  'PLAY',
  'PAUSE',
  'STOP',
  'RESTART',
]);

export async function handleApiRequest(request: Request, env: RuntimeEnv): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const secret = getSessionSecret(env);

  // Public auth status
  if (pathname === '/api/auth/status' && method === 'GET') {
    return jsonResponse(buildAuthStatus(env));
  }

  // First-run admin setup (locks immediately once claimed or when ADMIN_PASSWORD env var is set)
  if (pathname === '/api/auth/setup' && method === 'POST') {
    if (env.ADMIN_PASSWORD?.trim() || claimedAdmin) {
      return jsonResponse({ error: 'Admin account is already configured.' }, 409);
    }
    const parsed = await readJsonBody(request);
    if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);

    const email = typeof parsed.body.email === 'string' ? parsed.body.email.trim().toLowerCase() : '';
    const password = typeof parsed.body.password === 'string' ? parsed.body.password : '';
    const streamrunKey =
      typeof parsed.body.streamrunApiKey === 'string' ? parsed.body.streamrunApiKey.trim() : '';

    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Please enter a valid admin email address.' }, 400);
    }
    if (password.length < 8 || password.length > 200) {
      return jsonResponse({ error: 'Password must be at least 8 characters long.' }, 400);
    }

    const passwordHash = await hashPassword(password);
    // Double-check before atomic assignment
    if (env.ADMIN_PASSWORD?.trim() || claimedAdmin) {
      return jsonResponse({ error: 'Admin account is already configured.' }, 409);
    }
    claimedAdmin = { email, passwordHash };

    if (streamrunKey && !env.STREAMRUN_API_KEY?.trim()) {
      sessionStreamrunKey = streamrunKey;
    }

    const session = await createSessionToken(email, secret);
    return jsonResponse({
      token: session.token,
      email,
      expiresAt: session.expiresAt,
      status: buildAuthStatus(env),
    }, 201);
  }

  // Sign in
  if (pathname === '/api/auth/login' && method === 'POST') {
    const clientKey = getClientKey(request);
    if (!checkRateLimit(clientKey)) {
      return jsonResponse({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' }, 429);
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);

    const email = typeof parsed.body.email === 'string' ? parsed.body.email.trim().toLowerCase() : '';
    const password = typeof parsed.body.password === 'string' ? parsed.body.password : '';

    if (!email || !password) {
      return jsonResponse({ error: 'Email and password are required.' }, 400);
    }

    const envPassword = env.ADMIN_PASSWORD?.trim();
    const envEmail = env.ADMIN_EMAIL?.trim().toLowerCase();

    let authenticated = false;
    if (envPassword) {
      const emailOk = !envEmail || timingSafeEqual(email, envEmail);
      const passOk = timingSafeEqual(password, envPassword);
      authenticated = emailOk && passOk;
    } else if (claimedAdmin) {
      const emailOk = timingSafeEqual(email, claimedAdmin.email);
      const passOk = await verifyPasswordHash(password, claimedAdmin.passwordHash);
      authenticated = emailOk && passOk;
    } else {
      return jsonResponse({ error: 'Admin account has not been configured yet.' }, 409);
    }

    if (!authenticated) {
      return jsonResponse({ error: 'Invalid email or password.' }, 401);
    }

    clearRateLimit(clientKey);
    const session = await createSessionToken(email, secret);
    return jsonResponse({
      token: session.token,
      email,
      expiresAt: session.expiresAt,
    });
  }

  // Logout (stateless token)
  if (pathname === '/api/auth/logout' && method === 'POST') {
    return jsonResponse({ ok: true });
  }

  // Everything below requires a verified Bearer session token
  const token = extractBearer(request);
  const session = token ? await verifySessionToken(token, secret) : null;
  if (!session) {
    return jsonResponse({ error: 'Authentication required.' }, 401);
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    return jsonResponse({
      email: session.email,
      expiresAt: session.exp,
      status: buildAuthStatus(env),
    });
  }

  // Authenticated settings routes
  if (pathname === '/api/settings/status' && method === 'GET') {
    return jsonResponse(buildAuthStatus(env));
  }

  if (pathname === '/api/settings/streamrun-key' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);

    const apiKey = typeof parsed.body.apiKey === 'string' ? parsed.body.apiKey.trim() : '';
    if (env.STREAMRUN_API_KEY?.trim()) {
      return jsonResponse(
        { error: 'STREAMRUN_API_KEY is managed by server environment secrets and cannot be overridden here.' },
        409
      );
    }
    sessionStreamrunKey = apiKey || null;
    return jsonResponse(buildAuthStatus(env));
  }

  // Streamrun REST API v1 proxy routes
  if (!pathname.startsWith('/api/streamrun/')) {
    return jsonResponse({ error: 'API route not found.' }, 404);
  }

  const { key: apiKey } = getEffectiveStreamrunKey(env);
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'Streamrun API key is not configured. Add STREAMRUN_API_KEY in your server secrets or set it in Cloudflare & Settings.',
        code: 'STREAMRUN_KEY_MISSING',
      },
      503
    );
  }

  try {
    const sub = pathname.slice('/api/streamrun'.length);

    // Credits
    if (sub === '/credits' && method === 'GET') {
      return forwardResult(await callStreamrun(apiKey, 'GET', '/api/v1/credits'));
    }

    // Streamrun Go
    if (sub === '/go' && method === 'GET') {
      return forwardResult(await callStreamrun(apiKey, 'GET', '/api/v1/go'));
    }
    if (sub === '/go/start' && method === 'POST') {
      return forwardResult(await callStreamrun(apiKey, 'POST', '/api/v1/go/start'));
    }
    if (sub === '/go/stop' && method === 'POST') {
      return forwardResult(await callStreamrun(apiKey, 'POST', '/api/v1/go/stop'));
    }

    // Configurations
    if (sub === '/configurations' && method === 'GET') {
      return forwardResult(await callStreamrun(apiKey, 'GET', '/api/v1/configurations'));
    }
    let m = sub.match(/^\/configurations\/([^/]+)$/);
    if (m && method === 'GET') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid configuration ID.' }, 400);
      return forwardResult(await callStreamrun(apiKey, 'GET', `/api/v1/configurations/${encodeURIComponent(m[1])}`));
    }
    m = sub.match(/^\/configurations\/([^/]+)\/instances$/);
    if (m && method === 'GET') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid configuration ID.' }, 400);
      return forwardResult(
        await callStreamrun(apiKey, 'GET', `/api/v1/configurations/${encodeURIComponent(m[1])}/instances`)
      );
    }
    if (m && method === 'POST') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid configuration ID.' }, 400);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const payload: Record<string, unknown> = {};
      if (typeof parsed.body.autoStop === 'boolean') {
        payload.autoStop = parsed.body.autoStop;
      }
      if (typeof parsed.body.count === 'number' && Number.isInteger(parsed.body.count) && parsed.body.count >= 1 && parsed.body.count <= 10) {
        payload.count = parsed.body.count;
      }
      return forwardResult(
        await callStreamrun(apiKey, 'POST', `/api/v1/configurations/${encodeURIComponent(m[1])}/instances`, payload)
      );
    }

    // Instance requests
    m = sub.match(/^\/instance-requests\/([^/]+)$/);
    if (m && method === 'GET') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid request ID.' }, 400);
      return forwardResult(
        await callStreamrun(apiKey, 'GET', `/api/v1/instance-requests/${encodeURIComponent(m[1])}`)
      );
    }

    // Instances
    if (sub === '/instances' && method === 'GET') {
      return forwardResult(await callStreamrun(apiKey, 'GET', '/api/v1/instances'));
    }
    if (sub === '/instances' && method === 'DELETE') {
      return forwardResult(await callStreamrun(apiKey, 'DELETE', '/api/v1/instances'));
    }
    m = sub.match(/^\/instances\/([^/]+)$/);
    if (m && method === 'GET') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid instance ID.' }, 400);
      return forwardResult(await callStreamrun(apiKey, 'GET', `/api/v1/instances/${encodeURIComponent(m[1])}`));
    }
    if (m && method === 'DELETE') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid instance ID.' }, 400);
      return forwardResult(await callStreamrun(apiKey, 'DELETE', `/api/v1/instances/${encodeURIComponent(m[1])}`));
    }
    m = sub.match(/^\/instances\/([^/]+)\/restart$/);
    if (m && method === 'POST') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid instance ID.' }, 400);
      return forwardResult(
        await callStreamrun(apiKey, 'POST', `/api/v1/instances/${encodeURIComponent(m[1])}/restart`)
      );
    }

    // Switches
    m = sub.match(/^\/instances\/([^/]+)\/switches$/);
    if (m && method === 'GET') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid instance ID.' }, 400);
      return forwardResult(
        await callStreamrun(apiKey, 'GET', `/api/v1/instances/${encodeURIComponent(m[1])}/switches`)
      );
    }
    m = sub.match(/^\/instances\/([^/]+)\/switches\/([^/]+)$/);
    if (m && method === 'PUT') {
      if (!isSafeId(m[1]) || !isSafeId(m[2])) return jsonResponse({ error: 'Invalid switch identifier.' }, 400);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const activeInput = parsed.body.activeInput;
      if (typeof activeInput !== 'number' || !Number.isInteger(activeInput) || activeInput < 0 || activeInput > 64) {
        return jsonResponse({ error: 'activeInput must be an integer between 0 and 64.' }, 400);
      }
      return forwardResult(
        await callStreamrun(
          apiKey,
          'PUT',
          `/api/v1/instances/${encodeURIComponent(m[1])}/switches/${encodeURIComponent(m[2])}`,
          { activeInput }
        )
      );
    }

    // BRB
    m = sub.match(/^\/instances\/([^/]+)\/brb$/);
    if (m && method === 'GET') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid instance ID.' }, 400);
      return forwardResult(await callStreamrun(apiKey, 'GET', `/api/v1/instances/${encodeURIComponent(m[1])}/brb`));
    }
    if (m && (method === 'PUT' || method === 'POST')) {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid instance ID.' }, 400);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const active = parsed.body.active;
      if (typeof active !== 'boolean') {
        return jsonResponse({ error: 'active must be a boolean.' }, 400);
      }
      return forwardResult(
        await callStreamrun(apiKey, 'PUT', `/api/v1/instances/${encodeURIComponent(m[1])}/brb`, { active })
      );
    }

    // Outputs
    m = sub.match(/^\/instances\/([^/]+)\/outputs$/);
    if (m && method === 'PATCH') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid instance ID.' }, 400);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const desiredState = parsed.body.desiredState;
      if (desiredState !== 'LIVE' && desiredState !== 'OFFLINE') {
        return jsonResponse({ error: 'desiredState must be LIVE or OFFLINE.' }, 400);
      }
      return forwardResult(
        await callStreamrun(apiKey, 'PATCH', `/api/v1/instances/${encodeURIComponent(m[1])}/outputs`, {
          desiredState,
        })
      );
    }
    m = sub.match(/^\/instances\/([^/]+)\/outputs\/([^/]+)$/);
    if (m && method === 'PATCH') {
      if (!isSafeId(m[1]) || !isSafeId(m[2])) return jsonResponse({ error: 'Invalid output identifier.' }, 400);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const desiredState = parsed.body.desiredState;
      if (desiredState !== 'LIVE' && desiredState !== 'OFFLINE') {
        return jsonResponse({ error: 'desiredState must be LIVE or OFFLINE.' }, 400);
      }
      return forwardResult(
        await callStreamrun(
          apiKey,
          'PATCH',
          `/api/v1/instances/${encodeURIComponent(m[1])}/outputs/${encodeURIComponent(m[2])}`,
          { desiredState }
        )
      );
    }
    m = sub.match(/^\/instances\/([^/]+)\/outputs\/([^/]+)\/destinations\/([^/]+)$/);
    if (m && method === 'PATCH') {
      if (!isSafeId(m[1]) || !isSafeId(m[2]) || !isSafeId(m[3])) {
        return jsonResponse({ error: 'Invalid output destination identifier.' }, 400);
      }
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const desiredState = parsed.body.desiredState;
      if (desiredState !== 'LIVE' && desiredState !== 'OFFLINE') {
        return jsonResponse({ error: 'desiredState must be LIVE or OFFLINE.' }, 400);
      }
      return forwardResult(
        await callStreamrun(
          apiKey,
          'PATCH',
          `/api/v1/instances/${encodeURIComponent(m[1])}/outputs/${encodeURIComponent(m[2])}/destinations/${encodeURIComponent(m[3])}`,
          { desiredState }
        )
      );
    }

    // Instance Actions
    m = sub.match(/^\/instances\/([^/]+)\/actions$/);
    if (m && method === 'POST') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid instance ID.' }, 400);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const elementId = typeof parsed.body.elementId === 'string' ? parsed.body.elementId.trim() : '';
      const action = typeof parsed.body.action === 'string' ? parsed.body.action.trim().toUpperCase() : '';
      if (!elementId || !isSafeId(elementId)) {
        return jsonResponse({ error: 'A valid elementId is required.' }, 400);
      }
      if (!ALLOWED_ACTIONS.has(action)) {
        return jsonResponse({ error: 'Unsupported runtime action.' }, 400);
      }
      const params =
        parsed.body.params && typeof parsed.body.params === 'object' && !Array.isArray(parsed.body.params)
          ? parsed.body.params
          : {};
      return forwardResult(
        await callStreamrun(apiKey, 'POST', `/api/v1/instances/${encodeURIComponent(m[1])}/actions`, {
          elementId,
          action,
          params,
        })
      );
    }

    // Destinations
    if (sub === '/destinations/platforms' && method === 'GET') {
      return forwardResult(await callStreamrun(apiKey, 'GET', '/api/v1/destinations/platforms'));
    }
    if (sub === '/destinations' && method === 'GET') {
      return forwardResult(await callStreamrun(apiKey, 'GET', '/api/v1/destinations'));
    }
    if (sub === '/destinations' && method === 'POST') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const name = typeof parsed.body.name === 'string' ? parsed.body.name.trim() : '';
      const platform = typeof parsed.body.platform === 'string' ? parsed.body.platform.trim() : '';
      if (!name || !platform) {
        return jsonResponse({ error: 'Both platform and name are required.' }, 400);
      }
      const payload: Record<string, unknown> = { platform, name };
      const urlVal =
        typeof parsed.body.url === 'string' && parsed.body.url.trim()
          ? parsed.body.url.trim()
          : typeof parsed.body.rtmpUrl === 'string' && parsed.body.rtmpUrl.trim()
          ? parsed.body.rtmpUrl.trim()
          : '';
      if (urlVal) payload.url = urlVal;
      if (typeof parsed.body.streamKey === 'string' && parsed.body.streamKey.trim()) {
        payload.streamKey = parsed.body.streamKey.trim();
      }
      if (typeof parsed.body.streamKey2 === 'string' && parsed.body.streamKey2.trim()) {
        payload.streamKey2 = parsed.body.streamKey2.trim();
      }
      return forwardResult(await callStreamrun(apiKey, 'POST', '/api/v1/destinations', payload));
    }
    m = sub.match(/^\/destinations\/([^/]+)$/);
    if (m && method === 'PUT') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid destination ID.' }, 400);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
      const payload: Record<string, unknown> = { ...parsed.body };
      if (typeof payload.name === 'string') payload.name = payload.name.trim();
      if (typeof payload.platform === 'string') payload.platform = payload.platform.trim();
      if (typeof payload.url === 'string') {
        payload.url = payload.url.trim();
        if (!payload.url) delete payload.url;
      }
      if ('rtmpUrl' in payload) {
        if (!payload.url && typeof payload.rtmpUrl === 'string' && payload.rtmpUrl.trim()) {
          payload.url = payload.rtmpUrl.trim();
        }
        delete payload.rtmpUrl;
      }
      if (typeof payload.streamKey === 'string') {
        payload.streamKey = payload.streamKey.trim();
        if (!payload.streamKey) delete payload.streamKey;
      }
      if (typeof payload.streamKey2 === 'string') {
        payload.streamKey2 = payload.streamKey2.trim();
        if (!payload.streamKey2) delete payload.streamKey2;
      }
      return forwardResult(
        await callStreamrun(apiKey, 'PUT', `/api/v1/destinations/${encodeURIComponent(m[1])}`, payload)
      );
    }
    if (m && method === 'DELETE') {
      if (!isSafeId(m[1])) return jsonResponse({ error: 'Invalid destination ID.' }, 400);
      return forwardResult(await callStreamrun(apiKey, 'DELETE', `/api/v1/destinations/${encodeURIComponent(m[1])}`));
    }

    return jsonResponse({ error: 'Streamrun route not found.' }, 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Streamrun API.';
    return jsonResponse({ error: message }, 502);
  }
}
