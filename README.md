# FinTrack

**Personal Finance Management Dashboard**

FinTrack is a personal finance dashboard built with Python, Streamlit, and SQLite. It is designed for one user and supports Indonesian and English interface labels.

## Current progress

### Stage 1: Project setup
- [x] Initial Streamlit application
- [x] Clean white starter layout
- [x] Indonesian / English language selector
- [x] SQLite database initialization
- [x] Database schema for transactions, categories, budgets, and savings goals

### Planned stages
- [ ] Transaction CRUD
- [ ] Income and expense categories
- [ ] Dashboard metrics and charts
- [ ] Monthly budgets
- [ ] Savings goals
- [ ] CSV / PDF reports
- [ ] Tests and deployment

## Requirements

- Python 3.10 or newer
- pip

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/USERNAME/fintrack.git
cd fintrack
```

Replace `USERNAME` with your GitHub username.

### 2. Create a virtual environment

Windows PowerShell:

```powershell
py -m venv .venv
.venv\\Scripts\\Activate.ps1
```

macOS / Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies

```bash
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 4. Run the application

```bash
streamlit run app.py
```

Streamlit will display a local URL, usually `http://localhost:8501`.

## Database

The SQLite database is created automatically at `data/fintrack.db` on the first app launch.

The database file is intentionally excluded from Git because it contains local user data. The schema is versioned in `database/schema.sql`.

## Project structure

```text
fintrack/
├── app.py
├── config.py
├── requirements.txt
├── README.md
├── .gitignore
├── database/
│   ├── __init__.py
│   ├── db.py
│   └── schema.sql
└── data/
    └── fintrack.db  # generated locally, not committed
```

## Privacy

FinTrack currently runs locally and does not send financial records to an external service. Do not commit your generated database or real financial data to GitHub.

## License

MIT. Add a `LICENSE` file before publishing if you want to distribute the project under this license.
