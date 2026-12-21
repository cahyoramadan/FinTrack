from pathlib import Path

APP_NAME = "FinTrack"
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "fintrack.db"

DATA_DIR.mkdir(parents=True, exist_ok=True)
