import os
import uuid

from flask import Blueprint, request, jsonify, current_app
from werkzeug.utils import secure_filename

from backend.services.document_service import DocumentService

document_bp = Blueprint(
    "documents",
    __name__,
    url_prefix="/api/documents"
)


def allowed_file(filename):

    extension = filename.rsplit(".", 1)[-1].lower()

    return (
        "." in filename
        and extension in current_app.config["ALLOWED_EXTENSIONS"]
    )


@document_bp.route("/upload", methods=["POST"])
def upload_document():

    if "file" not in request.files:
        return jsonify({
            "success": False,
            "error": "No document uploaded"
        }), 400

    file = request.files["file"]

    if not file.filename:
        return jsonify({
            "success": False,
            "error": "Please select a file"
        }), 400

    if not allowed_file(file.filename):
        return jsonify({
            "success": False,
            "error": "Unsupported file format"
        }), 400

    original_filename = secure_filename(file.filename)

    if not original_filename:
        return jsonify({
            "success": False,
            "error": "Invalid filename"
        }), 400

    extension = original_filename.rsplit(".", 1)[1].lower()

    filename = f"{uuid.uuid4().hex}.{extension}"

    upload_folder = current_app.config["UPLOAD_FOLDER"]

    os.makedirs(upload_folder, exist_ok=True)

    file_path = os.path.join(upload_folder, filename)

    try:
        file.save(file_path)

        language = request.form.get(
            "language",
            "en-IN"
        )

        service = DocumentService()

        result = service.extract_text(
            file_path,
            language
        )

        return jsonify({
            "success": True,
            "message": "Document processed successfully",
            "data": result
        }), 200

    except Exception:
        current_app.logger.exception(
            "Document processing error"
        )

        return jsonify({
            "success": False,
            "error": "Document processing failed. Please try again."
        }), 500

    finally:

        if os.path.exists(file_path):
            os.remove(file_path)