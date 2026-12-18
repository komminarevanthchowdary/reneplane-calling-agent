#!/usr/bin/env python3
"""
Reneplane Calling Agent — Exotel AgentStream voice bot (standalone, open-source).

HOW IT FITS TOGETHER
  Dialer -> Node server POST /api/calls -> Exotel Calls/connect
  (StreamUrl=wss://YOUR_HOST/agentstream?sample-rate=8000, StreamType=bidirectional)
  -> client answers -> Exotel opens THIS bot's WebSocket and streams audio:
       Exotel -> bot : JSON events  connected / start / media / dtmf / mark / stop
                        media.payload = base64 16-bit PCM mono (8 kHz by default)
       bot -> Exotel : JSON events  media (base64 PCM chunks) / mark / clear
  Per utterance: energy VAD -> STT (faster-whisper, free/local) -> salesman brain
  (HTTP POST to the Node server's /api/simulate/turn, so the script has ONE
  source of truth) -> TTS (Piper, free/local; espeak-ng fallback) -> PCM chunks.

HONEST STATUS / REQUIREMENTS
  * This bot must be reachable by Exotel at a PUBLIC wss:// URL. Options:
    Oracle Cloud Always Free VM (24/7, recommended), a laptop + Cloudflare
    Tunnel for the first test, or any host that keeps a WebSocket open.
    Render's free tier sleeps when idle, so it can miss/delay the stream —
    not recommended for live calls. Put a TLS reverse proxy (Caddy/nginx) or
    tunnel in front; this process itself serves plain ws:// on AGENTSTREAM_PORT.
  * STT/TTS models are free/open-source but must be INSTALLED by you:
      pip install -r agent/requirements-agentstream.txt   (websockets + faster-whisper)
      Piper voice: download a .onnx voice (e.g. en_US-lessac-medium) and set
      PIPER_BIN + PIPER_MODEL, or install espeak-ng as a robotic fallback.
    Without STT the bot logs what it cannot transcribe; without TTS it logs
    the line it would have said and the caller hears silence. It never fakes
    a conversation. Check the startup log — it prints exactly what is active.
  * Exotel must enable AgentStream/Voicebot on your account, and India
    promotional calls need DLT registration + a 140-series caller ID +
    consent/DND respect + A2P declaration. See EXOTEL_GO_LIVE.md.
  * Not live-tested against Exotel in this repo (no account/keys available).
    The protocol handling follows Exotel's AgentStream docs; verify with a
    test call to your OWN number first.

ALTERNATIVE (documented, not required): Pipecat has an Exotel serializer, so
  agent/pipecat_bot.py can be adapted to Exotel media streams instead of
  Twilio; Exotel also publishes ready bridges at github.com/exotel/Agent-Stream
  (OpenAI Realtime / ElevenLabs — paid models). This standalone bot keeps the
  whole stack free: faster-whisper + rule/Ollama brain + Piper.

RUN
  node server/src/index.js                      # terminal 1 (brain + dialer)
  pip install -r agent/requirements-agentstream.txt
  python3 agent/agentstream_bot.py              # terminal 2 (this bot, :8766)
  # expose wss://YOUR_HOST/agentstream -> ws://127.0.0.1:8766/agentstream
  # then set EXOTEL_STREAM_URL=wss://YOUR_HOST/agentstream?sample-rate=8000

ENV (all optional except where noted)
  AGENTSTREAM_HOST=0.0.0.0  AGENTSTREAM_PORT=8766
  BRAIN_URL=http://127.0.0.1:8787/api/simulate/turn
  LEAD_NAME=  LEAD_BUSINESS=  GOAL=map-citation  LANGUAGE=en
  WHISPER_MODEL=base        (tiny=fastest, base/small=better; downloads once)
  PIPER_BIN=piper  PIPER_MODEL=/path/voice.onnx  PIPER_SAMPLE_RATE=22050
  ESPEAK_VOICE=en           (fallback TTS if Piper is not configured)
  VAD_RMS_THRESHOLD=500  VAD_SILENCE_MS=700
"""
import asyncio
import base64
import io
import json
import math
import os
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request
import wave

SAMPLE_RATE = 8000            # AgentStream default; StreamUrl pins sample-rate=8000
CHUNK_MS = 100                # stream TTS audio in ~100 ms media events
BYTES_PER_SAMPLE = 2          # 16-bit PCM mono

BRAIN_URL = os.getenv("BRAIN_URL", "http://127.0.0.1:8787/api/simulate/turn")
GOAL = os.getenv("GOAL", "map-citation")
LANGUAGE = os.getenv("LANGUAGE", "en")
LEAD = {"name": os.getenv("LEAD_NAME", ""), "business": os.getenv("LEAD_BUSINESS", "")}
VAD_THRESHOLD = int(os.getenv("VAD_RMS_THRESHOLD", "500"))
VAD_SILENCE_MS = int(os.getenv("VAD_SILENCE_MS", "700"))

FALLBACK_OPENING = (
    "Hello, this is the AI calling assistant from Reneplane — I should be clear, "
    "I am an AI, not a human. We are a purely online web, AI and digital marketing "
    "agency in India. May I take just one minute?"
)


def log(*args):
    print("[agentstream]", *args, flush=True)


# ---------------------------------------------------------------- audio utils
def pcm_rms(pcm: bytes) -> float:
    if len(pcm) < 2:
        return 0.0
    n = len(pcm) // 2
    samples = struct.unpack("<%dh" % n, pcm[: n * 2])
    return math.sqrt(sum(s * s for s in samples) / n)


def resample_pcm16(pcm: bytes, src_rate: int, dst_rate: int = SAMPLE_RATE) -> bytes:
    """Linear-interpolation resample of 16-bit mono PCM (no numpy needed)."""
    if src_rate == dst_rate or not pcm:
        return pcm
    n = len(pcm) // 2
    src = struct.unpack("<%dh" % n, pcm[: n * 2])
    out_len = max(1, int(n * dst_rate / src_rate))
    out = []
    for i in range(out_len):
        pos = i * src_rate / dst_rate
        lo = int(pos)
        hi = min(lo + 1, n - 1)
        frac = pos - lo
        out.append(int(src[lo] * (1 - frac) + src[hi] * frac))
    return struct.pack("<%dh" % len(out), *out)


def wav_to_pcm16_8k(wav_bytes: bytes) -> bytes:
    """Decode a WAV (any rate/channels/width Piper or espeak emits) to 8 kHz PCM16 mono."""
    with wave.open(io.BytesIO(wav_bytes), "rb") as w:
        rate, channels, width, frames = (
            w.getframerate(), w.getnchannels(), w.getsampwidth(), w.readframes(w.getnframes()))
    if width == 1:      # 8-bit unsigned -> 16-bit signed
        samples = [(b - 128) << 8 for b in frames]
    elif width == 2:
        samples = list(struct.unpack("<%dh" % (len(frames) // 2), frames))
    elif width == 4:
        samples = [s >> 16 for s in struct.unpack("<%di" % (len(frames) // 4), frames)]
    else:
        raise ValueError("unsupported WAV sample width: %r" % width)
    if channels > 1:    # downmix to mono
        samples = [sum(samples[i:i + channels]) // channels
                   for i in range(0, len(samples) - channels + 1, channels)]
    pcm = struct.pack("<%dh" % len(samples), *samples)
    return resample_pcm16(pcm, rate, SAMPLE_RATE)


def pcm16_8k_to_wav(pcm: bytes) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm)
    return buf.getvalue()


# ---------------------------------------------------------------- STT / TTS
_whisper = None
_whisper_tried = False


def transcribe(pcm: bytes) -> str:
    """faster-whisper if installed; otherwise log clearly and return ''."""
    global _whisper, _whisper_tried
    if not _whisper_tried:
        _whisper_tried = True
        try:
            from faster_whisper import WhisperModel
            model = os.getenv("WHISPER_MODEL", "base")
            log("loading faster-whisper model %r (first run downloads it)..." % model)
            _whisper = WhisperModel(model, device="cpu", compute_type="int8")
            log("STT ready: faster-whisper", model)
        except Exception as e:  # not installed / download blocked / etc.
            log("STT UNAVAILABLE (%s). Install: pip install faster-whisper. "
                "Utterances will be logged, not transcribed." % e)
    if _whisper is None:
        log("heard %d bytes of speech but STT is not installed — cannot transcribe." % len(pcm))
        return ""
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
        f.write(pcm16_8k_to_wav(pcm))
        path = f.name
    try:
        segments, _info = _whisper.transcribe(path, language=None, vad_filter=False)
        return " ".join(s.text.strip() for s in segments).strip()
    finally:
        os.unlink(path)


def synthesize(text: str) -> bytes:
    """Piper if configured, else espeak-ng, else log-only (returns b'')."""
    piper_bin, piper_model = os.getenv("PIPER_BIN", ""), os.getenv("PIPER_MODEL", "")
    if piper_bin and piper_model:
        try:
            proc = subprocess.run(
                [piper_bin, "--model", piper_model, "--output-raw"],
                input=text.encode("utf-8"), capture_output=True, timeout=60)
            if proc.returncode == 0 and proc.stdout:
                rate = int(os.getenv("PIPER_SAMPLE_RATE", "22050"))
                return resample_pcm16(proc.stdout, rate, SAMPLE_RATE)
            log("Piper failed:", proc.stderr.decode("utf-8", "replace")[:300])
        except Exception as e:
            log("Piper unavailable:", e)
    try:
        proc = subprocess.run(
            ["espeak-ng", "-v", os.getenv("ESPEAK_VOICE", "en"), "-s", "150", "--stdout", text],
            capture_output=True, timeout=60)
        if proc.returncode == 0 and proc.stdout:
            return wav_to_pcm16_8k(proc.stdout)
        log("espeak-ng failed:", proc.stderr.decode("utf-8", "replace")[:300])
    except FileNotFoundError:
        pass
    log("TTS UNAVAILABLE — would have said: %r" % text)
    log("Install Piper (PIPER_BIN+PIPER_MODEL) or espeak-ng; caller hears silence until then.")
    return b""


def tts_status() -> str:
    if os.getenv("PIPER_BIN") and os.getenv("PIPER_MODEL"):
        return "Piper (%s)" % os.getenv("PIPER_MODEL")
    from shutil import which
    return "espeak-ng (fallback)" if which("espeak-ng") else "NONE — log-only, caller hears silence"


# ---------------------------------------------------------------- brain
def brain_turn(history, message, state):
    """POST to the Node server so the salesman script stays single-source."""
    payload = json.dumps({
        "lead": LEAD, "goal": GOAL, "language": LANGUAGE,
        "history": history, "message": message, "state": state,
    }).encode("utf-8")
    req = urllib.request.Request(BRAIN_URL, data=payload,
                                 headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


# ---------------------------------------------------------------- call session
class CallSession:
    def __init__(self, ws):
        self.ws = ws
        self.stream_sid = ""
        self.call_sid = ""
        self.history = []
        self.state = None
        self.utterance = bytearray()
        self.speech_started_at = None
        self.last_voice_at = 0.0
        self.speaking_task = None
        self.ended = False
        self._mark_seq = 0

    async def send(self, obj):
        await self.ws.send(json.dumps(obj))

    async def speak(self, text):
        """Synthesize and stream one agent line; cancellable for barge-in."""
        log("agent says:", text)
        pcm = await asyncio.to_thread(synthesize, text)
        if not pcm:
            return
        chunk = SAMPLE_RATE * BYTES_PER_SAMPLE * CHUNK_MS // 1000
        try:
            for i in range(0, len(pcm), chunk):
                await self.send({
                    "event": "media",
                    "stream_sid": self.stream_sid,
                    "media": {"payload": base64.b64encode(pcm[i:i + chunk]).decode("ascii")},
                })
                await asyncio.sleep(CHUNK_MS / 1000.0 * 0.95)  # pace near real time
            self._mark_seq += 1
            await self.send({"event": "mark", "stream_sid": self.stream_sid,
                             "mark": {"name": "line-%d" % self._mark_seq}})
        except asyncio.CancelledError:
            # Caller interrupted: tell Exotel to drop buffered agent audio.
            await self.send({"event": "clear", "stream_sid": self.stream_sid})
            raise

    def speak_async(self, text):
        if self.speaking_task and not self.speaking_task.done():
            self.speaking_task.cancel()
        self.speaking_task = asyncio.create_task(self.speak(text))
        return self.speaking_task

    async def agent_reply(self, user_text):
        try:
            out = await asyncio.to_thread(brain_turn, self.history, user_text, self.state)
            reply = out.get("reply") or FALLBACK_OPENING
            self.state = out.get("state") or self.state
            action = out.get("action") or "continue"
        except Exception as e:
            log("brain unreachable at %s (%s) — using fallback line." % (BRAIN_URL, e))
            reply = FALLBACK_OPENING if not self.history else (
                "Sorry, I am having a technical issue. Someone from Reneplane will "
                "follow up. Thank you for your time.")
            action = "continue" if not self.history else "ended"
        if user_text:
            self.history.append({"role": "user", "text": user_text})
        self.history.append({"role": "agent", "text": reply})
        task = self.speak_async(reply)
        if action in ("optout", "booked", "callback", "ended"):
            log("call outcome:", action)
            try:
                await task
            except asyncio.CancelledError:
                pass
            await asyncio.sleep(0.5)
            self.ended = True
            await self.ws.close()

    async def on_utterance(self, pcm):
        text = await asyncio.to_thread(transcribe, bytes(pcm))
        if not text:
            log("(no transcript — check STT install / caller volume)")
            return
        log("client says:", text)
        await self.agent_reply(text)

    async def handle_media(self, payload_b64):
        try:
            pcm = base64.b64decode(payload_b64)
        except Exception:
            return
        now = time.monotonic()
        if pcm_rms(pcm) >= VAD_THRESHOLD:
            if self.speech_started_at is None:
                self.speech_started_at = now
                # Barge-in: caller started talking over the agent.
                if self.speaking_task and not self.speaking_task.done():
                    log("barge-in detected — clearing agent audio")
                    self.speaking_task.cancel()
            self.last_voice_at = now
            self.utterance.extend(pcm)
        elif self.speech_started_at is not None:
            self.utterance.extend(pcm)  # keep trailing silence context
            silence_ms = (now - self.last_voice_at) * 1000
            duration_s = now - self.speech_started_at
            if silence_ms >= VAD_SILENCE_MS or duration_s >= 15:
                utterance, self.utterance = bytes(self.utterance), bytearray()
                self.speech_started_at = None
                if duration_s >= 0.3:  # ignore clicks/coughs
                    asyncio.create_task(self.on_utterance(utterance))

    async def run(self):
        async for raw in self.ws:
            if self.ended:
                break
            try:
                msg = json.loads(raw)
            except (ValueError, TypeError):
                continue
            event = msg.get("event")
            if event == "connected":
                log("connected:", msg)
            elif event == "start":
                start = msg.get("start") or {}
                self.stream_sid = (msg.get("stream_sid") or start.get("stream_sid")
                                   or start.get("streamSid") or "")
                self.call_sid = (start.get("call_sid") or start.get("callSid")
                                 or msg.get("call_sid") or "")
                log("start stream=%s call=%s format=%s" % (
                    self.stream_sid, self.call_sid, start.get("media_format") or start))
                asyncio.create_task(self.agent_reply(""))  # AI-disclosure opening
            elif event == "media":
                media = msg.get("media") or {}
                if media.get("payload"):
                    await self.handle_media(media["payload"])
            elif event == "dtmf":
                log("dtmf:", (msg.get("dtmf") or {}).get("digit"))
            elif event == "mark":
                log("mark ack:", (msg.get("mark") or {}).get("name"))
            elif event == "stop":
                log("stop — call ended by Exotel/caller")
                break
            else:
                log("unknown event:", event)


async def handler(websocket, path=None):
    log("websocket connected path=%s" % (path or getattr(websocket, "path", "?")))
    session = CallSession(websocket)
    try:
        await session.run()
    except Exception as e:
        log("session ended with error:", repr(e))
    finally:
        if session.speaking_task and not session.speaking_task.done():
            session.speaking_task.cancel()
        log("websocket closed; transcript turns:", len(session.history))


def main():
    try:
        import websockets
    except ImportError:
        raise SystemExit(
            "Missing dependency: pip install -r agent/requirements-agentstream.txt\n"
            "(websockets is required; faster-whisper is the free STT.)")
    host = os.getenv("AGENTSTREAM_HOST", "0.0.0.0")
    port = int(os.getenv("AGENTSTREAM_PORT", "8766"))
    log("Reneplane AgentStream bot listening on ws://%s:%d/agentstream" % (host, port))
    log("brain:", BRAIN_URL, "| goal:", GOAL, "| language:", LANGUAGE)
    log("TTS:", tts_status())
    log("STT: faster-whisper (loads on first utterance) — if missing, utterances are logged only.")
    log("Expose this at a PUBLIC wss:// URL (tunnel / Oracle VM + Caddy) and set "
        "EXOTEL_STREAM_URL to it. See EXOTEL_GO_LIVE.md.")

    async def serve():
        async with websockets.serve(handler, host, port, max_size=2 ** 22):
            await asyncio.Future()  # run forever

    try:
        asyncio.run(serve())
    except KeyboardInterrupt:
        log("bye")


if __name__ == "__main__":
    main()
