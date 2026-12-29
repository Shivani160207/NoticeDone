
import os
from backend.routes.voice_routes import voice_bp
from flask import Flask, jsonify, render_template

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

    # Register backend API routes.
    app.register_blueprint(document_bp)
    app.register_blueprint(voice_bp)

    # Frontend dashboard.
    @app.route("/")
    def dashboard():
        return render_template("dashboard.html")

    # Document Intelligence workspace.
    @app.route("/documents")
    def documents():
        return render_template("documents.html")

    # My obligations workspace.
    @app.route("/obligations")
    def obligations():
        return render_template("obligations.html")

    # Smart Action Planner workspace.
    @app.route("/planner")
    def planner():
        return render_template("planner.html")

    # Obligation Intelligence Graph workspace.
    @app.route("/voice")
    def voice_assistant():
        return render_template("voice.html")

    @app.route("/graph")
    def intelligence_graph():
        return render_template("graph.html")

    # Backend application information.
    @app.route("/api")
    def home():
        return jsonify({
            "project": "NoticeDone",
            "status": "running",
            "message": "From Notice to Action. From Action to Done."
        })

    # Backend health check.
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
