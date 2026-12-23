"""Local FinTrack server: React build + JSON API, reachable on localhost and the Wi-Fi address."""
import hashlib
import hmac
import secrets
import socket
import sqlite3
import threading
import time
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from database import db

FRONTEND = Path(__file__).resolve().parents[1] / 'frontend'
LOOPBACK = {'127.0.0.1', '::1'}
MAX_ATTEMPTS = 5
LOCK_SECONDS = 60

Pin = Field(pattern=r'^\d{4,6}$')


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid')


class PinIn(Strict):
    pin: str = Pin
    current: str | None = None


class CurrentPinIn(Strict):
    current: str


class TransactionIn(Strict):
    id: int | None = None
    day: date
    kind: Literal['income', 'expense']
    category: int | None = None
    asset: int | None = None
    description: str = Field(max_length=200)
    amount: int


class CategoryIn(Strict):
    name: str
    kind: Literal['income', 'expense']


class BudgetIn(Strict):
    month: str = Field(pattern=r'^\d{4}-(0[1-9]|1[0-2])$')
    category: int
    amount: int


class AssetIn(Strict):
    id: int | None = None
    name: str
    type: int | None = None
    group: int | None = None
    opening_balance: int = 0
    description: str = Field(default='', max_length=200)


class NameIn(Strict):
    name: str


class AssetGroupIn(Strict):
    id: int | None = None
    name: str
    asset_ids: list[int] = Field(default_factory=list)


def hash_pin(pin, salt=None):
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(pin.encode(), salt=salt, n=2**14, r=8, p=1)
    return f'{salt.hex()}${digest.hex()}'


def pin_matches(pin, stored):
    salt, _ = stored.split('$')
    return hmac.compare_digest(hash_pin(pin, bytes.fromhex(salt)), stored)


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def new_session():
    token = secrets.token_urlsafe(32)
    db.create_session(token_hash(token))
    return {'token': token}


def bearer(request):
    scheme, _, token = request.headers.get('authorization', '').partition(' ')
    return token if scheme.lower() == 'bearer' and token else None


def is_local(request):
    return request.client is not None and request.client.host in LOOPBACK


def lan_ip():
    # Connecting a UDP socket sends no packets; it only picks the outbound interface.
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(('10.255.255.255', 1))
            return probe.getsockname()[0]
        except OSError:
            return '127.0.0.1'


def create_app(hosts):
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    failures = {}

    @app.middleware('http')
    async def guard(request: Request, call_next):
        # Rejecting unknown Host headers blocks DNS-rebinding pages from reading the API.
        if request.headers.get('host') not in hosts:
            return JSONResponse({'detail': 'Akses ditolak'}, 403)
        response = await call_next(request)
        response.headers['Cache-Control'] = 'no-store'
        response.headers['Content-Security-Policy'] = ("default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; "
                                                       "img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")
        return response

    def authorized(request: Request):
        if db.get_setting('pin_hash') is None:
            if not is_local(request):
                raise HTTPException(403, 'Buat PIN dulu dari laptop yang menjalankan FinTrack.')
            return
        token = bearer(request)
        if not token or not db.touch_session(token_hash(token)):
            raise HTTPException(401, 'Sesi berakhir. Masukkan PIN.')

    def check_pin(request, pin):
        stored = db.get_setting('pin_hash')
        client = request.client.host if request.client else '?'
        count, locked_until = failures.get(client, (0, 0))
        wait = int(locked_until - time.monotonic()) + 1
        if locked_until and wait > 0:
            raise HTTPException(429, f'Terlalu banyak percobaan. Coba lagi dalam {wait} detik.')
        if stored and pin_matches(pin, stored):
            failures.pop(client, None)
            return
        count += 1
        if count >= MAX_ATTEMPTS:
            failures[client] = (0, time.monotonic() + LOCK_SECONDS)
            raise HTTPException(429, f'Terlalu banyak percobaan. Coba lagi dalam {LOCK_SECONDS} detik.')
        failures[client] = (count, 0)
        raise HTTPException(400, f'PIN salah. Sisa {MAX_ATTEMPTS - count} percobaan.')

    def run(action, *args):
        try:
            action(*args)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        except sqlite3.IntegrityError as exc:
            raise HTTPException(400, 'Nama sudah dipakai atau data masih terhubung.') from exc
        return {'ok': True}

    @app.get('/')
    def home():
        return FileResponse(FRONTEND / 'dist' / 'index.html')

    app.mount('/assets', StaticFiles(directory=FRONTEND / 'dist' / 'assets', check_dir=False), name='assets')

    @app.get('/health')
    def health():
        return {'status': 'ok'}

    @app.get('/api/session')
    def session(request: Request):
        has_pin = db.get_setting('pin_hash') is not None
        token = bearer(request)
        valid = has_pin and bool(token) and db.touch_session(token_hash(token))
        return {'pin': has_pin, 'authenticated': valid or (not has_pin and is_local(request)), 'local': is_local(request)}

    @app.post('/api/pin')
    def create_pin(body: PinIn, request: Request):
        if db.get_setting('pin_hash') is not None:
            raise HTTPException(409, 'PIN sudah dibuat.')
        if not is_local(request):
            raise HTTPException(403, 'Buat PIN dulu dari laptop yang menjalankan FinTrack.')
        db.set_setting('pin_hash', hash_pin(body.pin))
        return new_session()

    @app.post('/api/login')
    def login(body: PinIn, request: Request):
        check_pin(request, body.pin)
        return new_session()

    @app.post('/api/logout')
    def logout(request: Request):
        if token := bearer(request):
            db.delete_session(token_hash(token))
        return {'ok': True}

    @app.put('/api/pin', dependencies=[Depends(authorized)])
    def change_pin(body: PinIn, request: Request):
        check_pin(request, body.current or '')
        db.set_setting('pin_hash', hash_pin(body.pin))
        db.delete_all_sessions()
        return new_session()

    @app.post('/api/pin/remove', dependencies=[Depends(authorized)])
    def remove_pin(body: CurrentPinIn, request: Request):
        check_pin(request, body.current)
        db.set_setting('pin_hash', None)
        db.delete_all_sessions()
        return {'ok': True}

    @app.get('/api/data', dependencies=[Depends(authorized)])
    def data():
        return dict(transactions=db.get_transactions(), categories=db.get_categories(), budgets=db.get_budgets(),
                    assets=db.get_assets(), asset_types=db.get_asset_types(), asset_groups=db.get_asset_groups())

    @app.post('/api/transactions', dependencies=[Depends(authorized)])
    def save_transaction(r: TransactionIn):
        args = (r.day.isoformat(), r.kind, r.category, r.asset, r.description, r.amount)
        return run(db.add_transaction, *args) if r.id is None else run(db.update_transaction, r.id, *args)

    @app.post('/api/categories', dependencies=[Depends(authorized)])
    def save_category(r: CategoryIn):
        return run(db.add_category, r.name, r.kind)

    @app.post('/api/budgets', dependencies=[Depends(authorized)])
    def save_budget(r: BudgetIn):
        return run(db.add_budget, r.category, r.month, r.amount)

    @app.post('/api/assets', dependencies=[Depends(authorized)])
    def save_asset(r: AssetIn):
        args = (r.name, r.type, r.group, r.opening_balance, r.description)
        return run(db.add_asset, *args) if r.id is None else run(db.update_asset, r.id, *args)

    @app.post('/api/asset-types', dependencies=[Depends(authorized)])
    def save_asset_type(r: NameIn):
        return run(db.add_asset_type, r.name)

    @app.post('/api/asset-groups', dependencies=[Depends(authorized)])
    def save_asset_group(r: AssetGroupIn):
        if r.id is None:
            return run(db.add_asset_group, r.name, r.asset_ids)
        return run(db.update_asset_group, r.id, r.name, r.asset_ids)

    removers = {'transactions': db.delete_transaction, 'categories': db.delete_category, 'budgets': db.delete_budget,
                'assets': db.delete_asset, 'asset-types': db.delete_asset_type, 'asset-groups': db.delete_asset_group}

    @app.delete('/api/{section}/{record_id}', dependencies=[Depends(authorized)])
    def remove(section: str, record_id: int):
        if section not in removers:
            raise HTTPException(404)
        return run(removers[section], record_id)

    return app


def main():
    import argparse
    import uvicorn

    parser = argparse.ArgumentParser(description='Run the local FinTrack web app.')
    parser.add_argument('--port', type=int, default=8501)
    parser.add_argument('--desktop', action='store_true')
    args = parser.parse_args()
    if not 1024 <= args.port <= 65535:
        raise SystemExit('Port must be between 1024 and 65535.')
    if not (FRONTEND / 'dist' / 'index.html').is_file():
        raise SystemExit('Build frontend first: npm --prefix frontend run build')
    db.initialize_database()
    ip = '127.0.0.1' if args.desktop else lan_ip()
    hosts = {f'localhost:{args.port}', f'127.0.0.1:{args.port}', f'{ip}:{args.port}'}
    with socket.socket() as listener:
        try:
            listener.bind(('127.0.0.1' if args.desktop else '0.0.0.0', args.port))
        except OSError as exc:
            raise SystemExit(f'Cannot start FinTrack on port {args.port}: {exc}') from exc
        server = uvicorn.Server(uvicorn.Config(create_app(hosts), access_log=False))
        local_url = f'http://localhost:{args.port}'
        if not args.desktop:
            shown = local_url if ip == '127.0.0.1' else f'http://{ip}:{args.port} (di laptop ini: {local_url})'
            print(f'Buka {shown}', flush=True)
            server.run(sockets=[listener])
            return
        import webview
        worker = threading.Thread(target=server.run, kwargs={'sockets': [listener]}, daemon=True)
        worker.start()
        try:
            webview.create_window('FinTrack Desktop', local_url, width=1160, height=780, min_size=(720, 520))
            webview.start(gui='edgechromium')
        finally:
            server.should_exit = True
            worker.join(timeout=5)


if __name__ == '__main__':
    main()
