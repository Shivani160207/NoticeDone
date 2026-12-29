
import base64
import os

from sarvamai import SarvamAI


class VoiceService:

    LANGUAGE_CODES = {
        "english": "en-IN",
        "hindi": "hi-IN",
        "kannada": "kn-IN"
    }

    SPEAKERS = {
        "en-IN": "simran_en_conversation",
        "hi-IN": "simran_hi_conversation",
        "kn-IN": "chaitra_kn_conversation"
    }

    def __init__(self, client=None):
        api_key = os.getenv("SARVAM_API_KEY")

        if client is None:
            if not api_key:
                raise RuntimeError("Sarvam API key is not configured")

            client = SarvamAI(api_subscription_key=api_key)

        self.client = client

    def transcribe(self, audio_file, language="unknown"):
        language_code = self.LANGUAGE_CODES.get(
            language.lower(),
            "unknown"
        )

        response = self.client.speech_to_text.transcribe(
            file=audio_file,
            model="saaras:v4",
            mode="transcribe",
            language_code=language_code
        )

        return {
            "transcript": response.transcript,
            "language_code": response.language_code,
            "language_probability": response.language_probability
        }

    def speak(self, text, language="en-IN"):
        if not isinstance(text, str) or not text.strip():
            raise ValueError("Text cannot be empty")

        if language not in self.SPEAKERS:
            raise ValueError("Unsupported voice language")

        response = self.client.text_to_speech.convert(
            text=text.strip(),
            model="bulbul:v4-flash",
            language_code=language,
            speaker=self.SPEAKERS[language],
            output_audio_codec="mp3"
        )

        if not response.audios:
            raise RuntimeError("Sarvam returned no audio")

        return base64.b64decode(response.audios[0])
