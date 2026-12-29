
from io import BytesIO

from flask import Blueprint, request, jsonify, send_file, current_app

from backend.services.voice_service import VoiceService


voice_bp = Blueprint(
    "voice",
    __name__,
    url_prefix="/api/voice"
)

ALLOWED_AUDIO_EXTENSIONS = {
    "wav", "mp3", "m4a", "ogg", "opus",
    "flac", "webm", "mp4", "aac", "amr"
}


def valid_audio_file(filename):
    return (
        bool(filename)
        and "." in filename
        and filename.rsplit(".", 1)[-1].lower()
        in ALLOWED_AUDIO_EXTENSIONS
    )


@voice_bp.route("/transcribe", methods=["POST"])
def transcribe_audio():
    audio = request.files.get("audio")

    if not audio or not audio.filename:
        return jsonify({
            "success": False,
            "error": "Please upload an audio file using the 'audio' field"
        }), 400

    if not valid_audio_file(audio.filename):
        return jsonify({
            "success": False,
            "error": "Unsupported audio format"
        }), 400

    language = request.form.get("language", "unknown")

    if language.lower() not in {
        "unknown", "english", "hindi", "kannada"
    }:
        return jsonify({
            "success": False,
            "error": "Unsupported language"
        }), 400

    try:
        service = VoiceService()

        result = service.transcribe(
            audio_file=(
                audio.filename,
                audio.stream,
                audio.mimetype
            ),
            language=language
        )

        return jsonify({
            "success": True,
            "data": result
        }), 200

    except RuntimeError:
        current_app.logger.exception("Voice service configuration error")
        return jsonify({
            "success": False,
            "error": "Voice service is not configured"
        }), 503

    except Exception:
        current_app.logger.exception("Audio transcription failed")
        return jsonify({
            "success": False,
            "error": "Unable to transcribe audio"
        }), 502


@voice_bp.route("/speak", methods=["POST"])
def generate_speech():
    data = request.get_json(silent=True) or {}

    text = data.get("text")
    language = data.get("language_code", "en-IN")

    if not isinstance(text, str) or not text.strip():
        return jsonify({
            "success": False,
            "error": "Text is required"
        }), 400

    if len(text) > 3000:
        return jsonify({
            "success": False,
            "error": "Text exceeds the 3000-character limit"
        }), 400

    try:
        service = VoiceService()
        audio_bytes = service.speak(text, language)

        return send_file(
            BytesIO(audio_bytes),
            mimetype="audio/mpeg",
            as_attachment=False,
            download_name="noticedone_response.mp3"
        )

    except ValueError as error:
        return jsonify({
            "success": False,
            "error": str(error)
        }), 400

    except RuntimeError:
        current_app.logger.exception("Voice service configuration error")
        return jsonify({
            "success": False,
            "error": "Voice service is not configured"
        }), 503

    except Exception:
        current_app.logger.exception("Speech generation failed")
        return jsonify({
            "success": False,
            "error": "Unable to generate speech"
        }), 502
