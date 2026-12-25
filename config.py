import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024

    UPLOAD_FOLDER = "uploads"

    ALLOWED_EXTENSIONS = {
        "pdf",
        "png",
        "jpg",
        "jpeg"
    }