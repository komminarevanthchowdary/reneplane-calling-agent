#!/usr/bin/env python3
"""
Reneplane Calling Agent — realtime Pipecat upgrade path.

WHY: The Node server's TwiML <Gather> loop works but feels turn-based.
Pipecat (open-source, BSD-2) streams audio over WebSocket for natural,
interruptible, human-like conversation: Twilio Media Stream -> STT -> LLM -> TTS.

STATUS: Plausible, commented adapter — NOT tested against live Pipecat/Twilio
in this repo (no provider keys were available). Expect to adjust imports to
your installed pipecat-ai version; the pipeline shape is the stable part.

KEYS NEEDED (env):
  TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER  (telephony)
  DEEPGRAM_API_KEY        (STT; or swap in Whisper/local STT)
  OPENAI_API_KEY          (LLM; or OLLAMA_URL for a local open-source model)
  ELEVENLABS_API_KEY      (TTS; or swap in Piper/Coqui local TTS)
  PUBLIC_BASE_URL         (public HTTPS/WSS host for Twilio to reach)

RUN:
  pip install -r agent/requirements.txt
  python agent/pipecat_bot.py            # serves /ws for Twilio Media Streams
Then point the Twilio call's TwiML at:
  <Response><Connect><Stream url="wss://YOUR_HOST/ws"/></Connect></Response>
"""
import os

SYSTEM_PROMPT = open(
    os.path.join(os.path.dirname(__file__), "..", "prompts", "salesman.md"),
    encoding="utf-8",
).read()


def build_pipeline(websocket):
    """Assemble STT -> LLM -> TTS pipeline bound to a Twilio media stream."""
    # Imports are local so `--help`/syntax checks work without pipecat installed.
    from pipecat.audio.vad.silero import SileroVADAnalyzer
    from pipecat.pipeline.pipeline import Pipeline
    from pipecat.pipeline.runner import PipelineRunner
    from pipecat.pipeline.task import PipelineParams, PipelineTask
    from pipecat.processors.aggregators.openai_llm_context import OpenAILLMContext
    from pipecat.serializers.twilio import TwilioFrameSerializer
    from pipecat.services.deepgram.stt import DeepgramSTTService
    from pipecat.services.elevenlabs.tts import ElevenLabsTTSService
    from pipecat.services.openai.llm import OpenAILLMService
    from pipecat.transports.network.fastapi_websocket import (
        FastAPIWebsocketParams,
        FastAPIWebsocketTransport,
    )

    transport = FastAPIWebsocketTransport(
        websocket=websocket,
        params=FastAPIWebsocketParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            add_wav_header=False,
            vad_analyzer=SileroVADAnalyzer(),
            serializer=TwilioFrameSerializer(
                stream_sid="",  # filled from Twilio 'start' event by serializer
                call_sid="",
                account_sid=os.environ["TWILIO_ACCOUNT_SID"],
                auth_token=os.environ["TWILIO_AUTH_TOKEN"],
            ),
        ),
    )
    stt = DeepgramSTTService(api_key=os.environ["DEEPGRAM_API_KEY"])
    # Swap OpenAILLMService for an Ollama-backed service to stay fully open-source/local.
    llm = OpenAILLMService(
        api_key=os.environ["OPENAI_API_KEY"],
        model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
    )
    tts = ElevenLabsTTSService(
        api_key=os.environ["ELEVENLABS_API_KEY"],
        voice_id=os.getenv("ELEVENLABS_VOICE_ID", ""),
    )
    context = OpenAILLMContext(
        [{"role": "system", "content": SYSTEM_PROMPT},
         {"role": "user", "content": "Start the call with the AI disclosure and permission ask."}]
    )
    context_aggregator = llm.create_context_aggregator(context)
    pipeline = Pipeline([
        transport.input(), stt, context_aggregator.user(),
        llm, tts, transport.output(), context_aggregator.assistant(),
    ])
    task = PipelineTask(pipeline, params=PipelineParams(allow_interruptions=True))
    return PipelineRunner(), task


def main():
    required = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN",
                "DEEPGRAM_API_KEY", "OPENAI_API_KEY", "ELEVENLABS_API_KEY"]
    missing = [k for k in required if not os.getenv(k)]
    if missing:
        raise SystemExit(
            "Pipecat bot not started — missing env keys: " + ", ".join(missing)
            + "\nNo real call can be handled until a provider + STT/LLM/TTS keys "
              "are configured. The Node simulation demo needs no keys."
        )
    from fastapi import FastAPI, WebSocket
    import uvicorn

    app = FastAPI(title="Reneplane Calling Agent (Pipecat)")

    @app.websocket("/ws")
    async def ws_endpoint(websocket: WebSocket):
        await websocket.accept()
        runner, task = build_pipeline(websocket)
        await runner.run(task)

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PIPECAT_PORT", "8765")))


if __name__ == "__main__":
    main()
