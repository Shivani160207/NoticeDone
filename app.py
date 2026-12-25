import os

from flask import Flask, jsonify

from config import Config
from backend.routes.document_routes import document_bp


def create_app():

    app = Flask(__name__)

    app.config.from_object(Config)

    os.makedirs(
        app.config["UPLOAD_FOLDER"],
        exist_ok=True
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