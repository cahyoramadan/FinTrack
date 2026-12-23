# FinTrack

FinTrack is a personal finance dashboard built with React, FastAPI, and SQLite. The interface is in Indonesian, amounts are whole Rupiah (`Rp1.000.000`), and data is stored on this computer in `data/fintrack.db`.

## Features

- **Dashboard**: total balance across all assets, monthly income and expenses, six-month cash flow, spending per category, remaining budget, and latest transactions.
- **Transaksi**: record income and expenses against an asset (bank account, e-wallet, cash), filter by month and type, export CSV.
- **Aset**: balances per asset, per group (for example "Dana Darurat"), and per asset type. Balance = opening balance + income − expenses.
- **Kelola Pengaturan**: income and expense categories, monthly budgets per expense category, PIN.
- **Kelola Aset**: assets, asset types (Bank, E-Wallet, Tunai, Investasi by default), and asset groups.

## Install and build

From the project root in PowerShell:

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
```

## Run

```powershell
.\fintrack.cmd start     # prints http://<wifi-ip>:8501 and http://localhost:8501
.\fintrack.cmd status
.\fintrack.cmd reset     # restart, also picks up a new Wi-Fi address
.\fintrack.cmd stop
```

The server keeps running after `start` returns. Pass `-Port 8502` to each command to use another port. Runtime state and logs are stored in `.fintrack-run/`.

The server listens on every network interface so a phone on the same Wi-Fi can open it. The first time, Windows Firewall asks about `python.exe`: allow **Private networks** only.

## PIN

- Until a PIN exists, FinTrack only answers requests from this computer. Create the PIN (4-6 digits) from the card on the Dashboard.
- After that, every visit needs the PIN, on this computer too. The session lives in the browser tab: closing the tab signs out, refreshing does not. Sessions also end after 12 hours idle.
- Five wrong attempts from one device lock it for 60 seconds.
- Change or remove the PIN in **Kelola Pengaturan**. Both sign out every open session.

## Optional Windows desktop window

After building the frontend, the same app can open in a PyWebView window using Microsoft Edge WebView2. This mode listens on `127.0.0.1` only:

```powershell
.\.venv\Scripts\python.exe -m backend.app --desktop
```

Set `$env:FINTRACK_DB_PATH` before launching to use a separate database. The database and its tables are created or migrated automatically on launch; existing records are kept.

## Tests

```powershell
.\.venv\Scripts\python.exe -m unittest tests.test_db tests.test_app
```

## Data and privacy

All records are stored locally and nothing is sent to an external service. The database is excluded from Git; keep a separate backup if you need to preserve your records. All SQL lives in `database/db.py` to keep a later move to PostgreSQL contained.
