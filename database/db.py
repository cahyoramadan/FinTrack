import sqlite3
from contextlib import contextmanager, closing
from pathlib import Path

from config import DB_PATH

SCHEMA_PATH = Path(__file__).with_name('schema.sql')


@contextmanager
def get_connection():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB_PATH)) as connection, connection:
        connection.row_factory = sqlite3.Row
        connection.execute('PRAGMA foreign_keys = ON')
        yield connection


def initialize_database():
    with get_connection() as connection:
        connection.execute('BEGIN IMMEDIATE')
        if connection.execute('PRAGMA user_version').fetchone()[0]:
            return
        fresh = not connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='categories'").fetchone()
        for statement in SCHEMA_PATH.read_text(encoding='utf-8').split(';'):
            if statement.strip():
                connection.execute(statement)
        connection.execute('PRAGMA user_version = 1')
        if not fresh:
            return
        defaults = {
            "Gaji": "income", "Bonus": "income", "Investasi": "income",
            "Makanan": "expense", "Transportasi": "expense", "Tagihan": "expense",
            "Belanja": "expense", "Kesehatan": "expense", "Hiburan": "expense",
        }
        for name, kind in defaults.items():
            connection.execute("INSERT OR IGNORE INTO categories(name,type) VALUES (?,?)", (name, kind))


def get_profile_name():
    with get_connection() as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='local_profile'").fetchone():
            return ''
        row = db.execute('SELECT name FROM local_profile WHERE id=1').fetchone()
        return row['name'] if row else ''


def save_profile_name(name):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS local_profile (id INTEGER PRIMARY KEY CHECK (id=1), name TEXT NOT NULL)')
        db.execute('INSERT INTO local_profile VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name', (name.strip(),))


def get_database_summary():
    with get_connection() as db:
        count = db.execute("SELECT count(*) FROM transactions").fetchone()[0]
        tables = db.execute("SELECT count(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchone()[0]
    return {"tables": tables, "transactions": count}


def get_categories():
    with get_connection() as db:
        return [dict(r) for r in db.execute("SELECT * FROM categories ORDER BY type,name")]


def add_category(name, kind):
    name = name.strip()
    if not name: raise ValueError("Category name is required")
    with get_connection() as db: db.execute("INSERT INTO categories(name,type) VALUES (?,?)", (name, kind))


def delete_category(category_id):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT 1 FROM transactions WHERE category_id=? UNION SELECT 1 FROM budgets WHERE category_id=?', (category_id, category_id)).fetchone():
            raise ValueError('Category is still used by transactions or budgets')
        db.execute("DELETE FROM categories WHERE id=?", (category_id,))


def get_transactions(start=None, end=None):
    query = "SELECT * FROM transactions"
    args = []
    if start is not None and end is not None:
        query += " WHERE transaction_date>=? AND transaction_date<?"
        args = [start, end]
    query += " ORDER BY transaction_date DESC,id DESC"
    with get_connection() as db: return [dict(r) for r in db.execute(query, args)]


def validate_category(db, category_id, kind):
    if category_id is not None and not db.execute(
        'SELECT 1 FROM categories WHERE id=? AND type=?', (category_id, kind)
    ).fetchone():
        raise ValueError('Kategori tidak sesuai dengan jenis transaksi')


def add_transaction(day, kind, category_id, description, amount):
    if amount <= 0 or not description.strip(): raise ValueError("Description and positive amount are required")
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        validate_category(db, category_id, kind)
        db.execute("INSERT INTO transactions(transaction_date,type,category_id,description,amount) VALUES (?,?,?,?,?)", (day, kind, category_id, description.strip(), amount))


def update_transaction(tx_id, day, kind, category_id, description, amount):
    if amount <= 0 or not description.strip(): raise ValueError("Description and positive amount are required")
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        validate_category(db, category_id, kind)
        db.execute("UPDATE transactions SET transaction_date=?,type=?,category_id=?,description=?,amount=? WHERE id=?", (day, kind, category_id, description.strip(), amount, tx_id))


def delete_transaction(tx_id):
    with get_connection() as db: db.execute("DELETE FROM transactions WHERE id=?", (tx_id,))


def get_budgets():
    sql = """SELECT b.*,c.name category,coalesce(sum(t.amount),0) spent FROM budgets b JOIN categories c ON c.id=b.category_id LEFT JOIN transactions t ON t.category_id=b.category_id AND t.type='expense' AND substr(t.transaction_date,1,7)=b.month GROUP BY b.id ORDER BY b.month DESC,c.name"""
    with get_connection() as db: return [dict(r) for r in db.execute(sql)]


def add_budget(category_id, month, amount):
    if amount <= 0: raise ValueError("Budget must be positive")
    with get_connection() as db:
        db.execute("INSERT INTO budgets(category_id,month,amount) VALUES (?,?,?) ON CONFLICT(category_id,month) DO UPDATE SET amount=excluded.amount", (category_id, month, amount))


def delete_budget(budget_id):
    with get_connection() as db: db.execute("DELETE FROM budgets WHERE id=?", (budget_id,))


def get_goals():
    with get_connection() as db: return [dict(r) for r in db.execute("SELECT * FROM savings_goals ORDER BY created_at DESC,id DESC")]


def add_goal(name, target, current, target_date):
    if not name.strip() or target <= 0: raise ValueError("Goal name and positive target are required")
    with get_connection() as db: db.execute("INSERT INTO savings_goals(name,target_amount,current_amount,target_date) VALUES (?,?,?,?)", (name.strip(), target, current, target_date))


def update_goal(goal_id, current):
    with get_connection() as db: db.execute("UPDATE savings_goals SET current_amount=? WHERE id=?", (current, goal_id))


def delete_goal(goal_id):
    with get_connection() as db: db.execute("DELETE FROM savings_goals WHERE id=?", (goal_id,))
