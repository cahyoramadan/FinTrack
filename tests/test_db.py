import gc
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
        for name, value in [('DB_PATH', Path(folder.name) / 'test.db'),
                            ('SCHEMA_PATH', Path(db.__file__).with_name('schema.sql'))]:
            override = patch.object(db, name, value)
            override.start()
            self.addCleanup(override.stop)
        db.initialize_database()

    def test_linked_category_cannot_be_removed(self):
        category = next(c for c in db.get_categories() if c['type'] == 'expense')
        db.add_transaction('2024-02-29', 'expense', category['id'], 'Belanja', 12.25)
        with self.assertRaises(ValueError):
            db.delete_category(category['id'])
        self.assertEqual(db.get_transactions()[0]['category_id'], category['id'])

    def test_deleted_default_is_not_recreated(self):
        category = db.get_categories()[0]
        db.delete_category(category['id'])
        db.initialize_database()
        self.assertNotIn(category['name'], {c['name'] for c in db.get_categories()})

    def test_category_must_match_transaction_type(self):
        category = next(c for c in db.get_categories() if c['type'] == 'expense')
        with self.assertRaises(ValueError):
            db.add_transaction('2024-02-29', 'income', category['id'], 'Gaji', 100)
        self.assertEqual(db.get_transactions(), [])
