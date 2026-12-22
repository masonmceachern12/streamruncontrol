# Stream Run Controller from PWXGlobal

Authenticated broadcast control dashboard for [Streamrun](https://streamrun.com/) built with React, Vite, Tailwind CSS, Express (local/container dev), and Cloudflare Workers (production GitHub build deployment).

## Features

- **Protected Login System** — Server-verified admin authentication using Web Crypto PBKDF2-SHA256 hashing and HMAC-SHA256 signed `Authorization: Bearer` tokens.
- **Streamrun Go Control** — Start, stop, inspect, switch inputs, and toggle BRB mode on your active Streamrun Go session.
- **Configurations & Launching** — Browse configurations, launch instances with optional `autoStop` control, and track queued launch requests.
- **Live Instance Control** — Switch active inputs, toggle BRB, control outputs/destinations (`LIVE` / `OFFLINE`), restart/stop instances, and trigger runtime element actions (`RELOAD_OVERLAY`, `START_PULL`, `STOP_PULL`, `PLAY`, `PAUSE`, `STOP`, `RESTART`).
- **Destinations Management** — Full CRUD over saved streaming destinations plus predefined platform lookup.
- **Credits Monitoring** — Real-time remaining credit balance and accrued running stream costs.
- **Cloudflare Workers Ready** — Includes `wrangler.toml`, `worker/index.ts`, and `.github/workflows/deploy-cloudflare.yml`.

## Environment Variables & Secrets

Never commit API keys or passwords to Git. Configure these server-side variables/secrets:

| Variable | Purpose |
| --- | --- |
| `STREAMRUN_API_KEY` | Streamrun REST API key (`https://streamrun.com/api/v1`) |
| `ADMIN_EMAIL` | Admin sign-in email |
| `ADMIN_PASSWORD` | Admin sign-in password (or use first-run setup in local preview) |
| `SESSION_SECRET` | Random 32+ character secret used to sign session tokens |

### Deploying to Cloudflare Workers via GitHub

1. Push this repository to GitHub.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git**, select the repo:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
3. Add encrypted secrets in **Settings → Variables and Secrets** (or via CLI):
   ```bash
   npx wrangler secret put STREAMRUN_API_KEY
   npx wrangler secret put ADMIN_EMAIL
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put SESSION_SECRET
   ```
4. *(Optional)* Use `.github/workflows/deploy-cloudflare.yml` by adding `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to your GitHub repository secrets.
