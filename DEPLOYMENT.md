# Deployment Guide — Reneplane Calling Agent (₹0 paths first)

> **The honest free/paid line:** the software, demo, dashboard, hosting on free tiers,
> and AI models (browser speech, Ollama, Whisper, Piper/Kokoro, built-in rule brain) can
> all be **₹0**. A real phone number and real call minutes are **paid** to the telephony
> provider (Exotel / Plivo / Twilio) — provider trial credits may cover your first test
> call, but there is no such thing as free live phone calling. Anyone promising that is
> hiding a bill somewhere.

Pick ONE path. Path A is for testing today; Path D is true 24/7 production for ₹0.

| Path | Cost | Best for | Catch |
|---|---|---|---|
| A. Local laptop | ₹0 | First test, demo | Only runs while laptop is on |
| B. Render free | ₹0 | Public demo link | Sleeps after ~15 min idle, ~1 min wake — bad for inbound webhooks |
| C. Cloudflare Pages | ₹0 | Static demo/dashboard pages | No server/API — live data needs the Node server somewhere |
| D. Oracle Cloud Always Free VM | ₹0 | **Real production, 24/7** | Card required for identity verification (not charged on Always Free) |
| E. Laptop + Cloudflare Tunnel | ₹0 | First real test call | Laptop must stay on during calls |

---

## Path A — Local (₹0, 2 minutes)

1. Install Node.js 20+ from https://nodejs.org (LTS).
2. Download/clone this repo, open a terminal in its folder.
3. Run:
   ```bash
   node server/src/index.js
   ```
   No `npm install` — zero dependencies.
4. Open http://localhost:8787 (dialer) and http://localhost:8787/dashboard
   (Agent Speech Dashboard — watch what the agent says, live).
5. Enter a number, tick consent, press **Dial**. Simulation mode: no real phone rings;
   reply by mic, typing, or quick-reply chips. Agent speaks aloud in the browser.

Optional Docker instead: `docker compose up --build` → same URLs.

## Path B — Render free (₹0 public demo)

1. Push this repo to GitHub (public or private).
2. Go to https://render.com → sign up (GitHub login is easiest).
3. **New + → Blueprint** → connect the repo → Render reads `render.yaml` automatically.
   (Or **New + → Web Service** → repo → Runtime: Node, Build: *(leave empty)*,
   Start: `node server/src/index.js`, Plan: **Free**.)
4. In the service → **Environment** tab, add:
   - `ADMIN_TOKEN` = a long random password you invent (protects the Dial API)
   - `PUBLIC_BASE_URL` = `https://reneplane-calling-agent.onrender.com` (your Render URL)
   - `CORS_ORIGINS` = same URL
5. Deploy. Open your Render URL → dialer; `/dashboard` → speech dashboard.
6. ⚠️ Free tier sleeps after ~15 minutes without traffic and takes ~1 minute to wake.
   Fine for demos and outbound test calls you trigger yourself. **Not** reliable for
   inbound provider webhooks (the provider may time out while it wakes). For real
   client calls use Path D.

## Path C — Cloudflare Pages free (static pages only)

Use this to host the dialer/dashboard **pages** free with a fast global CDN, while the
Node server runs elsewhere (Path D/E). Pages alone cannot dial or stream live data.

1. https://dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git**.
2. Pick this repo. Build command: *(none)*. Build output directory: `public`.
3. Deploy → you get `https://reneplane-calling-agent.pages.dev` (dialer) and
   `/dashboard.html`. Note: API calls (`/api/...`) will fail on Pages alone — the pages
   show a clear "server not reachable" message. For full function, run the server
   (Path D) and point your domain at it instead; Pages is optional.

## Path D — Oracle Cloud Always Free VM (₹0, true 24/7 production) ⭐

1. Sign up at https://www.oracle.com/cloud/free/ — a card is required for identity
   verification; Always Free resources are not charged. Choose a home region near India
   (e.g. Mumbai/Hyderabad) — **this cannot be changed later**.
2. Console → **Compute → Instances → Create instance**:
   - Image: **Ubuntu 22.04/24.04** (Canonical)
   - Shape: **VM.Standard.A1.Flex** (Ampere, Always Free — up to 4 OCPU / 24 GB total)
     or VM.Standard.E2.1.Micro (Always Free).
   - Add your SSH public key (or download the generated private key).
3. Networking: in the instance's VCN → Security List → add **Ingress rules**:
   TCP 80 and TCP 443 from `0.0.0.0/0` (SSH 22 is usually already open).
4. SSH in and install Node + clone:
   ```bash
   ssh ubuntu@YOUR_VM_PUBLIC_IP
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs git
   git clone https://github.com/komminarevanthchowdary/reneplane-calling-agent.git
   cd reneplane-calling-agent
   cp .env.example .env   # then edit: nano .env
   ```
5. In `.env` set at minimum: `ADMIN_TOKEN=...`, `ENFORCE_CALLING_HOURS=true`,
   `PUBLIC_BASE_URL=https://YOUR_DOMAIN`, `CORS_ORIGINS=https://YOUR_DOMAIN`.
6. Keep it running forever with systemd:
   ```bash
   sudo tee /etc/systemd/system/reneplane-calling-agent.service >/dev/null <<'EOF'
   [Unit]
   Description=Reneplane Calling Agent
   After=network.target
   [Service]
   WorkingDirectory=/home/ubuntu/reneplane-calling-agent
   EnvironmentFile=/home/ubuntu/reneplane-calling-agent/.env
   ExecStart=/usr/bin/node server/src/index.js
   Restart=always
   User=ubuntu
   [Install]
   WantedBy=multi-user.target
   EOF
   sudo systemctl daemon-reload
   sudo systemctl enable --now reneplane-calling-agent
   curl http://localhost:8787/health
   ```
7. HTTPS (required for provider webhooks + browser mic): point your domain's DNS
   A record at the VM IP, then install Caddy (free auto-HTTPS):
   ```bash
   sudo apt-get install -y caddy
   echo 'YOUR_DOMAIN { reverse_proxy localhost:8787 }' | sudo tee /etc/caddy/Caddyfile
   sudo systemctl restart caddy
   ```
   Open `https://YOUR_DOMAIN` (dialer) and `https://YOUR_DOMAIN/dashboard`.
8. Update later: `cd ~/reneplane-calling-agent && git pull && sudo systemctl restart reneplane-calling-agent`

No domain yet? A free subdomain from your DNS provider works, or use Path E for the
first test. Providers require a public **HTTPS** webhook URL.

## Path E — Laptop + Cloudflare Tunnel (₹0, first real test call)

1. Run the server locally (Path A).
2. Install `cloudflared`: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
3. Quick tunnel (no account needed for a temporary URL):
   ```bash
   cloudflared tunnel --url http://localhost:8787
   ```
   It prints a public `https://....trycloudflare.com` URL.
4. Set `PUBLIC_BASE_URL` to that URL, restart the server, configure provider webhooks
   (below), and make ONE test call to your own number. URL changes each restart —
   for permanent use, create a named tunnel with a free Cloudflare account + domain.

---

## Going live with real calls (the paid part)

> **Exotel users: follow [EXOTEL_GO_LIVE.md](EXOTEL_GO_LIVE.md)** — signup, KYC,
> plan prices, AgentStream enablement, DLT/140-series, exact env vars, bot
> startup, test-call checklist and troubleshooting. The summary below is the
> short version. Note the hosting catch: live AgentStream needs a host that
> keeps WebSockets open 24/7 — **Oracle Always Free (Path D)** recommended,
> laptop + Tunnel (Path E) for the first test, **Render free (Path B) sleeps
> and can miss the stream — demo only**.

1. Create ONE provider account: **Exotel** (recommended for India) or Plivo or Twilio.
2. Complete KYC, get a caller ID number. India promotional/sales calls need
   **DLT registration + a 140-series number**, DND scrubbing, and AI/automated-calling
   declaration to your operator. Service calls use the 160-series. (See README
   compliance checklist — this is a floor, not legal advice.)
3. Put the keys in `.env` (never in git) and set `CALL_PROVIDER=exotel` (or plivo/twilio).
4. URLs the provider will call (replace with your `PUBLIC_BASE_URL`):
   - Exotel AgentStream: bot WebSocket `wss://YOUR_DOMAIN/agentstream?sample-rate=8000`
     (set as `EXOTEL_STREAM_URL`, or derived from `PUBLIC_BASE_URL`), status callback
     `https://YOUR_DOMAIN/voice/status`. Run `agent/agentstream_bot.py` behind
     that path (reverse proxy/tunnel → port 8766). Legacy applet URL
     `https://YOUR_DOMAIN/voice/exotel` is used only with `EXOTEL_USE_FLOW_URL=true`.
   - Plivo: answer URL `https://YOUR_DOMAIN/voice/plivo`, hangup URL
     `https://YOUR_DOMAIN/voice/status`
   - Twilio: voice webhook `https://YOUR_DOMAIN/voice/twilio`, status callback
     `https://YOUR_DOMAIN/voice/status` (signature verification is automatic once
     `TWILIO_AUTH_TOKEN` is set)
5. Restart, check `https://YOUR_DOMAIN/api/config` — your provider should show
   `ready: true` and warnings should be empty.
6. **Test call to your own number first**: check AI disclosure, price objection,
   booking, and opt-out. Only then call consented clients, 9:00–19:00 IST.

## Environment variables

| Variable | Required | What it does |
|---|---|---|
| `PORT` | No (8787) | Server port (Render/hosts set this automatically) |
| `CALL_PROVIDER` | No | `simulation` (default) / `exotel` / `plivo` / `twilio` |
| `PUBLIC_BASE_URL` | Real calls | Public HTTPS URL of this server |
| `ADMIN_TOKEN` | Production | Protects `POST /api/calls` + `/api/optout` (`x-admin-token` header) |
| `CORS_ORIGINS` | Production | Comma-separated allowed origins, e.g. `https://YOUR_DOMAIN` |
| `ENFORCE_CALLING_HOURS` | Recommended | `true` blocks calls outside 9:00–19:00 IST |
| `RATE_LIMIT_PER_MIN` | No (60) | Max POST /api/* per IP per minute |
| `MAX_BODY_BYTES` | No (65536) | Request body size limit |
| `EXOTEL_*` / `PLIVO_*` / `TWILIO_*` | Real calls | Provider keys + caller ID (see `.env.example`) |
| `EXOTEL_STREAM_URL` | Exotel live | Public `wss://…/agentstream?sample-rate=8000` of the voice bot (derived from `PUBLIC_BASE_URL` if unset) |
| `EXOTEL_RECORD` / `EXOTEL_TIME_LIMIT` | No | Call recording on/off (default off) / per-call seconds cap (cost control) |
| `OLLAMA_URL`, `OLLAMA_MODEL` | No | Free local LLM brain via Ollama |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | No | Paid LLM brain (optional upgrade) |

## Custom domain (optional)

- Render: service → Settings → Custom Domains → add domain → create the CNAME it shows.
- Oracle VM: DNS A record → VM IP + Caddy (Path D step 7) — free HTTPS included.
- Cloudflare Pages: project → Custom domains → add domain (DNS auto-configured if the
  domain is on Cloudflare).
After changing domain, update `PUBLIC_BASE_URL` + `CORS_ORIGINS` and provider webhooks.

## Troubleshooting

- **Dialer says "Server not reachable"** → server not running, or you opened the HTML
  file directly. Always open it through the server URL.
- **401 on Dial** → server has `ADMIN_TOKEN` set; paste the same token in the dialer's
  Admin token field.
- **422 consent error** → promotional calls need the consent checkbox ticked.
- **Provider `ready: false`** → `/api/config` lists exactly which env vars are missing.
- **Render demo slow first load** → free-tier wake-up (~1 min). Normal.
- **Mic not working** → browsers require HTTPS (or localhost) for microphone access.
