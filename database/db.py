import sqlite3
import time
from contextlib import contextmanager, closing
from pathlib import Path

from config import DB_PATH

SCHEMA_PATH = Path(__file__).with_name('schema.sql')
SCHEMA_VERSION = 3
SESSION_IDLE_SECONDS = 12 * 60 * 60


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
        version = connection.execute('PRAGMA user_version').fetchone()[0]
        if version >= SCHEMA_VERSION:
            return
        fresh = not connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='categories'").fetchone()
        for statement in SCHEMA_PATH.read_text(encoding='utf-8').split(';'):
            if statement.strip():
                connection.execute(statement)
        columns = {row['name'] for row in connection.execute('PRAGMA table_info(transactions)')}
        if 'asset_id' not in columns:
            connection.execute('ALTER TABLE transactions ADD COLUMN asset_id INTEGER REFERENCES assets(id)')
        asset_columns = {row['name'] for row in connection.execute('PRAGMA table_info(assets)')}
        if 'description' not in asset_columns:
            connection.execute("ALTER TABLE assets ADD COLUMN description TEXT NOT NULL DEFAULT ''")
        for name in ('Bank', 'E-Wallet', 'Tunai', 'Investasi'):
            connection.execute('INSERT OR IGNORE INTO asset_types(name) VALUES (?)', (name,))
        connection.execute(f'PRAGMA user_version = {SCHEMA_VERSION}')
        if not fresh:
            return
        defaults = {
            "Gaji": "income", "Bonus": "income", "Investasi": "income",
            "Makanan": "expense", "Transportasi": "expense", "Tagihan": "expense",
            "Belanja": "expense", "Kesehatan": "expense", "Hiburan": "expense",
        }
        for name, kind in defaults.items():
            connection.execute("INSERT OR IGNORE INTO categories(name,type) VALUES (?,?)", (name, kind))


def rows(sql, args=()):
    with get_connection() as db:
        return [dict(r) for r in db.execute(sql, args)]


def clean_name(name):
    name = (name or '').strip()
    if not name:
        raise ValueError('Nama wajib diisi')
    return name[:80]


def whole_amount(amount, allow_zero=False, allow_negative=False):
    if isinstance(amount, bool) or not isinstance(amount, int):
        raise ValueError('Nominal harus bilangan bulat Rupiah')
    if amount < 0 and not allow_negative or amount == 0 and not allow_zero:
        raise ValueError('Nominal harus lebih dari nol')
    return amount


def get_setting(key):
    with get_connection() as db:
        row = db.execute('SELECT value FROM settings WHERE key=?', (key,)).fetchone()
        return row['value'] if row else None


def set_setting(key, value):
    with get_connection() as db:
        if value is None:
            db.execute('DELETE FROM settings WHERE key=?', (key,))
        else:
            db.execute('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (key, value))


def create_session(token_hash):
    now = int(time.time())
    with get_connection() as db:
        db.execute('DELETE FROM sessions WHERE last_seen<?', (now - SESSION_IDLE_SECONDS,))
        db.execute('INSERT INTO sessions VALUES (?,?,?)', (token_hash, now, now))


def touch_session(token_hash):
    now = int(time.time())
    with get_connection() as db:
        updated = db.execute('UPDATE sessions SET last_seen=? WHERE token_hash=? AND last_seen>=?',
                             (now, token_hash, now - SESSION_IDLE_SECONDS)).rowcount
        return updated == 1


def delete_session(token_hash):
    with get_connection() as db:
        db.execute('DELETE FROM sessions WHERE token_hash=?', (token_hash,))


def delete_all_sessions():
    with get_connection() as db:
        db.execute('DELETE FROM sessions')


def get_categories():
    return rows("SELECT id,name,type FROM categories ORDER BY type,name")


def add_category(name, kind):
    if kind not in {'income', 'expense'}:
        raise ValueError('Jenis kategori tidak valid')
    with get_connection() as db:
        db.execute("INSERT INTO categories(name,type) VALUES (?,?)", (clean_name(name), kind))


def delete_category(category_id):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT 1 FROM transactions WHERE category_id=? UNION SELECT 1 FROM budgets WHERE category_id=?', (category_id, category_id)).fetchone():
            raise ValueError('Kategori masih dipakai transaksi atau anggaran')
        db.execute("DELETE FROM categories WHERE id=?", (category_id,))


def get_transactions():
    return rows("SELECT id,transaction_date,type,category_id,asset_id,description,amount FROM transactions ORDER BY transaction_date DESC,id DESC")


def validate_transaction(db, kind, category_id, asset_id, description, amount):
    if kind not in {'income', 'expense'}:
        raise ValueError('Jenis transaksi tidak valid')
    whole_amount(amount)
    if not description.strip():
        raise ValueError('Keterangan wajib diisi')
    if category_id is not None and not db.execute('SELECT 1 FROM categories WHERE id=? AND type=?', (category_id, kind)).fetchone():
        raise ValueError('Kategori tidak sesuai dengan jenis transaksi')
    if asset_id is None or not db.execute('SELECT 1 FROM assets WHERE id=?', (asset_id,)).fetchone():
        raise ValueError('Pilih aset')


def add_transaction(day, kind, category_id, asset_id, description, amount):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        validate_transaction(db, kind, category_id, asset_id, description, amount)
        db.execute("INSERT INTO transactions(transaction_date,type,category_id,asset_id,description,amount) VALUES (?,?,?,?,?,?)",
                   (day, kind, category_id, asset_id, description.strip(), amount))


def update_transaction(tx_id, day, kind, category_id, asset_id, description, amount):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        validate_transaction(db, kind, category_id, asset_id, description, amount)
        updated = db.execute(
            "UPDATE transactions SET transaction_date=?,type=?,category_id=?,asset_id=?,description=?,amount=? WHERE id=?",
            (day, kind, category_id, asset_id, description.strip(), amount, tx_id),
        ).rowcount
        if updated == 0:
            raise ValueError('Transaksi tidak ditemukan')


def delete_transaction(tx_id):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        deleted = db.execute("DELETE FROM transactions WHERE id=?", (tx_id,)).rowcount
        if deleted == 0:
            raise ValueError('Transaksi tidak ditemukan')


def get_budgets():
    return rows("""SELECT b.id,b.category_id,b.month,b.amount,c.name category,coalesce(sum(t.amount),0) spent
                   FROM budgets b JOIN categories c ON c.id=b.category_id
                   LEFT JOIN transactions t ON t.category_id=b.category_id AND t.type='expense' AND substr(t.transaction_date,1,7)=b.month
                   GROUP BY b.id,b.category_id,b.month,b.amount,c.name ORDER BY b.month DESC,c.name""")


def add_budget(category_id, month, amount):
    whole_amount(amount)
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        if not db.execute("SELECT 1 FROM categories WHERE id=? AND type='expense'", (category_id,)).fetchone():
            raise ValueError('Pilih kategori pengeluaran')
        db.execute("INSERT INTO budgets(category_id,month,amount) VALUES (?,?,?) ON CONFLICT(category_id,month) DO UPDATE SET amount=excluded.amount",
                   (category_id, month, amount))


def delete_budget(budget_id):
    with get_connection() as db:
        db.execute("DELETE FROM budgets WHERE id=?", (budget_id,))


def get_asset_types():
    return rows('SELECT id,name FROM asset_types ORDER BY name')


def add_asset_type(name):
    with get_connection() as db:
        db.execute('INSERT INTO asset_types(name) VALUES (?)', (clean_name(name),))


def delete_asset_type(type_id):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT 1 FROM assets WHERE type_id=?', (type_id,)).fetchone():
            raise ValueError('Jenis aset masih dipakai')
        db.execute('DELETE FROM asset_types WHERE id=?', (type_id,))


def get_asset_groups():
    return rows('SELECT id,name FROM asset_groups ORDER BY name')


def assign_group_assets(db, group_id, asset_ids):
    unique_ids = list(dict.fromkeys(asset_ids or []))
    if not unique_ids:
        return
    placeholders = ','.join('?' for _ in unique_ids)
    found = db.execute(f'SELECT count(*) FROM assets WHERE id IN ({placeholders})', unique_ids).fetchone()[0]
    if found != len(unique_ids):
        raise ValueError('Aset tidak ditemukan')
    db.execute(f'UPDATE assets SET group_id=? WHERE id IN ({placeholders})', [group_id, *unique_ids])


def add_asset_group(name, asset_ids=None):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        cursor = db.execute('INSERT INTO asset_groups(name) VALUES (?)', (clean_name(name),))
        assign_group_assets(db, cursor.lastrowid, asset_ids)


def update_asset_group(group_id, name, asset_ids=None):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        updated = db.execute('UPDATE asset_groups SET name=? WHERE id=?', (clean_name(name), group_id)).rowcount
        if updated == 0:
            raise ValueError('Grup tidak ditemukan')
        db.execute('UPDATE assets SET group_id=NULL WHERE group_id=?', (group_id,))
        assign_group_assets(db, group_id, asset_ids)


def delete_asset_group(group_id):
    with get_connection() as db:
        db.execute('DELETE FROM asset_groups WHERE id=?', (group_id,))


def get_assets():
    return rows("""SELECT a.id,a.name,a.type_id,a.group_id,a.opening_balance,a.description,
                          a.opening_balance + coalesce(sum(CASE x.type WHEN 'income' THEN x.amount ELSE -x.amount END),0) balance
                   FROM assets a LEFT JOIN transactions x ON x.asset_id=a.id
                   GROUP BY a.id,a.name,a.type_id,a.group_id,a.opening_balance,a.description ORDER BY a.name""")


def resolve_asset_type(db, type_id):
    if type_id is not None:
        if not db.execute('SELECT 1 FROM asset_types WHERE id=?', (type_id,)).fetchone():
            raise ValueError('Pilih jenis aset')
        return type_id
    row = db.execute('SELECT id FROM asset_types ORDER BY id LIMIT 1').fetchone()
    if row:
        return row['id']
    return db.execute('INSERT INTO asset_types(name) VALUES (?)', ('Umum',)).lastrowid


def validate_asset(db, type_id, group_id, opening_balance):
    whole_amount(opening_balance, allow_zero=True, allow_negative=True)
    resolved_type = resolve_asset_type(db, type_id)
    if group_id is not None and not db.execute('SELECT 1 FROM asset_groups WHERE id=?', (group_id,)).fetchone():
        raise ValueError('Grup tidak ditemukan')
    return resolved_type


def add_asset(name, type_id, group_id, opening_balance, description=''):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        resolved_type = validate_asset(db, type_id, group_id, opening_balance)
        db.execute('INSERT INTO assets(name,type_id,group_id,opening_balance,description) VALUES (?,?,?,?,?)',
                   (clean_name(name), resolved_type, group_id, opening_balance, (description or '').strip()[:200]))


def update_asset(asset_id, name, type_id, group_id, opening_balance, description=''):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        resolved_type = validate_asset(db, type_id, group_id, opening_balance)
        db.execute('UPDATE assets SET name=?,type_id=?,group_id=?,opening_balance=?,description=? WHERE id=?',
                   (clean_name(name), resolved_type, group_id, opening_balance, (description or '').strip()[:200], asset_id))


def delete_asset(asset_id):
    with get_connection() as db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT 1 FROM transactions WHERE asset_id=?', (asset_id,)).fetchone():
            raise ValueError('Aset masih dipakai transaksi')
        db.execute('DELETE FROM assets WHERE id=?', (asset_id,))
