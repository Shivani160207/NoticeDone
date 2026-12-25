import os
import uuid
from backend.services.obligation_service import ObligationService
from backend.services.intelligence_service import IntelligenceService
from flask import Blueprint, request, jsonify, current_app
from werkzeug.utils import secure_filename
from backend.services.database_service import DatabaseService
from backend.services.document_service import DocumentService

from backend.services.intelligence_service import IntelligenceService
from backend.services.database_service import DatabaseService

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

        language = request.form.get("language", "en-IN")

        # Step 1: Extract document text.
        document_service = DocumentService()

        result = document_service.extract_text(
            file_path,
            language
        )

        # Step 2: Save document in SQLite.
        database = current_app.extensions["database_service"]

        document_id = database.save_document(
            filename=original_filename,
            extracted_text=result["extracted_text"]
        )

        return jsonify({
            "success": True,
            "message": "Document processed and saved successfully",
            "data": {
                "document_id": document_id,
                "filename": original_filename,
                "job_id": result["job_id"],
                "status": result["status"],
                "extracted_text": result["extracted_text"]
            }
        }), 200

    except Exception:
        current_app.logger.exception(
            "Document processing or storage error"
        )

        return jsonify({
            "success": False,
            "error": "Document processing failed. Please try again."
        }), 500

    finally:
        if os.path.exists(file_path):
            os.remove(file_path)


@document_bp.route("/analyze", methods=["POST"])
def analyze_document():

    data = request.get_json(silent=True) or {}

    document_id = data.get("document_id")

    if not isinstance(document_id, str) or not document_id.strip():
        return jsonify({
            "success": False,
            "error": "Document ID is required"
        }), 400

    try:
        # Step 1: Retrieve the saved document.
        database = current_app.extensions["database_service"]

        document = database.get_document(document_id)

        if document is None:
            return jsonify({
                "success": False,
                "error": "Document not found"
            }), 404

        # Prevent accidental duplicate analysis and storage.
        existing_obligations = database.get_obligations(document_id)

        if existing_obligations:
            return jsonify({
                "success": True,
                "message": "Document has already been analyzed",
                "data": {
                    "document_id": document_id,
                    "obligations": existing_obligations
                }
            }), 200

        # Step 2: Extract obligations using Sarvam 105B.
        obligation_service = ObligationService()

        result = obligation_service.extract_obligations(
            document["extracted_text"]
        )

        # Step 3: Enrich obligations.
        intelligence_service = IntelligenceService()

        result["obligations"] = (
            intelligence_service.process_obligations(
                result["obligations"]
            )
        )

        # Step 4: Save obligations in SQLite.
        saved_ids = database.save_obligations(
            document_id,
            result["obligations"]
        )

        # Include database IDs in the API response.
        for obligation, obligation_id in zip(
            result["obligations"],
            saved_ids
        ):
            obligation["obligation_id"] = obligation_id

        return jsonify({
            "success": True,
            "message": "Document analyzed and obligations saved successfully",
            "data": {
                "document_id": document_id,
                **result
            }
        }), 200

    except Exception:
        current_app.logger.exception(
            "Document analysis or storage failed"
        )

        return jsonify({
            "success": False,
            "error": "Document analysis failed. Please try again."
        }), 500

@document_bp.route("/<document_id>/obligations", methods=["GET"])
def get_document_obligations(document_id):

    database = current_app.extensions["database_service"]

    document = database.get_document(document_id)

    if document is None:
        return jsonify({
            "success": False,
            "error": "Document not found"
        }), 404

    obligations = database.get_obligations(document_id)

    return jsonify({
        "success": True,
        "document_id": document_id,
        "total_obligations": len(obligations),
        "data": obligations
    }), 200

@document_bp.route(
    "/obligations/<obligation_id>/status",
    methods=["PATCH"]
)
def update_obligation_status(obligation_id):

    data = request.get_json(silent=True) or {}

    status = data.get("status")

    allowed_statuses = {
        "pending",
        "in_progress",
        "completed",
        "cancelled"
    }

    if status not in allowed_statuses:
        return jsonify({
            "success": False,
            "error": "Invalid status"
        }), 400

    database = current_app.extensions["database_service"]

    updated = database.update_obligation_status(
        obligation_id,
        status
    )

    if not updated:
        return jsonify({
            "success": False,
            "error": "Obligation not found"
        }), 404

    return jsonify({
        "success": True,
        "message": "Obligation status updated successfully",
        "obligation_id": obligation_id,
        "status": status
    }), 200
