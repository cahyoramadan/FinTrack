import streamlit as st
from config import APP_NAME, DB_PATH
from database.db import initialize_database, get_database_summary

st.set_page_config(page_title=APP_NAME, page_icon="💳", layout="wide")

st.markdown("""
<style>
    .stApp { background: #f7f9fc; color: #172033; }
    [data-testid="stSidebar"] { background: #ffffff; border-right: 1px solid #e8edf4; }
    .block-container { padding-top: 2rem; max-width: 1200px; }
    div[data-testid="stMetric"] {
        background: #ffffff; border: 1px solid #e8edf4;
        padding: 18px; border-radius: 14px;
    }
    .hero {
        background: #ffffff; border: 1px solid #e8edf4;
        border-radius: 16px; padding: 24px; margin-bottom: 20px;
    }
    .muted { color: #68758a; }
</style>
""", unsafe_allow_html=True)

initialize_database()

with st.sidebar:
    st.title("💳 FinTrack")
    language = st.selectbox("Language / Bahasa", ["Indonesia", "English"])
    st.caption("Personal Finance Dashboard")
    st.divider()
    st.write("**Tahap 1 / Stage 1**")
    st.write("Project setup & database initialization")

id_mode = language == "Indonesia"
title = "Ringkasan Proyek" if id_mode else "Project Overview"
description = (
    "Fondasi FinTrack sudah siap. Database lokal berhasil disiapkan dan aplikasi dapat dijalankan."
    if id_mode else
    "The FinTrack foundation is ready. The local database has been initialized and the app is running."
)

st.markdown(f"""
<div class="hero">
  <h1 style="margin-bottom:6px;">{title}</h1>
  <p class="muted" style="margin:0;">{description}</p>
</div>
""", unsafe_allow_html=True)

summary = get_database_summary()
c1, c2, c3 = st.columns(3)
c1.metric("Database", "SQLite", help=str(DB_PATH))
c2.metric("Tables", summary["tables"])
c3.metric("Transactions", summary["transactions"])

st.subheader("Status / Status")
status_label = "Siap digunakan" if id_mode else "Ready to use"
st.success(f"✓ {status_label}")

if id_mode:
    st.markdown("""
    **Yang sudah disiapkan**
    - Struktur folder proyek.
    - Database SQLite lokal.
    - Tabel transaksi, kategori, anggaran, dan target tabungan.
    - Pilihan bahasa Indonesia dan English.
    - Tampilan dasar clean white.

    **Tahap berikutnya:** membangun modul pencatatan transaksi (tambah, edit, hapus).
    """)
else:
    st.markdown("""
    **What is included**
    - Project folder structure.
    - Local SQLite database.
    - Transactions, categories, budgets, and savings tables.
    - Indonesian and English language selection.
    - Clean white starter interface.

    **Next stage:** build the transaction module (create, edit, delete).
    """)

with st.expander("Database location / Lokasi database"):
    st.code(str(DB_PATH))
    st.caption("The database file is created automatically when the app starts.")
