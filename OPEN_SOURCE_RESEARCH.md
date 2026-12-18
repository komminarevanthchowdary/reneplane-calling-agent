# Open-source options for AI calling — research (19 Dec 2026)

Short answer: yes, strong open-source options exist for the **agent/platform**
layer. None of them removes the need for a licensed carrier (Exotel/Plivo/
Twilio/SIP trunk), a caller-ID number, and India DLT/140-series compliance for
promotional calls. Software can be ₹0; phone minutes/numbers are paid.

## Best options

| Project | What it is | License | Telephony | Fit for Reneplane |
|---|---|---|---|---|
| **Dograh** | Full self-hosted voice-agent platform: visual builder, testing, call logs (Vapi/Retell alternative) | BSD-2-Clause | Twilio, Telnyx, Plivo, Exotel, Asterisk | Best ready-made product to self-host; Docker setup |
| **Pipecat** | Real-time voice pipeline framework (STT→LLM→TTS) | BSD-2-Clause | Twilio/Telnyx/Plivo/**Exotel** serializers, Daily SIP | Best code-level control; already in this repo (`agent/pipecat_bot.py`) |
| **LiveKit Agents** | Agent framework + open-source media server + SIP service | Apache-2.0 (turn model separate license) | Any SIP trunk via LiveKit SIP | Best if web + mobile + phone in one stack |
| **Bolna** | Lightweight voice-agent orchestration (India-origin) | MIT (open core; hosted dashboard closed) | Twilio, Plivo | Light stack; hosted from ~$0.06/min |
| **exotel/Agent-Stream** | Exotel's own bridges: OpenAI Realtime, ElevenLabs, Gemini Live, Sarvam (Indian languages), Pipecat | MIT | Exotel AgentStream | Fastest Exotel path if using a paid voice AI; Sarvam for Indian languages |
| **Asterisk / FreeSWITCH** | Open-source PBX / media servers | GPL-2.0 / MPL-1.1 | Your own SIP trunk | Cheapest at scale, hardest to run; weeks of telephony work |
| **jambonz** | Open-source voice gateway/API on FreeSWITCH | MIT | SIP carriers | Programmable voice without Twilio lock-in |
| **VICIdial** | Asterisk contact-centre suite with campaign dialling | Open source | SIP trunk | Human-agent dialler, not AI-first |

Free model layer (already wired/documented here): faster-whisper (STT),
Ollama local LLM, Piper/Kokoro (TTS), rule-based brain fallback — ₹0.

## Recommendation for Reneplane

1. **Now:** keep this repo (dialer + Agent Speech Dashboard + salesman brain)
   + Exotel AgentStream bot (`agent/agentstream_bot.py`, free Whisper/Piper).
2. **If voice quality must improve:** swap the bot for Pipecat + Sarvam
   (Indian languages) or ElevenLabs via exotel/Agent-Stream bridges (paid APIs).
3. **If you want a visual builder product:** self-host Dograh on Oracle
   Always Free and point it at the same Exotel/Plivo account.
4. **At high volume:** Asterisk/FreeSWITCH + direct SIP trunk cuts per-minute
   cost, but only with telephony engineering time.

Sources checked 19 Dec 2026: botcadence.com open-source voice agents compared,
getdial.ai, vaquill.ai, loopvoice.ai, dograh.com FreeSWITCH vs Asterisk,
github.com/exotel/Agent-Stream, developer.exotel.com AgentStream docs.
Star counts/licenses as reported there on 6–17 Dec 2026.
