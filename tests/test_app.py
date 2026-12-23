import gc
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app import create_app
from database import db

HOSTS = {'localhost:8501', '127.0.0.1:8501', '192.168.1.10:8501'}


class AppTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(gc.collect)
        override = patch.object(db, 'DB_PATH', Path(folder.name) / 'test.db')
        override.start()
        self.addCleanup(override.stop)
        db.initialize_database()
        app = create_app(HOSTS)
        self.local = TestClient(app, base_url='http://localhost:8501', client=('127.0.0.1', 50000))
        self.phone = TestClient(app, base_url='http://192.168.1.10:8501', client=('192.168.1.20', 50000))

    def create_pin(self, pin='1234'):
        response = self.local.post('/api/pin', json={'pin': pin})
        self.assertEqual(response.status_code, 200)
        return {'Authorization': f"Bearer {response.json()['token']}"}

    def test_unknown_host_is_rejected(self):
        client = TestClient(self.local.app, base_url='http://evil.example:8501', client=('127.0.0.1', 1))
        self.assertEqual(client.get('/health').status_code, 403)

    def test_without_pin_only_this_computer_has_access(self):
        self.assertEqual(self.local.get('/api/data').status_code, 200)
        self.assertEqual(self.phone.get('/api/data').status_code, 403)
        self.assertEqual(self.phone.post('/api/pin', json={'pin': '1234'}).status_code, 403)

    def test_pin_length_is_four_to_six_digits(self):
        for pin in ('123', '1234567', 'abcd'):
            self.assertEqual(self.local.post('/api/pin', json={'pin': pin}).status_code, 422)
        self.create_pin('123456')

    def test_pin_is_required_everywhere_once_created(self):
        auth = self.create_pin()
        self.assertEqual(self.local.get('/api/data').status_code, 401)
        self.assertEqual(self.local.get('/api/data', headers=auth).status_code, 200)
        login = self.phone.post('/api/login', json={'pin': '1234'})
        self.assertEqual(login.status_code, 200)
        phone_auth = {'Authorization': f"Bearer {login.json()['token']}"}
        self.assertEqual(self.phone.get('/api/data', headers=phone_auth).status_code, 200)

    def test_logout_and_pin_change_end_sessions(self):
        auth = self.create_pin()
        other = {'Authorization': f"Bearer {self.phone.post('/api/login', json={'pin': '1234'}).json()['token']}"}
        self.local.post('/api/logout', headers=other)
        self.assertEqual(self.phone.get('/api/data', headers=other).status_code, 401)
        changed = self.local.put('/api/pin', headers=auth, json={'current': '1234', 'pin': '9876'})
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(self.local.get('/api/data', headers=auth).status_code, 401)
        self.assertEqual(self.phone.post('/api/login', json={'pin': '9876'}).status_code, 200)

    def test_repeated_wrong_pin_locks_the_device(self):
        self.create_pin()
        codes = [self.phone.post('/api/login', json={'pin': '0000'}).status_code for _ in range(5)]
        self.assertEqual(codes, [400, 400, 400, 400, 429])
        self.assertEqual(self.phone.post('/api/login', json={'pin': '1234'}).status_code, 429)

    def test_fractional_rupiah_is_rejected(self):
        db.add_asset('Tunai', db.get_asset_types()[0]['id'], None, 0)
        body = {'day': '2026-12-01', 'kind': 'expense', 'asset': db.get_assets()[0]['id'], 'description': 'Kopi', 'amount': 2500.5}
        self.assertEqual(self.local.post('/api/transactions', json=body).status_code, 422)
        body['amount'] = 25000
        self.assertEqual(self.local.post('/api/transactions', json=body).status_code, 200)

    def test_asset_group_assigns_and_updates_members(self):
        bank_type = db.get_asset_types()[0]['id']
        db.add_asset('Mandiri', bank_type, None, 100000)
        db.add_asset('BCA', bank_type, None, 200000)
        assets = db.get_assets()
        first_id, second_id = assets[0]['id'], assets[1]['id']

        created = self.local.post('/api/asset-groups', json={'name': 'Dana Darurat', 'asset_ids': [first_id]})
        self.assertEqual(created.status_code, 200)
        group_id = db.get_asset_groups()[0]['id']
        by_id = {a['id']: a['group_id'] for a in db.get_assets()}
        self.assertEqual(by_id[first_id], group_id)
        self.assertIsNone(by_id[second_id])

        updated = self.local.post('/api/asset-groups', json={'id': group_id, 'name': 'Tabungan', 'asset_ids': [second_id]})
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(db.get_asset_groups()[0]['name'], 'Tabungan')
        by_id = {a['id']: a['group_id'] for a in db.get_assets()}
        self.assertIsNone(by_id[first_id])
        self.assertEqual(by_id[second_id], group_id)

    def test_asset_saves_optional_description(self):
        res = self.local.post('/api/assets', json={
            'name': 'Mandiri',
            'opening_balance': 500000,
            'description': 'Rekening gaji',
        })
        self.assertEqual(res.status_code, 200)
        asset = db.get_assets()[0]
        self.assertEqual(asset['description'], 'Rekening gaji')

        updated = self.local.post('/api/assets', json={
            'id': asset['id'],
            'name': 'Mandiri',
            'opening_balance': 750000,
            'description': '',
        })
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(db.get_assets()[0]['description'], '')

    def test_budgets_api_keeps_months_separate(self):
        expense_id = next(c['id'] for c in db.get_categories() if c['type'] == 'expense')
        bank_type = db.get_asset_types()[0]['id']
        db.add_asset('BCA', bank_type, None, 2_000_000)
        asset_id = db.get_assets()[0]['id']

        self.assertEqual(self.local.post('/api/budgets', json={'month': '2026-12', 'category': expense_id, 'amount': 1_000_000}).status_code, 200)
        self.assertEqual(self.local.post('/api/budgets', json={'month': '2027-01', 'category': expense_id, 'amount': 1_200_000}).status_code, 200)
        self.assertEqual(self.local.post('/api/transactions', json={
            'day': '2026-12-20', 'kind': 'expense', 'category': expense_id, 'asset': asset_id, 'description': 'Makan Des', 'amount': 150_000
        }).status_code, 200)

        budgets = self.local.get('/api/data').json()['budgets']
        by_month = {b['month']: b for b in budgets}
        self.assertEqual(by_month['2026-12']['amount'], 1_000_000)
        self.assertEqual(by_month['2026-12']['spent'], 150_000)
        self.assertEqual(by_month['2027-01']['amount'], 1_200_000)
        self.assertEqual(by_month['2027-01']['spent'], 0)

    def test_transactions_api_updates_and_restores_asset_balance(self):
        bank_type = db.get_asset_types()[0]['id']
        db.add_asset('Mandiri', bank_type, None, 500_000)
        db.add_asset('DANA', bank_type, None, 200_000)
        assets = {a['name']: a['id'] for a in db.get_assets()}

        self.assertEqual(self.local.post('/api/transactions', json={
            'day': '2026-12-23', 'kind': 'expense', 'asset': assets['Mandiri'], 'description': 'Belanja', 'amount': 100_000
        }).status_code, 200)
        data = self.local.get('/api/data').json()
        tx_id = data['transactions'][0]['id']
        balances = {a['name']: a['balance'] for a in data['assets']}
        self.assertEqual(balances['Mandiri'], 400_000)
        self.assertEqual(balances['DANA'], 200_000)

        self.assertEqual(self.local.post('/api/transactions', json={
            'id': tx_id, 'day': '2026-12-23', 'kind': 'expense', 'asset': assets['DANA'], 'description': 'Belanja', 'amount': 75_000
        }).status_code, 200)
        balances = {a['name']: a['balance'] for a in self.local.get('/api/data').json()['assets']}
        self.assertEqual(balances['Mandiri'], 500_000)
        self.assertEqual(balances['DANA'], 125_000)

        self.assertEqual(self.local.delete(f'/api/transactions/{tx_id}').status_code, 200)
        balances = {a['name']: a['balance'] for a in self.local.get('/api/data').json()['assets']}
        self.assertEqual(balances['Mandiri'], 500_000)
        self.assertEqual(balances['DANA'], 200_000)


if __name__ == '__main__':
    unittest.main()
