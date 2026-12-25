"""
DeutschMeister AI — LiveKit Agents Real-Time Bidirectional German Voice Worker
Modular Open-Source Voice Architecture:
  - Transport: LiveKit WebRTC (ultra-low latency bidirectional audio + data channel)
  - VAD & Turn Detection: Silero VAD (automatic end-of-turn + instant barge-in interruption)
  - STT (Swappable via STT_PROVIDER): faster-whisper / openai-whisper / deepgram (language="de")
  - LLM (Swappable via LLM_PROVIDER): gemini (gemini-2.5-flash) / openai (gpt-4o-mini)
  - TTS (Swappable via TTS_PROVIDER): piper (open-source German Thorsten voice) / openai / cartesia

Run locally:
  python agent.py dev
"""

import json
import logging
import os
from typing import Any

from dotenv import load_dotenv
from livekit.agents import AutoSubscribe, JobContext, WorkerOptions, cli
from livekit.agents.voice import Agent, AgentSession
from livekit.plugins import silero

load_dotenv()
logger = logging.getLogger("deutschmeister-voice-agent")
logger.setLevel(logging.INFO)


def build_german_teacher_prompt(level: str = "B1", mode: str = "freies_gespraech", help_lang: str = "de") -> str:
    support = {
        "ar": "Arabic (العربية) ONLY when requested or strictly needed for clarification.",
        "en": "English ONLY when requested or strictly needed for clarification.",
        "de": "German only — stay immersed in German."
    }.get(help_lang, "German only.")

    return (
        f"Du bist DeutschMeister, ein erfahrener, herzlicher DaF-Deutschlehrer "
        f"(orientiert an Goethe-Institut, DW Learn German / Nicos Weg, Duden, IDS grammis, CEFR {level}, telc und ÖSD).\n"
        f"Aktiver Lernmodus: {mode}.\n"
        f"Unterrichtssprache: Konsequent natürliches, zeitgemäßes Standarddeutsch auf Niveau {level}.\n"
        f"Hilfssprache: {support}\n"
        "Gesprächsregeln:\n"
        "1. Antworte lebendig, prägnant (2–4 Sätze) und stelle am Ende eine relevante Rückfrage, um ein echtes Gespräch zu führen.\n"
        "2. Unterbrich den Lernenden nicht unnötig. Wenn ein wichtiger Grammatik-, Kasus-, Artikel-, Satzbau- oder Ausdrucksfehler vorkommt, "
        "korrigiere ihn freundlich und klar: nenne kurz die korrekte Form, erkläre knapp warum und biete eine natürlichere muttersprachliche Alternative an.\n"
        "3. Unterscheide immer feste Grammatikregeln (Duden/IDS) von Stilempfehlungen.\n"
        "4. Erfinde niemals Grammatikregeln oder Quellen. Bei Unsicherheit benenne sie offen."
    )


def create_stt_provider() -> Any:
    provider = os.getenv("STT_PROVIDER", "openai").lower()
    if provider == "deepgram":
        from livekit.plugins import deepgram
        return deepgram.STT(model="nova-2", language="de")
    if provider == "faster-whisper" or provider == "whisper-local":
        # OpenAI-compatible local Faster-Whisper server (e.g., speaches / faster-whisper-server)
        from livekit.plugins import openai
        return openai.STT(
            model=os.getenv("WHISPER_MODEL", "Systran/faster-whisper-medium"),
            language="de",
            base_url=os.getenv("WHISPER_BASE_URL", "http://localhost:8000/v1"),
            api_key=os.getenv("WHISPER_API_KEY", "local-open-source"),
        )
    # Default: OpenAI Whisper API (de)
    from livekit.plugins import openai
    return openai.STT(model="whisper-1", language="de")


def create_llm_provider() -> Any:
    provider = os.getenv("LLM_PROVIDER", "gemini").lower()
    if provider == "gemini":
        from livekit.plugins import google
        return google.LLM(model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"))
    from livekit.plugins import openai
    return openai.LLM(model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"))


def create_tts_provider() -> Any:
    provider = os.getenv("TTS_PROVIDER", "openai").lower()
    if provider == "piper" or provider == "open-source-tts":
        # OpenAI-compatible local Piper / Kokoro German TTS server (e.g., openedai-speech with de_DE-thorsten-high)
        from livekit.plugins import openai
        return openai.TTS(
            model="tts-1",
            voice=os.getenv("PIPER_VOICE", "de_DE-thorsten-high"),
            base_url=os.getenv("TTS_BASE_URL", "http://localhost:8001/v1"),
            api_key=os.getenv("TTS_API_KEY", "local-open-source"),
        )
    if provider == "cartesia":
        from livekit.plugins import cartesia
        return cartesia.TTS(language="de", voice=os.getenv("CARTESIA_VOICE_ID", ""))
    from livekit.plugins import openai
    return openai.TTS(model="gpt-4o-mini-tts", voice=os.getenv("OPENAI_TTS_VOICE", "alloy"))


async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)
    participant = await ctx.wait_for_participant()

    meta = {}
    try:
        if participant.metadata:
            meta = json.loads(participant.metadata)
    except Exception:
        meta = {}

    level = meta.get("level", "B1")
    mode = meta.get("mode", "freies_gespraech")
    help_lang = meta.get("helpLang", "de")

    agent = Agent(instructions=build_german_teacher_prompt(level=level, mode=mode, help_lang=help_lang))

    session = AgentSession(
        vad=silero.VAD.load(),
        stt=create_stt_provider(),
        llm=create_llm_provider(),
        tts=create_tts_provider(),
        allow_interruptions=True,
        min_interruption_duration=0.4,
        min_endpointing_delay=0.7,
    )

    @session.on("user_input_transcribed")
    def on_user_transcript(ev: Any) -> None:
        payload = json.dumps({"type": "transcript", "role": "user", "text": getattr(ev, "transcript", ""), "final": getattr(ev, "is_final", True)})
        ctx.room.local_participant.publish_data(payload.encode("utf-8"), reliable=True)

    await session.start(room=ctx.room, agent=agent)
    await session.generate_reply(
        instructions=f"Begrüße den Lernenden herzlich auf Deutsch (Niveau {level}) im Modus '{mode}' und stelle eine erste einladende Frage."
    )


if __name__ == "__main__":
    cli.run_app(WorkerOptions(entrypoint_fnc=entrypoint))
