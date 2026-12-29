
import base64
import unittest
from unittest.mock import Mock

from backend.services.voice_service import VoiceService


class TestVoiceService(unittest.TestCase):

    def setUp(self):
        self.client = Mock()
        self.service = VoiceService(client=self.client)

    def test_transcription_returns_expected_fields(self):
        response = Mock()
        response.transcript = "Submit the form tomorrow"
        response.language_code = "en-IN"
        response.language_probability = 0.98

        self.client.speech_to_text.transcribe.return_value = response

        result = self.service.transcribe(
            audio_file=b"fake-audio",
            language="english"
        )

        self.assertEqual(
            result["transcript"],
            "Submit the form tomorrow"
        )
        self.assertEqual(result["language_code"], "en-IN")

    def test_transcription_uses_kannada_language(self):
        response = Mock()
        response.transcript = "ನಾಳೆ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ"
        response.language_code = "kn-IN"
        response.language_probability = 0.95

        self.client.speech_to_text.transcribe.return_value = response

        self.service.transcribe(
            audio_file=b"fake-audio",
            language="kannada"
        )

        kwargs = self.client.speech_to_text.transcribe.call_args.kwargs
        self.assertEqual(kwargs["language_code"], "kn-IN")
        self.assertEqual(kwargs["model"], "saaras:v4")

    def test_speech_generation_decodes_audio(self):
        expected_audio = b"fake-mp3-audio"
        encoded_audio = base64.b64encode(expected_audio).decode("utf-8")

        response = Mock()
        response.audios = [encoded_audio]

        self.client.text_to_speech.convert.return_value = response

        result = self.service.speak(
            "Your deadline is tomorrow",
            "en-IN"
        )

        self.assertEqual(result, expected_audio)

    def test_speech_generation_rejects_empty_text(self):
        with self.assertRaises(ValueError):
            self.service.speak("", "en-IN")

    def test_speech_generation_rejects_unsupported_language(self):
        with self.assertRaises(ValueError):
            self.service.speak("Hello", "fr-FR")


if __name__ == "__main__":
    unittest.main()
