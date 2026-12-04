# Hosting

Two pieces go online: the **indexer**, a small always-on server that computes the fairness data, and
the **app**, static files on a CDN. Do this after the mainnet deploy, because both need the factory
address. `script/deploy-mainnet.sh env` prints every value used below.

## 1. Indexer on Fly.io

The indexer is one Python process with a SQLite file. It needs a persistent disk and exactly one
machine. `indexer/Dockerfile` and `indexer/fly.toml` are ready.

1. Install the CLI and sign in: `brew install flyctl`, then `fly auth login`.
2. In `indexer/fly.toml`, fill in `FAIRIDX_FACTORY` and `FAIRIDX_FROM_BLOCK`. Optionally change `app`
   (the name becomes the URL, `https://<app>.fly.dev`) and `primary_region`.
3. From `indexer/`:
   ```bash
   fly launch --no-deploy --copy-config --name par-indexer
   fly volumes create fairidx_data --size 1
   fly secrets set FAIRIDX_RPC=<your Elysium RPC URL>
   fly deploy --ha=false
   ```
   The RPC URL is set as a secret, so it never appears in the config or the logs. The indexer logs
   only the RPC's host name.
4. Check it: `curl https://par-indexer.fly.dev/health`. Once the first sync is done, this returns
   `"ok": true` and a small `secondsSinceSync`. The first sync from the deploy block takes a moment.

**Cost:** one shared-cpu machine with 512 MB and a 1 GB volume runs a few dollars a month.

**Monitoring:** point an uptime monitor (UptimeRobot, Better Stack, or similar) at `/health`, and
alert when `ok` is false or `secondsSinceSync` goes over about 120. Health always answers 200 while
the process runs, so the host won't restart it during a long first sync. The alert is the monitor's job.

**Other hosts:** the same Dockerfile runs on Railway or Render. Mount a volume at `/data`, set the
four `FAIRIDX_*` variables, and keep it to one instance.

## 2. App on Cloudflare Pages (recommended), Netlify or Vercel

The app is a static build. All three hosts are free at this size, and configs for each are in the repo:

| Host | Config | Settings in the dashboard |
|---|---|---|
| Cloudflare Pages | `app/public/_redirects`, `_headers` | Root directory `app`, build command `npm run build`, output `dist` |
| Netlify | `netlify.toml`, plus the two files above | Picks everything up from `netlify.toml` |
| Vercel | `app/vercel.json` | Root directory `app` |

Each one:
- **Deep links:** sends every path that isn't a file to `index.html`, so links like `/app/t/0x…` open directly.
- **Caching:** caches the hashed build files for a year, but makes browsers re-check `sw.js`,
  `manifest.webmanifest` and `index.html`, so a new release reaches users who installed the app.
- **Security headers:** sends nosniff, no framing, a strict referrer policy and no device permissions.

Steps:
1. Connect the GitHub repo in the host's dashboard and set the settings above. Node version 22 comes
   from `app/.nvmrc` (or `NODE_VERSION` on Netlify).
2. Add the build variables from `app/.env.production.example`, with your factory, block and indexer URL.
   These are baked into public JavaScript, so never add a private key or a paid RPC key here. Leave
   `VITE_RPC_URL` unset to use Elysium's public RPC.
3. Deploy, then connect your domain. HTTPS is automatic, and the install prompt needs it.

Every push to `main` then redeploys the app.

## Checked before shipping

Tested locally the way it runs in production (2026-12-04):
- **Indexer config:** it ran with settings from environment variables only, listening on all
  interfaces and reachable over the network. It returned the correct fairness data for a scenario
  launch: 3 dev-linked wallets and a flagged dev-linked sale.
- **Indexer basics:** it sends the CORS header the app needs, answers HEAD on `/health`, and kept
  serving the saved data after a restart with the RPC down.
- **App:** a production build in live mode (sample mode off) opened a token deep link directly and
  showed the indexer's fairness data.

Not tested here: building the Docker image (Docker isn't installed on this machine; Fly builds it
remotely on `fly deploy`), and the hosts' own handling of `_redirects`, `_headers` and `vercel.json`.
Check a deep link and `/sw.js` headers once the site is live.
