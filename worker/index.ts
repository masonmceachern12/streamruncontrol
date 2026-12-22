import { handleApiRequest, type RuntimeEnv } from '../shared/api-handler';

interface WorkerAssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  ASSETS: WorkerAssetsBinding;
  STREAMRUN_API_KEY?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      const runtimeEnv: RuntimeEnv = {
        STREAMRUN_API_KEY: env.STREAMRUN_API_KEY,
        ADMIN_EMAIL: env.ADMIN_EMAIL,
        ADMIN_PASSWORD: env.ADMIN_PASSWORD,
        SESSION_SECRET: env.SESSION_SECRET,
        runtime: 'cloudflare',
      };
      return handleApiRequest(request, runtimeEnv);
    }

    // Serve built SPA assets via Cloudflare Workers Static Assets binding
    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status === 404 && request.method === 'GET') {
      const indexUrl = new URL('/index.html', url.origin);
      return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    }
    return assetResponse;
  },
};
