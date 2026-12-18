# Zero-cost edition — run the Reneplane Calling Agent for ₹0

> ## Honest rule, first
> The **agent software, AI models, and hosting can be ₹0** — everything in this
> guide is open source or a free tier. **Real phone calls to client mobiles
> cannot be permanently ₹0 in India.** A licensed carrier, a caller-ID number,
> and per-minute charges always cost money eventually. The only ₹0 ways to
> reach a real person are:
>
> 1. **Browser live-call link** — the client opens a link and talks to the
>    agent in their browser. No phone number, no carrier, ₹0. (Mode A)
> 2. **Trial credits** — Plivo gives about $10 free credit (no card);
>    Twilio trial can only call numbers you verify. Enough for a test call,
>    not a business. (Mode D)
> 3. After that: paid minutes (see `EXOTEL_GO_LIVE.md`).
>
> Anyone promising "free unlimited AI phone calling" in India is either
> breaking TRAI rules or will bill you later. This repo never claims that.

Reneplane is a purely online web / AI / digital marketing agency in India.
The agent always discloses it is AI, only contacts people who consented,
honours opt-outs instantly, and never shows a mobile number.

---

## Pick your ₹0 mode

| Mode | What the client experiences | Cost | Best for |
|---|---|---|---|
| **A. Browser Live Call** | Opens your link, taps Talk, speaks with the agent | ₹0 | Demos, WhatsApp/email outreach, free-audit calls |
| **B. Self-host everything** | Same as A, but brain/voice run on your machine | ₹0 | Full control, offline-capable, your data stays yours |
| **C. Dograh self-host** | Visual builder platform, browser test call | ₹0 (self-host) | If you want a ready-made builder UI |
| **D. Trial-credit phone test** | Real phone rings (your own number) | ₹0 until credits end | Proving real dialing works before paying |

---

## Mode A — Browser Live Call link (fastest, ₹0)

No phone number. No carrier. The client talks to the agent in their browser.

```bash
git clone https://github.com/komminarevanthchowdary/reneplane-calling-agent.git
cd reneplane-calling-agent
node server/src/index.js
```

Open these on your computer:

- Dialer: `http://localhost:8787/`
- **Client live-call page: `http://localhost:8787/live-call`**
- Agent Speech Dashboard: `http://localhost:8787/dashboard`

To send the link to a client, the page must be reachable from the internet.
Free options (details in `DEPLOYMENT.md`):

- **Cloudflare Tunnel (free, from your laptop):**
  `cloudflared tunnel --url http://localhost:8787`
  → gives you a public `https://….trycloudflare.com` link while your laptop
  stays on. Send `https://….trycloudflare.com/live-call`.
- **Oracle Cloud Always Free VM (₹0, 24/7):** deploy once, link always works.
- **Render free:** works, but sleeps after ~15 min idle (~1 min wake-up), so
  open the link yourself before sending it to a client.

### Message you can send (WhatsApp / email)

> Hello [Name], this is Reneplane — a purely online web, AI and digital
> marketing agency in India. We prepared a free audit idea for [Business].
> Instead of a long call, you can talk to our AI assistant for 2 minutes here
> (it will tell you it is AI): [your live-call link]
> Prefer a human? Just reply to this message and we will respond.
> Not interested? Reply STOP and we will not contact you again.

Rules: only send to people who enquired or gave permission, keep the STOP
line, and honour it. That is both good manners and India compliance
(consent / DND / DLT for commercial communication).

### How the live-call page works

- Big **Talk** button → agent speaks first, with AI disclosure.
- Client replies by **microphone** (browser speech recognition), **typing**,
  or **quick-reply chips** (Price? / Book meeting / Not interested…).
- It uses the server brain (`/api/simulate/turn`) when reachable, and falls
  back to a built-in script if the backend is offline — so the page still
  works as a static demo.
- End of call shows a summary (booked / callback / opt-out).
- Browser voice quality depends on the client's phone/browser. Chrome on
  Android and Safari on iPhone both work; typing always works.

---

## Mode B — Self-host everything (₹0, your machine)

Everything open source, running on your laptop or an Oracle Always Free VM:

- **Brain:** built-in rule brain (₹0, no download) or **Ollama** local LLM
  (`llama3.2:3b`, free, ~2 GB download).
- **Speech-to-text:** browser recognition (₹0) or **faster-whisper** (free).
- **Voice:** browser speech (₹0) or **Piper** / Kokoro (free).
- **Hosting:** your laptop, or Oracle Always Free.

### Option B1 — Docker (agent + Ollama)

```bash
docker compose -f docker-compose.free.yml up --build
# first time only, download the free model (~2 GB):
docker compose -f docker-compose.free.yml exec ollama ollama pull llama3.2:3b
```

Then open `http://localhost:8787/live-call`. The agent container is wired to
Ollama with `OLLAMA_URL=http://ollama:11434`. If Ollama is off or slow, the
built-in rule brain answers instead — the call never breaks.

You need roughly **8 GB RAM** free for the 3B model to feel responsive.
No Docker? Just run `node server/src/index.js` — the rule brain + browser
voice are already ₹0 with zero downloads.

### Option B2 — helper script

```bash
bash scripts/free-setup.sh
```

Checks Node/Docker, prints exact next steps, and starts the server in
simulation mode. It never uses sudo and never downloads code.

---

## Mode C — Dograh self-host (₹0 platform, visual builder)

[Dograh](https://github.com/dograh-hq/dograh) is a BSD-licensed, self-hosted
voice-agent platform (visual builder, testing, call logs) — the closest
open-source alternative to Vapi/Retell. It supports Twilio, Telnyx, Plivo,
Exotel and Asterisk when you later add a paid carrier.

Install (official one-command Docker setup — review before running, as with
any `curl | bash`):

```bash
curl -fsSL https://get.dograh.com | bash   # printed for you in free-setup.sh; not auto-run
```

Then open **http://localhost:3010**.

Warnings, honestly:

- **Close the signup / use local mode** if it asks you to create a cloud
  account — self-hosting should not need one for a first browser test.
- **Turn telemetry/analytics off** in settings if offered.
- First browser test needs **no API keys** if you use browser/local models;
  adding OpenAI/ElevenLabs/etc. keys makes those parts paid.
- Needs about **8 GB RAM** and Docker. It is a bigger system than this repo;
  pick it if you want the visual builder, keep this repo if you want the
  Reneplane salesman script + dashboard already done.

---

## Mode D — Trial-credit real phone test (₹0 until credits end)

Only for proving a real phone can ring. Not a business model.

- **Plivo:** about **$10 free credit, no card** on signup. India outbound
  around ₹0.38/min and number rental around ₹200/month after credits
  (check current pricing). Our Plivo adapter is already coded.
- **Twilio trial:** free credit, but trial calls only go to **numbers you
  verify** (your own phone), with a trial message. Good for a self-test.
- **Exotel:** no meaningful free tier for this; entry plans are paid
  (see `EXOTEL_GO_LIVE.md`).

Compliance still applies on trial calls: call only your own number or people
who consented, disclose AI, respect DND and calling hours. Promotional calls
in India need DLT registration and a 140-series caller ID — trial numbers do
not exempt you.

---

## What is free vs paid

| Thing | ₹0? | Notes |
|---|---|---|
| This repo (dialer, dashboard, live-call, brain) | ✅ MIT | Fork it, sell with it |
| Rule-based salesman brain | ✅ | No download, always works |
| Ollama LLM (llama3.2:3b) | ✅ | Your RAM/CPU; ~2 GB model |
| faster-whisper STT, Piper/Kokoro TTS | ✅ | Install locally |
| Browser voice in/out | ✅ | Client's browser does the work |
| Dograh self-host | ✅ BSD | Your server; cloud version is paid |
| Hosting: laptop / Oracle Always Free / Render free / Cloudflare Tunnel | ✅ | Free-tier limits apply (sleep, uptime) |
| Browser live-call link to clients | ✅ | Client needs internet + browser |
| Real phone number (ExoPhone/DID) | ❌ paid | Carrier rental |
| Real call minutes to mobiles | ❌ paid | Per-minute, after any trial credit |
| 140-series promotional caller ID + DLT | ❌ paid/process | Required for India promo calls |
| ElevenLabs / OpenAI / Sarvam APIs | ❌ paid | Optional quality upgrade |

## Limitations (so there are no surprises)

- Browser live call needs the client to **open a link** — it does not ring
  their phone like a normal call.
- Free hosting sleeps or depends on your laptop staying on.
- Local models need RAM; small models are less fluent than paid APIs.
- Browser speech recognition quality varies by device/language; typing and
  chips are the fallback.
- Real outbound phone selling at scale = paid carrier + DLT/140 + consent
  list. Budget for that when revenue starts; until then, Mode A is the
  honest ₹0 way to let clients talk to the agent.

## Recommended ₹0 path for Reneplane

1. Run Mode A today; send the live-call link to consented leads on
   WhatsApp/email with the STOP line.
2. Watch the Agent Speech Dashboard while they talk; follow up personally
   on booked free audits.
3. Add Ollama (Mode B) when you want smarter replies, still ₹0.
4. Use Plivo trial credit (Mode D) for one real-phone test to your own
   number.
5. When clients pay, move to Exotel/Plivo paid minutes + DLT/140
   (`EXOTEL_GO_LIVE.md`) — same agent, same script.
