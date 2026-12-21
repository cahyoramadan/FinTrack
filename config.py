from os import environ
from pathlib import Path

APP_NAME = "FinTrack"
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = Path(environ.get("FINTRACK_DB_PATH") or DATA_DIR / "fintrack.db").expanduser().resolve()
