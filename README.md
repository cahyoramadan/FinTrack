# FinTrack

FinTrack is a local personal finance dashboard built with Streamlit and SQLite. It supports Indonesian and English, and stores financial data on this computer in `data/fintrack.db`.

## Features

- Dashboard with monthly income, expenses, net balance, six-month cash flow and spending by category.
- Add, edit and delete income and expense transactions; filter dashboard totals by month.
- Manage expense and income categories. Starter categories are created automatically on first launch.
- Set monthly category budgets and track spending against each limit.
- Create savings goals and update progress.
- Export transaction data to CSV.
- Build daily, weekly (Monday start), monthly, and yearly reports for an inclusive date range, and download the summary as CSV.
- Save a local display name in Settings. This profile does not provide authentication.

## Run locally

Requires Python 3.10 or newer.

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
streamlit run app.py
```

Open the local address printed by Streamlit, usually `http://localhost:8501`. The database and its tables are created automatically on first launch. Existing database contents are retained.

## Run in the background on Windows

From the project directory in PowerShell, after setting up `.venv`:

```powershell
.\fintrack.ps1 start
.\fintrack.ps1 status
.\fintrack.ps1 reset
.\fintrack.ps1 stop
```

Open http://127.0.0.1:8501. `reset` restarts the server without deleting data. This launcher controls only processes it started. If you specify `-Port 8502`, use the same port with each command. Logs are in `.fintrack-run/`.

## Data and privacy

All records are stored locally. FinTrack does not require an account or send records to an external service. The local database is excluded from Git; keep a separate backup if you need to preserve your records.
