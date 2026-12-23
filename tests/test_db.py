import gc
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from database import db


class DatabaseTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(gc.collect)
        self.path = Path(folder.name) / 'test.db'
        override = patch.object(db, 'DB_PATH', self.path)
        override.start()
        self.addCleanup(override.stop)
        db.initialize_database()
        self.bank = next(t['id'] for t in db.get_asset_types() if t['name'] == 'Bank')
        db.add_asset('Bank Mandiri', self.bank, None, 100_000)
        self.asset = db.get_assets()[0]['id']
        self.expense = next(c['id'] for c in db.get_categories() if c['type'] == 'expense')
        self.income = next(c['id'] for c in db.get_categories() if c['type'] == 'income')

    def test_linked_category_cannot_be_removed(self):
        db.add_transaction('2024-02-29', 'expense', self.expense, self.asset, 'Belanja', 12_000)
        with self.assertRaises(ValueError):
            db.delete_category(self.expense)

    def test_deleted_default_is_not_recreated(self):
        category = db.get_categories()[0]
        db.delete_category(category['id'])
        db.initialize_database()
        self.assertNotIn(category['name'], {c['name'] for c in db.get_categories()})

    def test_category_must_match_transaction_type(self):
        with self.assertRaises(ValueError):
            db.add_transaction('2024-02-29', 'income', self.expense, self.asset, 'Gaji', 100)
        self.assertEqual(db.get_transactions(), [])

    def test_asset_balance_follows_transactions(self):
        db.add_transaction('2024-03-01', 'income', self.income, self.asset, 'Gaji', 5_000_000)
        db.add_transaction('2024-03-02', 'expense', self.expense, self.asset, 'Makan', 25_000)
        self.assertEqual(db.get_assets()[0]['balance'], 100_000 + 5_000_000 - 25_000)

    def test_edit_and_delete_transaction_update_asset_balances_without_duplication(self):
        ewallet = next(t['id'] for t in db.get_asset_types() if t['name'] == 'E-Wallet')
        db.add_asset('GoPay', ewallet, None, 50_000)
        gopay = next(a['id'] for a in db.get_assets() if a['name'] == 'GoPay')

        db.add_transaction('2026-12-10', 'expense', self.expense, self.asset, 'Makan siang', 40_000)
        tx_id = db.get_transactions()[0]['id']
        balances = {a['id']: a['balance'] for a in db.get_assets()}
        self.assertEqual(balances[self.asset], 60_000)
        self.assertEqual(balances[gopay], 50_000)

        # Edit amount and switch asset from Bank Mandiri to GoPay
        db.update_transaction(tx_id, '2026-12-10', 'expense', self.expense, gopay, 'Makan siang', 30_000)
        balances = {a['id']: a['balance'] for a in db.get_assets()}
        self.assertEqual(balances[self.asset], 100_000)
        self.assertEqual(balances[gopay], 20_000)

        # Switch type from expense to income on GoPay
        db.update_transaction(tx_id, '2026-12-10', 'income', self.income, gopay, 'Refund makan', 30_000)
        balances = {a['id']: a['balance'] for a in db.get_assets()}
        self.assertEqual(balances[gopay], 80_000)

        # Delete restores opening balance exactly
        db.delete_transaction(tx_id)
        balances = {a['id']: a['balance'] for a in db.get_assets()}
        self.assertEqual(balances[self.asset], 100_000)
        self.assertEqual(balances[gopay], 50_000)

    def test_monthly_budgets_are_isolated_per_month_and_category(self):
        db.add_budget(self.expense, '2026-12', 1_000_000)
        db.add_budget(self.expense, '2027-01', 1_200_000)
        db.add_transaction('2026-12-15', 'expense', self.expense, self.asset, 'Belanja Des', 250_000)
        db.add_transaction('2027-01-05', 'expense', self.expense, self.asset, 'Belanja Jan', 400_000)

        by_month = {b['month']: b for b in db.get_budgets() if b['category_id'] == self.expense}
        self.assertEqual(set(by_month.keys()), {'2026-12', '2027-01'})
        self.assertEqual(by_month['2026-12']['amount'], 1_000_000)
        self.assertEqual(by_month['2026-12']['spent'], 250_000)
        self.assertEqual(by_month['2027-01']['amount'], 1_200_000)
        self.assertEqual(by_month['2027-01']['spent'], 400_000)

    def test_transaction_requires_asset(self):
        with self.assertRaises(ValueError):
            db.add_transaction('2024-03-01', 'expense', self.expense, None, 'Makan', 25_000)

    def test_fractional_amount_is_rejected(self):
        with self.assertRaises(ValueError):
            db.add_transaction('2024-03-01', 'expense', self.expense, self.asset, 'Makan', 2500.5)

    def test_used_asset_cannot_be_removed(self):
        db.add_transaction('2024-03-01', 'expense', None, self.asset, 'Parkir', 2_000)
        with self.assertRaises(ValueError):
            db.delete_asset(self.asset)
        with self.assertRaises(ValueError):
            db.delete_asset_type(self.bank)

    def test_deleting_group_keeps_assets(self):
        db.add_asset_group('Dana Darurat')
        group = db.get_asset_groups()[0]['id']
        db.update_asset(self.asset, 'Bank Mandiri', self.bank, group, 100_000)
        db.delete_asset_group(group)
        self.assertIsNone(db.get_assets()[0]['group_id'])

    def test_sessions_expire_when_idle(self):
        db.create_session('abc')
        self.assertTrue(db.touch_session('abc'))
        with patch.object(db.time, 'time', return_value=db.time.time() + db.SESSION_IDLE_SECONDS + 5):
            self.assertFalse(db.touch_session('abc'))

    def test_version_one_database_is_migrated(self):
        legacy = self.path.with_name('legacy.db')
        with sqlite3.connect(legacy) as connection:
            connection.executescript("""
                CREATE TABLE categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, type TEXT NOT NULL, created_at TEXT);
                CREATE TABLE transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, transaction_date TEXT NOT NULL, type TEXT NOT NULL,
                    category_id INTEGER, description TEXT NOT NULL, amount REAL NOT NULL, created_at TEXT);
                PRAGMA user_version = 1;""")
        connection.close()
        with patch.object(db, 'DB_PATH', legacy):
            db.initialize_database()
            self.assertEqual(len(db.get_asset_types()), 4)
            self.assertEqual(db.get_transactions(), [])
        gc.collect()


if __name__ == '__main__':
    unittest.main()
