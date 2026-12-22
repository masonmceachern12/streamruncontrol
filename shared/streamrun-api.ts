const STREAMRUN_ORIGIN = 'https://streamrun.com';
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export function isSafeId(value: string): boolean {
  return SAFE_ID_PATTERN.test(value);
}

export interface StreamrunProxyResult {
  status: number;
  ok: boolean;
  data: unknown;
  location: string | null;
}

export async function callStreamrun(
  apiKey: string,
  method: string,
  path: string,
  body?: unknown
): Promise<StreamrunProxyResult> {
  if (!path.startsWith('/api/v1/')) {
    return {
      status: 400,
      ok: false,
      data: { error: 'Invalid Streamrun API path.' },
      location: null,
    };
  }

  const headers = new Headers({
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
  });

  const init: RequestInit = {
    method,
    headers,
  };

  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    init.body = JSON.stringify(body);
  }

  const response = await fetch(`${STREAMRUN_ORIGIN}${path}`, init);
  const location = response.headers.get('location');
  const contentType = response.headers.get('content-type') || '';

  let data: unknown = null;
  if (response.status !== 204) {
    const text = await response.text();
    if (text) {
      if (contentType.includes('application/json')) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { message: text };
        }
      } else {
        try {
          data = JSON.parse(text);
        } catch {
          data = { message: text };
        }
      }
    }
  }

  return {
    status: response.status,
    ok: response.ok,
    data,
    location,
  };
}
