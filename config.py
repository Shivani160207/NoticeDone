
import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
INSTANCE_DIR = BASE_DIR / "instance"


class Config:
    SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")

    MAX_CONTENT_LENGTH = 10 * 1024 * 1024

    UPLOAD_FOLDER = str(BASE_DIR / "uploads")

    DATABASE_PATH = str(INSTANCE_DIR / "noticedone.db")

    ALLOWED_EXTENSIONS = {
        "pdf",
        "png",
        "jpg",
        "jpeg"
    }
