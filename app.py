
import os

from flask import Flask, jsonify

from config import Config
from backend.routes.document_routes import document_bp
from backend.services.database_service import DatabaseService


def create_app():

    app = Flask(__name__)

    app.config.from_object(Config)

    # Create required application directories.
    os.makedirs(
        app.config["UPLOAD_FOLDER"],
        exist_ok=True
    )

    os.makedirs(
        os.path.dirname(app.config["DATABASE_PATH"]),
        exist_ok=True
    )

    # Initialize SQLite database.
    app.extensions["database_service"] = DatabaseService(
        app.config["DATABASE_PATH"]
    )

    app.register_blueprint(document_bp)

    @app.route("/")
    def home():

        return jsonify({
            "project": "NoticeDone",
            "status": "running",
            "message": "From Notice to Action. From Action to Done."
        })

    @app.route("/health")
    def health():

        return jsonify({
            "status": "healthy"
        })

    return app


if __name__ == "__main__":

    app = create_app()

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=os.getenv("FLASK_DEBUG", "False").lower() == "true"
    )
