
from pathlib import Path
from flask import Flask, render_template

ROOT = Path(__file__).resolve().parents[1]

app = Flask(
    __name__,
    template_folder=str(ROOT / "templates"),
    static_folder=str(ROOT / "static")
)


@app.route("/")
def dashboard():
    return render_template("dashboard.html")


@app.route("/documents")
def documents():
    return render_template("documents.html")


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=5000,
        debug=False
    )
