# Reneplane Calling Agent 📞🤖

**Futuristic, open-source AI salesman that talks to clients like a human.**
Enter a number in the dialer, press **Dial**, and the agent takes over the call:
discloses it is AI, asks discovery questions, pitches Reneplane's services, handles
objections (price / busy / already-have-an-agency / send-details), and closes on a
**free audit** — or politely records an opt-out and never calls again.

Built for **Reneplane**, a purely online web / AI / digital marketing agency in India.
MIT licensed — use it, fork it, sell with it.

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Node 20+](https://img.shields.io/badge/node-%3E%3D20-green) ![Zero dependencies](https://img.shields.io/badge/npm%20dependencies-0-cyan)

> ### 🆓 Zero-cost edition — start here
> **No budget? Use [ZERO_COST.md](ZERO_COST.md).** Send clients a free
> **browser live-call link** (`/live-call`) — they tap Talk and speak with the
> agent, no phone number and no carrier. Self-host everything free with
> Ollama + Whisper + Piper (`docker-compose.free.yml`), or try Dograh
> self-host. Honest limit: real calls to client mobiles cannot be
> permanently ₹0 in India — only browser links, trial credits, then paid
> minutes. No free unlimited phone calling is claimed anywhere here.

> ### 💸 Free vs paid — read this first
> The **software, demo, dashboards, free-tier hosting, and AI models can be ₹0**
> (built-in rule brain, browser speech, Ollama local LLM, Whisper STT, Piper/Kokoro TTS).
> **Real phone calls are not free**: a phone number + call minutes are paid to the
> telephony provider (Exotel / Plivo / Twilio). Trial credits may cover your first test
> call. This repo never fakes a real call — simulation mode says so, loudly.

---

## ✨ Features

- **Futuristic dialer** (`/`) — dial pad, lead name/business, goal, language
  (English/Hinglish), consent gate, live transcript, agent speaks aloud, reply by
  microphone, typing, or quick-reply chips.
- **Agent Speech Dashboard** (`/dashboard`) — a second screen showing **exactly what
  the agent is saying, live**, the full script library by stage, live agent-vs-client
  transcript, intent/outcome, call stats (total / connected / booked / opt-outs), and
  recent calls. Open it on a second screen while dialing.
- **Salesman brain** — disclosure → discovery → pain → pitch → objections → free-audit
  close. Goals: Map Citation Sprint, Website, Digital Marketing, Follow-up.
  Only real prices (Starter ₹4,999 / Growth ₹9,999 / Monthly ₹14,999), no invented
  testimonials or results, opt-out honoured instantly.
- **Real dialing adapters** — Exotel (India), Plivo, Twilio, coded end-to-end and gated
  until keys + caller ID + public HTTPS webhook are configured.
- **India compliance gates** — consent required for promotional calls, opt-out/DND list,
  9:00–19:00 IST calling-hours warn/block, 140-series/DLT warnings, AI disclosure.
- **Production hardening** — optional `ADMIN_TOKEN` auth, per-IP rate limiting, CORS
  allowlist, security headers, body-size limit, structured JSON logs, Twilio webhook
  signature verification, `/health` + `/ready`, graceful shutdown.
- **Zero npm dependencies** — Node 20 built-ins only. No `npm install`, ever.
- **Exotel AgentStream voice bot** — `agent/agentstream_bot.py`: bidirectional
  WebSocket audio, VAD + barge-in, faster-whisper STT, Piper TTS (all free).
  Pipecat pipeline in `agent/pipecat_bot.py` remains an alternative path.
- **Free deployment** — Render free, Cloudflare Pages, Oracle Cloud Always Free VM,
  Cloudflare Tunnel. Step-by-step in **[DEPLOYMENT.md](DEPLOYMENT.md)**.

## 🏗 Architecture

```
┌────────────────┐   POST /api/calls    ┌──────────────────────────────┐
│  Dialer  (/)   │ ───────────────────▶ │  Node server (zero deps)     │
│  Dashboard     │ ◀─── SSE /api/events │  ├─ compliance gates         │
│  (/dashboard)  │      live transcript │  ├─ salesman brain           │
└────────────────┘                      │  │   rules | Ollama | OpenAI │
                                        │  └─ provider adapters        │
                                        └──────┬───────────────────────┘
                          simulation (₹0 demo) │ exotel / plivo / twilio (paid)
                                               ▼
                                        📱 Client's phone
                          Exotel AgentStream wss ──▶ agent/agentstream_bot.py
                          (Whisper STT ─▶ brain ─▶ Piper TTS, barge-in)
                          Plivo/Twilio webhooks ──▶ /voice/* (Say + Gather loop)
```

## 🚀 Quickstart — local demo in 2 minutes (₹0)

1. Install **Node.js 20+** from https://nodejs.org
2. Clone and run:
   ```bash
   git clone https://github.com/komminarevanthchowdary/reneplane-calling-agent.git
   cd reneplane-calling-agent
   node server/src/index.js
   ```
3. Open **http://localhost:8787** → enter a number (E.164, e.g. +91 followed by
   10 digits), client name, business, goal → tick consent → **Dial**.
4. Open **http://localhost:8787/dashboard** in another tab → watch the agent's exact
   words appear live, with the full script library.
5. Reply as the client: microphone 🎙, typing, or chips like *“How much does it cost?”*
   Try price, busy, already-have-agency, and *“Not interested, stop calling”*.

Simulation mode rings **no real phone**. That's the safe way to test the salesman.

Docker alternative: `docker compose up --build` → same URLs.

## 🆓 The completely-free model stack

| Layer | ₹0 option (in this repo) | Upgrade (paid) |
|---|---|---|
| Brain | Built-in rule state machine; or **Ollama** local LLM (`OLLAMA_URL`) | OpenAI (`OPENAI_API_KEY`) |
| Speech-to-text | Browser `SpeechRecognition`; provider Gather; **Whisper / faster-whisper** self-hosted | Deepgram |
| Text-to-speech | Browser `speechSynthesis`; provider Say/Speak; **Piper / Kokoro** self-hosted | ElevenLabs / Cartesia |
| Realtime pipeline | **Pipecat** / LiveKit Agents (open-source) | Hosted voice platforms |
| Hosting | Local, Render free, Cloudflare Pages, **Oracle Always Free VM** | Any VPS |
| **Phone number + minutes** | ❌ **No free option exists** | Exotel / Plivo / Twilio (trial credits for first test) |

## 🎙 Agent Speech Dashboard — what the agent says

Open `/dashboard` while a call runs (simulation or real):

- **“Agent is saying now”** — the current line, large, streamed live via SSE, with
  stage, intent/action, outcome, and a 🔊 button to hear it.
- **Script library** — every line the agent can say, grouped by stage (disclosure,
  discovery, pain, pitch per goal, objections, booking, opt-out), searchable.
  It is generated from the live brain (`GET /api/script`), so it can never drift from
  what the agent actually says. `{name}` / `{business}` are filled per lead.
- **Live transcript** agent vs client, **stats**, and **recent calls** with next steps.

Opening line example:

> “Hello {name}, this is the AI calling assistant from Reneplane — I should be clear,
> I am an AI, not a human. We are a purely online web, AI and digital marketing agency
> in India. May I take just one minute about {business}?”

Full playbook: [prompts/salesman.md](prompts/salesman.md).

## 🌐 Deploy free (summary)

Full click-by-click guide: **[DEPLOYMENT.md](DEPLOYMENT.md)**

| Path | Cost | Use it for |
|---|---|---|
| Local | ₹0 | Testing today |
| Render free (`render.yaml` included) | ₹0 | Public demo link (sleeps when idle) |
| Cloudflare Pages | ₹0 | Static dialer/dashboard pages |
| **Oracle Cloud Always Free VM** | ₹0 | **24/7 production** (card for verification only) |
| Laptop + Cloudflare Tunnel | ₹0 | First real test call |

## 📞 Going live with real calls — Exotel AgentStream

**Full click-by-click guide: [EXOTEL_GO_LIVE.md](EXOTEL_GO_LIVE.md)** — signup,
KYC, plan prices, DLT/140-series, env vars, test-call checklist, troubleshooting.

How it works: the server dials via Exotel `Calls/connect` with
`StreamUrl=wss://YOUR_HOST/agentstream?sample-rate=8000` +
`StreamType=bidirectional`. On answer, Exotel streams call audio over that
WebSocket to **`agent/agentstream_bot.py`** (free stack: faster-whisper STT →
salesman brain via this server → Piper TTS), with barge-in/interruption support.

1. Create the **Exotel** account (India), complete KYC, pick a plan
   (checked 2026-12-19: Dabbler ₹9,999/5 months, Startup ~₹6,000, +18% GST;
   per-minute rates are plan-dependent and AI/AgentStream is quote-only —
   confirm with sales). Plivo/Twilio adapters also exist.
2. Ask Exotel to enable **AgentStream/Voicebot**, provision a **140-series**
   promotional caller ID, complete **DLT registration**, DND scrubbing, and
   **A2P (AI/automated calling) declaration** to your operator.
3. Deploy Node server + bot on a host that keeps WebSockets open 24/7 —
   **Oracle Cloud Always Free** recommended (Render free sleeps; laptop +
   Cloudflare Tunnel for the first test). See [DEPLOYMENT.md](DEPLOYMENT.md).
4. Copy `.env.example` → `.env`, fill keys, set:
   ```bash
   CALL_PROVIDER=exotel
   PUBLIC_BASE_URL=https://YOUR_DOMAIN
   ADMIN_TOKEN=<long-random-secret>
   CORS_ORIGINS=https://YOUR_DOMAIN
   ENFORCE_CALLING_HOURS=true
   EXOTEL_API_HOST=api.in.exotel.com
   EXOTEL_STREAM_URL=wss://YOUR_DOMAIN/agentstream?sample-rate=8000
   EXOTEL_RECORD=false
   EXOTEL_TIME_LIMIT=300
   ```
   (`EXOTEL_STREAM_URL` may be omitted — it is then derived from
   `PUBLIC_BASE_URL`. Legacy applet mode exists only behind
   `EXOTEL_USE_FLOW_URL=true`; it is not the AI voice path.)
5. Start both processes (`node server/src/index.js` +
   `python3 agent/agentstream_bot.py`); verify `GET /api/config` shows
   exotel `ready: true`, mode `agentstream`, no warnings.
6. **Test call to your own number first** — disclosure, price, booking,
   opt-out, dashboard transcript (checklist in EXOTEL_GO_LIVE.md).
   Then call only consented clients, 9:00–19:00 IST.

## ⚖️ India compliance checklist (floor, not legal advice)

- [ ] Recorded **consent** before promotional calls; respect **DND** preferences
- [ ] **DLT registration** as a sender; **140-series** caller ID for promotional,
      160-series for service/transactional
- [ ] **Declare AI/automated (A2P) calling** + caller-ID ranges to your operator
- [ ] **AI disclosure** in the first seconds of every call (built in)
- [ ] Immediate **opt-out** handling + suppression list (built in)
- [ ] Calling hours 9:00–19:00 IST (`ENFORCE_CALLING_HOURS=true`)
- [ ] Personal-data care under DPDP Act: minimise, secure transcripts/recordings,
      honour erasure requests
- [ ] Never share personal/mobile numbers; never invent results or testimonials

## 🔌 API reference

| Method & path | Auth | What it does |
|---|---|---|
| `GET /` | — | Futuristic dialer |
| `GET /dashboard` | — | Agent Speech Dashboard |
| `GET /health` · `GET /ready` | — | Liveness / readiness + env warnings |
| `GET /api/config` | — | Provider status (masked), warnings — never secrets |
| `GET /api/script` | — | Full script library from the live brain |
| `GET /api/calls` | — | All calls + summaries |
| `GET /api/events` | — | SSE: `transcript`, `call`, `optout` events |
| `POST /api/calls` | `x-admin-token` if set | Compliance-check + dial (simulation or provider) |
| `POST /api/calls/:id/turn` | — | Client reply → agent response |
| `POST /api/calls/:id/hangup` | — | End call, get summary |
| `POST /api/simulate/turn` | — | Stateless brain turn (demo/testing) |
| `POST /api/optout` | `x-admin-token` if set | Add number to opt-out/DND list |
| `POST /voice/twilio` · `/voice/plivo` · `/voice/exotel` | Twilio signature if configured | Provider answer webhook (disclosure + speech gather) |
| `POST /voice/respond` · `/voice/plivo-respond` | Twilio signature if configured | Speech-result loop |
| `POST /voice/status` | — | Provider status callback |

Dial example:

```bash
curl -X POST http://localhost:8787/api/calls \
  -H 'content-type: application/json' \
  -d '{"to":"+91<10-digit-number>","name":"Priya","business":"Priya Bakery",
       "goal":"map-citation","language":"en","callType":"promotional","consent":true}'
```

## ⚙️ Environment variables

See [`.env.example`](.env.example) and the table in [DEPLOYMENT.md](DEPLOYMENT.md).
Key ones: `PORT`, `CALL_PROVIDER`, `PUBLIC_BASE_URL`, `ADMIN_TOKEN`, `CORS_ORIGINS`,
`ENFORCE_CALLING_HOURS`, `RATE_LIMIT_PER_MIN`, provider keys, `OLLAMA_URL` /
`OPENAI_API_KEY`. **Never commit `.env`.**

## 🧪 Tests

```bash
node --test tests/*.test.js
```

Covers disclosure/positioning, price objection, opt-out, booking, Hinglish, compliance
gates, TwiML/Plivo XML, provider gating, script library, admin auth, rate limiting,
and Twilio signature verification. CI runs on every push (`.github/workflows/ci.yml`).

## 🛠 Troubleshooting

- **“Server not reachable” in dialer** → start the server; open via its URL, not the file.
- **401 when dialing** → `ADMIN_TOKEN` is set on the server; paste it in the dialer.
- **422 consent** → tick consent (promotional) or choose service/transactional.
- **Provider not ready** → `GET /api/config` lists the missing env vars.
- **Mic blocked** → browsers need HTTPS or localhost for microphone access.
- **Render first load slow** → free-tier wake-up (~1 min). Use Oracle VM for production.
- More: [DEPLOYMENT.md](DEPLOYMENT.md#troubleshooting)

## 🗺 Roadmap

- [ ] Persistent storage (SQLite) for calls/opt-outs across restarts
- [ ] Provider-side hangup + recording webhooks per provider
- [ ] Pipecat streaming as the default real-call path (Whisper + Piper, fully local)
- [ ] Lead queue with scheduled callbacks and WhatsApp/email follow-up drafts
- [ ] Telugu/Hindi full script packs; voice selection per language

## 📄 License

MIT — see [LICENSE](LICENSE). Built by/for **Reneplane** (purely online web / AI /
digital marketing agency in India). If you deploy this, you are responsible for
telecom compliance in your country — consent, DND, caller-ID rules, and AI disclosure.
