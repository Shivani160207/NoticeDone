
import base64
from io import BytesIO
from unittest.mock import patch

import pytest

from app import create_app


@pytest.fixture
def client():
    app = create_app()
    app.config["TESTING"] = True

    with app.test_client() as test_client:
        yield test_client


def test_transcribe_missing_audio(client):
    response = client.post("/api/voice/transcribe")

    assert response.status_code == 400
    assert response.json["success"] is False


def test_transcribe_invalid_audio_format(client):
    response = client.post(
        "/api/voice/transcribe",
        data={
            "audio": (BytesIO(b"fake audio"), "recording.txt")
        },
        content_type="multipart/form-data"
    )

    assert response.status_code == 400


def test_transcribe_success(client):
    expected = {
        "transcript": "Submit the form tomorrow",
        "language_code": "en-IN",
        "language_probability": 0.98
    }

    with patch(
        "backend.routes.voice_routes.VoiceService"
    ) as mock_service:
        mock_service.return_value.transcribe.return_value = expected

        response = client.post(
            "/api/voice/transcribe",
            data={
                "audio": (BytesIO(b"fake audio"), "recording.wav"),
                "language": "english"
            },
            content_type="multipart/form-data"
        )

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["data"]["transcript"] == expected["transcript"]


def test_transcribe_unsupported_language(client):
    response = client.post(
        "/api/voice/transcribe",
        data={
            "audio": (BytesIO(b"fake audio"), "recording.wav"),
            "language": "french"
        },
        content_type="multipart/form-data"
    )

    assert response.status_code == 400


def test_speak_missing_text(client):
    response = client.post(
        "/api/voice/speak",
        json={}
    )

    assert response.status_code == 400


def test_speak_success(client):
    expected_audio = b"fake-mp3-audio"

    with patch(
        "backend.routes.voice_routes.VoiceService"
    ) as mock_service:
        mock_service.return_value.speak.return_value = expected_audio

        response = client.post(
            "/api/voice/speak",
            json={
                "text": "Your deadline is tomorrow",
                "language_code": "en-IN"
            }
        )

    assert response.status_code == 200
    assert response.mimetype == "audio/mpeg"
    assert response.data == expected_audio


def test_speak_rejects_oversized_text(client):
    response = client.post(
        "/api/voice/speak",
        json={"text": "A" * 3001}
    )

    assert response.status_code == 400


def test_speak_rejects_unsupported_language(client):
    with patch(
        "backend.routes.voice_routes.VoiceService"
    ) as mock_service:
        mock_service.return_value.speak.side_effect = ValueError(
            "Unsupported voice language"
        )

        response = client.post(
            "/api/voice/speak",
            json={
                "text": "Hello",
                "language_code": "fr-FR"
            }
        )

    assert response.status_code == 400
