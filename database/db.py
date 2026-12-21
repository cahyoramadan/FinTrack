import sqlite3
from config import DB_PATH

SCHEMA_PATH = DB_PATH.parent.parent / "database" / "schema.sql"

def get_connection():
    """Create a SQLite connection with row access by column name."""
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection

def initialize_database():
    """Create all application tables if they do not exist."""
    schema = SCHEMA_PATH.read_text(encoding="utf-8")
    with get_connection() as connection:
        connection.executescript(schema)

def get_database_summary():
    with get_connection() as connection:
        tables = connection.execute("""
            SELECT COUNT(*) AS total
            FROM sqlite_master
            WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
        """).fetchone()["total"]
        transactions = connection.execute(
            "SELECT COUNT(*) AS total FROM transactions"
        ).fetchone()["total"]
    return {"tables": tables, "transactions": transactions}
