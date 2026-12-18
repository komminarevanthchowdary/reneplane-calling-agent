# 📞 Exotel Go-Live Guide — Reneplane Calling Agent

This is the click-by-click path from the free demo to **real phone calls** where
the AI salesman talks to clients. Read the honest box first — it saves money
and trouble.

> **Honest costs:** The software, AI models (faster-whisper + rule/Ollama brain
> + Piper voice) and hosting (Oracle Always Free / tunnel) can be **₹0**.
> Exotel itself is **paid**: a plan + a phone number (ExoPhone) + per-minute
> call charges + 18% GST. There is no free live phone calling. Trial/demo
> credit, if Exotel offers it on your account, may cover the first test call —
> confirm on the pricing page / with sales before paying.

> **Compliance is not optional in India:** promotional/sales calls need
> recorded **consent**, **DND** respect, **DLT registration**, a **140-series**
> caller ID, and **AI/automated-calling (A2P) declaration** to your operator.
> The agent discloses it is AI in the first seconds and honours opt-out
> instantly (built in) — but the registrations below are yours to complete.
> This guide is a floor, not legal advice.

---

## How a live call works (30 seconds)

```
You (dialer) ──POST /api/calls──▶ Node server ──Exotel Calls/connect──▶ 📱 Client
                                      │  StreamUrl = wss://YOUR_HOST/agentstream
Client answers ──▶ Exotel opens WebSocket ──▶ agent/agentstream_bot.py
   client voice (PCM) ─▶ VAD ─▶ faster-whisper (STT) ─▶ salesman brain
   (Node /api/simulate/turn) ─▶ Piper (TTS) ─▶ audio chunks ─▶ client hears agent
Dashboard (/dashboard) shows the transcript live via SSE.
```

Two processes must be running and publicly reachable over TLS:
1. **Node server** (dialer, dashboard, brain, compliance gates)
2. **AgentStream bot** (`agent/agentstream_bot.py`, the ears + mouth)

---

## Step 1 — Create the Exotel account

1. Go to **https://exotel.com** → **Sign up / Get started**.
2. Register with your business email. Verify email + mobile OTP.
3. Choose the **India** region (this repo defaults to the India API host
   `api.in.exotel.com`).
4. Complete **KYC** when prompted. Keep ready:
   - PAN card (company or proprietor)
   - Company registration / GST certificate (if you have one)
   - Address proof + authorised signatory ID
   - A cancelled cheque / bank details if asked for billing
   KYC approval can take some hours to a couple of working days — start early.

## Step 2 — Pick a plan (checked prices, verify before paying)

Prices checked 2026-12-19; Exotel can change them — confirm at checkout/sales:

| Plan | Checked price | Notes |
|---|---|---|
| **Dabbler** | ₹9,999 for 5 months | Cheapest entry to test with |
| **Startup** | ~₹6,000 (check billing period at checkout) | Small-team tier |
| AI / Voicebot add-on | **Quote-only** | AgentStream/Voicebot enablement is sold via sales |

- Add **18% GST** on top of plan prices.
- **Per-minute call rates are not published** — they depend on your bill plan.
  Ask sales, in writing: outbound per-minute rate to Indian mobiles, ExoPhone
  rental, 140-series number charges, and any AgentStream per-minute fee.
- Start with the smallest plan that enables AgentStream. You can upgrade later;
  downgrading mid-contract is harder.

## Step 3 — Ask Exotel to enable the right things (one email/call to sales)

Ask for ALL of these, explicitly, before your first client call:

1. **AgentStream / Voicebot** enabled on your account (bidirectional
   WebSocket streaming to your `wss://` bot). Without this, `StreamUrl`
   calls will fail or stay silent.
2. A **140-series promotional number** as your ExoPhone/caller ID for sales
   calls (service/transactional calls use the 160-series instead).
3. **DLT registration** as a sender (principal entity + headers/templates as
   applicable) — Exotel/operator will guide the DLT portal steps.
4. **A2P declaration**: declare your automated/AI calling and caller-ID ranges
   to the operator, as required for automated calls.
5. Confirmation of **DND scrubbing** behaviour on your plan and how consent
   records should be maintained.

Do not skip 2–4 and "just test on clients" from a normal number — unregistered
promotional calling can get your telecom resources barred/blacklisted.

## Step 4 — Get your API credentials + caller ID

In the Exotel dashboard (Settings / API section — labels may vary):

1. Copy **API Key**, **API Token**, and **Account SID**.
2. Note your **ExoPhone** (caller ID) in E.164 format, e.g. `+91140XXXXXXX`
   (your real 140-series number — never commit it to git, never put it in
   pitches; it lives only in `.env`).
3. Treat the API Token like a password: `.env` only, never in GitHub, chat,
   screenshots, or the dialer UI.

## Step 5 — Deploy the backend + bot (free paths)

Full hosting steps are in **[DEPLOYMENT.md](DEPLOYMENT.md)**. For Exotel, in
order of preference:

| Path | Cost | Verdict for live calls |
|---|---|---|
| **Oracle Cloud Always Free VM** | ₹0 (card for verification) | ✅ Recommended: 24/7, WebSocket stays open, Caddy gives free HTTPS/WSS |
| Laptop + Cloudflare Tunnel | ₹0 | ✅ First test call only — laptop must stay on |
| Render free | ₹0 | ⚠️ Sleeps after ~15 min idle (~1 min wake) — can miss/delay the AgentStream WebSocket; demo only |

On the host:

```bash
git clone https://github.com/komminarevanthchowdary/reneplane-calling-agent.git
cd reneplane-calling-agent
cp .env.example .env        # fill Step 6 values, never commit .env
node server/src/index.js    # terminal 1 — dialer/dashboard/brain (:8787)

pip install -r agent/requirements-agentstream.txt
python3 agent/agentstream_bot.py   # terminal 2 — voice bot (:8766)
```

Install a voice (free) — pick one:

```bash
# Option A (natural): Piper
pip install piper-tts
# download a voice .onnx (+ .onnx.json) from huggingface.co/rhasspy/piper-voices
# e.g. en_US-lessac-medium.onnx, then set PIPER_BIN=piper PIPER_MODEL=/path/voice.onnx

# Option B (robotic fallback): espeak-ng
sudo apt install espeak-ng   # Debian/Ubuntu
```

Check the bot's startup log: it prints whether STT/TTS are active. If it says
`TTS: NONE`, the caller will hear silence — fix that before dialing anyone.
First utterance downloads the Whisper model (`WHISPER_MODEL=base` default;
`tiny` is faster on small VMs).

**Public URLs:** Exotel must reach both processes over TLS. With Caddy on the
Oracle VM, one domain can front both:

```
calls.YOUR_DOMAIN {
    handle /agentstream* {
        reverse_proxy 127.0.0.1:8766
    }
    handle {
        reverse_proxy 127.0.0.1:8787
    }
}
```

(Caddy upgrades WebSockets automatically and provisions free HTTPS.)
With Cloudflare Tunnel, expose the same two ports the same way.

## Step 6 — Set the exact env vars

In `.env` on the server (never in git):

```bash
CALL_PROVIDER=exotel
PUBLIC_BASE_URL=https://calls.YOUR_DOMAIN
ADMIN_TOKEN=<long-random-secret>          # protects dialing; keep private
CORS_ORIGINS=https://calls.YOUR_DOMAIN
ENFORCE_CALLING_HOURS=true

EXOTEL_API_KEY=<from dashboard>
EXOTEL_API_TOKEN=<from dashboard>
EXOTEL_ACCOUNT_SID=<from dashboard>
EXOTEL_CALLER_ID=+91140XXXXXXX            # your 140-series ExoPhone, E.164
EXOTEL_API_HOST=api.in.exotel.com
# Public wss:// of the bot. If unset, derived as wss://<PUBLIC_BASE_URL host>/agentstream
EXOTEL_STREAM_URL=wss://calls.YOUR_DOMAIN/agentstream?sample-rate=8000
EXOTEL_RECORD=false                       # true only with consent + retention policy
EXOTEL_TIME_LIMIT=300                     # hard cap per call, seconds (cost control)
# EXOTEL_USE_FLOW_URL=true                # legacy applet mode ONLY — not the AI path
```

Bot env (same host, shell or systemd unit):

```bash
BRAIN_URL=http://127.0.0.1:8787/api/simulate/turn
GOAL=map-citation        # map-citation | website | digital-marketing | follow-up
LANGUAGE=en              # en | hinglish
PIPER_BIN=piper
PIPER_MODEL=/path/to/voice.onnx
WHISPER_MODEL=base
```

Restart both processes, then verify:

```bash
curl https://calls.YOUR_DOMAIN/api/config
# → exotel: { ready: true, mode: "agentstream (bidirectional wss)" }, no warnings
```

## Step 7 — Test call to YOUR OWN number first

Never make a client the first test. Dial your own mobile from the dialer
(enter your number, tick consent, Dial) and check every line:

- [ ] Phone rings from the 140-series caller ID
- [ ] Agent opens with **AI disclosure** + permission ask, in a clear voice
- [ ] You answer normally → agent responds to what you said (not a recording)
- [ ] Ask **"How much does it cost?"** → Starter ₹4,999 / Growth ₹9,999 /
      Monthly ₹14,999 + free-audit close
- [ ] Say **"Yes, book the free audit"** → booking confirmation, call ends politely
- [ ] Call again, say **"Not interested, stop calling"** → instant opt-out,
      polite goodbye, number added to the opt-out list
- [ ] Interrupt the agent mid-sentence → it stops (barge-in/clear works)
- [ ] **Agent Speech Dashboard** (`/dashboard`) shows the live transcript,
      intent and outcome matching what was said
- [ ] Bot log shows `connected → start → media … → stop` with no errors

Only when every box passes: call **consented clients only**, 9:00–19:00 IST,
respecting DND and the opt-out list. Keep `EXOTEL_TIME_LIMIT` and the rate
limit on; watch the dashboard during early calls and take over manually
(hang up from the dialer) if anything sounds wrong.

## Troubleshooting

| Symptom | Likely cause → fix |
|---|---|
| Call connects, **silence** | `StreamUrl` unreachable: bot not running, tunnel/proxy down, or path wrong. Check `wss://…/agentstream` reaches port 8766; check bot log for `websocket connected`. Also check TTS: bot log `TTS: NONE` = no Piper/espeak installed. |
| Agent speaks, **never understands you** | STT missing/slow: check `faster-whisper` installed and model downloaded; speak after the agent finishes; lower `VAD_RMS_THRESHOLD` if your voice is quiet, raise it in noisy rooms. |
| **403 / auth errors** from Exotel | Wrong API Key/Token/SID, wrong host (India = `api.in.exotel.com`), or AgentStream not enabled on the account (Step 3). Re-copy credentials; ask sales to confirm enablement. |
| **Caller ID rejected** / call fails instantly | `EXOTEL_CALLER_ID` is not your provisioned ExoPhone, not E.164, or not the 140-series number approved for promotional calls. |
| Audio **garbled / chipmunk / slow** | Sample-rate mismatch: keep `?sample-rate=8000` in `StreamUrl` (bot speaks 8 kHz PCM16 mono). If you change it, the bot must match. |
| Works on laptop, **fails on Render free** | Free instance slept; the WebSocket arrived during wake-up. Move live calls to Oracle Always Free or a tunnel. |
| Dashboard shows nothing | Node server not reachable / different host than the dialer; check `PUBLIC_BASE_URL`, `CORS_ORIGINS`, and that both processes are up (`/health`, `/api/config`). |
| Bill higher than expected | No `EXOTEL_TIME_LIMIT`, long calls, recording on, or per-minute rate different from quote. Cap time, keep `EXOTEL_RECORD=false` unless needed, confirm rates in writing. |

## Cost control checklist

- [ ] `EXOTEL_TIME_LIMIT=300` (or lower) on every call
- [ ] `ADMIN_TOKEN` set — nobody else can dial through your account
- [ ] `RATE_LIMIT_PER_MIN` left on (default 60)
- [ ] `EXOTEL_RECORD=false` unless you have consent + a retention/deletion policy
- [ ] Smallest Exotel plan first; upgrade only with call volume to justify it
- [ ] Review Exotel usage/billing weekly during the first month

## What only you can do

Account signup + KYC, paying for the plan/number, DLT/140-series/A2P
registrations, and approving the first client list (consented numbers only).
Everything in code — dialing, AgentStream bot, brain, dashboard, compliance
gates — is ready in this repo.
