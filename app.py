from datetime import date, timedelta
from finance import summarize, report_csv
import sqlite3
import pandas as pd
import plotly.express as px
import streamlit as st
from config import APP_NAME, DB_PATH
from database.db import *

st.set_page_config(page_title=APP_NAME, page_icon="💳", layout="wide")
initialize_database()

ID = {"Dashboard":"Ringkasan", "Transactions":"Transaksi", "Budgets":"Anggaran", "Savings goals":"Target tabungan", "Categories":"Kategori", "Income":"Pemasukan", "Expense":"Pengeluaran", "Date":"Tanggal", "Type":"Jenis", "Category":"Kategori", "Description":"Keterangan", "Amount (IDR)":"Jumlah (Rp)", "Add transaction":"Transaksi baru", "Save":"Simpan", "Delete":"Hapus", "New category":"Kategori baru", "Category name":"Nama kategori", "Budget month":"Bulan anggaran", "Budget limit (IDR)":"Batas anggaran (Rp)", "Goal name":"Nama target", "Target (IDR)":"Target (Rp)", "Current savings (IDR)":"Tabungan saat ini (Rp)", "Target date (optional)":"Tanggal target (opsional)", "Total income":"Total pemasukan", "Total expenses":"Total pengeluaran", "Net balance":"Saldo bersih", "Your finances":"Keuangan Anda", "Cash flow · 6 months":"Arus kas · 6 bulan", "Expenses by category":"Pengeluaran per kategori", "Recent transactions":"Transaksi terbaru", "No transactions yet.":"Belum ada transaksi.", "Save transaction":"Simpan transaksi", "Save category":"Simpan kategori", "Save budget":"Simpan anggaran", "Save goal":"Simpan target", "New goal":"Target baru", "Spent":"Terpakai", "Remaining":"Sisa", "Uncategorized":"Tanpa kategori", "Download transactions CSV":"Unduh transaksi CSV", "No budgets yet.":"Belum ada anggaran.", "No savings goals yet.":"Belum ada target tabungan.", "All":"Semua", "Language":"Bahasa"}
EN = {"Dashboard":"Dashboard", "Transactions":"Transactions", "Budgets":"Budgets", "Savings goals":"Savings goals", "Categories":"Categories", "Income":"Income", "Expense":"Expense", "Date":"Date", "Type":"Type", "Category":"Category", "Description":"Description", "Amount (IDR)":"Amount (IDR)", "Add transaction":"New transaction", "Save":"Save", "Delete":"Delete", "New category":"New category", "Category name":"Category name", "Budget month":"Budget month", "Budget limit (IDR)":"Budget limit (IDR)", "Goal name":"Goal name", "Target (IDR)":"Target (IDR)", "Current savings (IDR)":"Current savings (IDR)", "Target date (optional)":"Target date (optional)", "Total income":"Total income", "Total expenses":"Total expenses", "Net balance":"Net balance", "Your finances":"Your finances", "Cash flow · 6 months":"Cash flow · 6 months", "Expenses by category":"Expenses by category", "Recent transactions":"Recent transactions", "No transactions yet.":"No transactions yet.", "Save transaction":"Save transaction", "Save category":"Save category", "Save budget":"Save budget", "Save goal":"Save goal", "New goal":"New goal", "Spent":"Spent", "Remaining":"Remaining", "Uncategorized":"Uncategorized", "Download transactions CSV":"Download transactions CSV", "No budgets yet.":"No budgets yet.", "No savings goals yet.":"No savings goals yet.", "All":"All", "Language":"Language"}
with st.sidebar:
    st.title(":material/account_balance_wallet: FinTrack")
    lang = st.selectbox("Bahasa / Language", ["Indonesia", "English"])
    t = ID if lang == "Indonesia" else EN
    pages = {"Dashboard": "space_dashboard", "Transactions": "receipt_long", "Budgets": "pie_chart", "Savings goals": "savings", "Categories": "sell"}
    pages.update({'Reports': 'monitoring', 'Settings': 'settings'})
    labels = {'Reports': 'Laporan', 'Settings': 'Pengaturan'} if lang == 'Indonesia' else {}
    page = st.radio("Navigasi" if lang == "Indonesia" else "Navigation", list(pages),
                    format_func=lambda name: f":material/{pages[name]}: {t.get(name, labels.get(name, name))}", key="navigation")
    st.divider()
    st.caption("Data disimpan lokal · SQLite" if lang == "Indonesia" else "Data stored locally · SQLite")
tr = {"income":t["Income"], "expense":t["Expense"]}
cats = get_categories()
catnames = {c["id"]:c["name"] for c in cats}
today = date.today()
money = lambda n: ("Rp " if lang == "Indonesia" else "IDR ") + f"{n:,.0f}"

if page == "Dashboard":
    intro, period = st.columns([3, 1], vertical_alignment="bottom")
    with intro:
        st.title(t["Your finances"])
        st.caption("Pantau arus kas dan pengeluaran bulanan Anda." if lang == "Indonesia" else "Track your cash flow and monthly spending.")
    with period:
        m = st.date_input("Bulan ringkasan" if lang == "Indonesia" else "Overview month", value=today.replace(day=1), key="month")
    start = m.replace(day=1).isoformat()
    end = (m.replace(day=28)+pd.Timedelta(days=4)).replace(day=1).isoformat()
    rows = get_transactions(start,end); df = pd.DataFrame(rows)
    inc = df.loc[df.type=="income","amount"].sum() if not df.empty else 0
    exp = df.loc[df.type=="expense","amount"].sum() if not df.empty else 0
    a, b, c = st.columns(3)
    a.metric(t["Total income"], money(inc), border=True)
    b.metric(t["Total expenses"], money(exp), border=True)
    c.metric(t["Net balance"], money(inc - exp), border=True)
    st.divider()
    l,r = st.columns(2)
    with l:
        st.subheader(t["Cash flow · 6 months"])
        months = pd.period_range(end=pd.Period(m,freq="M"),periods=6,freq="M")
        allrows = get_transactions(months[0].start_time.date().isoformat(),(months[-1].end_time+pd.Timedelta(days=1)).date().isoformat())
        if allrows:
            x=pd.DataFrame(allrows); x["month"]=pd.to_datetime(x.transaction_date).dt.to_period("M").astype(str)
            x=x.pivot_table(index="month",columns="type",values="amount",aggfunc="sum",fill_value=0).reindex(months.astype(str),fill_value=0).rename_axis('month').reset_index()
            for k in ("income","expense"):
                if k not in x: x[k]=0
            x=x.melt(id_vars="month",value_vars=["income","expense"],var_name="type",value_name="amount"); x["type"]=x.type.map(tr)
            st.plotly_chart(px.bar(x,x="month",y="amount",color="type",barmode="group",labels={"month":"Bulan / Month","amount":t["Amount (IDR)"],"type":t["Type"]}),width="stretch")
        else: st.info(t["No transactions yet."])
    with r:
        st.subheader(t["Expenses by category"])
        x=df[df.type=="expense"].copy() if not df.empty else pd.DataFrame()
        if not x.empty:
            x["category"]=x.category_id.map(catnames).fillna(t["Uncategorized"]); st.plotly_chart(px.pie(x,names="category",values="amount",hole=.5),width="stretch")
        else: st.info(t["No transactions yet."])
    st.subheader(t["Recent transactions"])
    if not df.empty:
        df["category"]=df.category_id.map(catnames).fillna(t["Uncategorized"]); df["type"]=df.type.map(tr)
        st.dataframe(df[["transaction_date","type","category","description","amount"]].sort_values("transaction_date",ascending=False),hide_index=True,width="stretch")
    else: st.info(t["No transactions yet."])

elif page == "Transactions":
    st.title(t["Transactions"])
    with st.expander("＋ "+t["Add transaction"],expanded=False):
        kind = st.selectbox(t["Type"], ["expense", "income"], format_func=tr.get, key="add_kind")
        with st.form("add", clear_on_submit=True):
            d, c, a = st.columns(3)
            day = d.date_input(t["Date"], value=today)
            options={i:n for i,n in catnames.items() if next(q["type"] for q in cats if q["id"]==i)==kind}
            cat=c.selectbox(t["Category"],list(options),format_func=lambda i:options[i]) if options else None
            amount=a.number_input(t["Amount (IDR)"],min_value=.01,step=10000.0); desc=st.text_input(t["Description"])
            if st.form_submit_button(t["Save transaction"],type="primary"):
                try: add_transaction(day.isoformat(),kind,cat,desc,amount); st.success("Tersimpan / Saved"); st.rerun()
                except (ValueError,sqlite3.IntegrityError): st.error("Isi keterangan dan jumlah yang valid / Enter a description and valid amount")
    rows=get_transactions()
    if rows:
        df=pd.DataFrame(rows); df["category"]=df.category_id.map(catnames).fillna(t["Uncategorized"]); df["type"]=df.type.map(tr)
        st.dataframe(df[["transaction_date","type","category","description","amount"]],hide_index=True,width="stretch")
        opts={r["id"]:f'{r["transaction_date"]} · {r["description"]} · {money(r["amount"])}' for r in rows}
        ident=st.selectbox("Ubah / Edit",list(opts),format_func=lambda i:opts[i]); row=next(z for z in rows if z["id"]==ident)
        with st.form("edit"):
            day=st.date_input(t["Date"],value=date.fromisoformat(row["transaction_date"])); kl=st.selectbox(t["Type"],[t["Expense"],t["Income"]],index=0 if row["type"]=="expense" else 1); kind="expense" if kl==t["Expense"] else "income"
            options={i:n for i,n in catnames.items() if next(q["type"] for q in cats if q["id"]==i)==kind}; ids=list(options); old=row["category_id"] if row["category_id"] in options else (ids[0] if ids else None)
            cat=st.selectbox(t["Category"],ids,index=ids.index(old) if old else 0,format_func=lambda i:options[i]) if ids else None
            desc=st.text_input(t["Description"],value=row["description"]); amount=st.number_input(t["Amount (IDR)"],min_value=.01,value=float(row["amount"]),step=10000.0)
            x,y=st.columns(2)
            if x.form_submit_button(t["Save"],type="primary"): update_transaction(ident,day.isoformat(),kind,cat,desc,amount); st.rerun()
            if y.form_submit_button(t["Delete"]): delete_transaction(ident); st.rerun()
        st.download_button(t["Download transactions CSV"],df.to_csv(index=False).encode("utf-8-sig"),"fintrack_transactions.csv","text/csv")
    else: st.info(t["No transactions yet."])

elif page == "Categories":
    st.title(t["Categories"])
    with st.form("category",clear_on_submit=True):
        kl=st.selectbox(t["Type"],[t["Expense"],t["Income"]]); name=st.text_input(t["Category name"])
        if st.form_submit_button(t["Save category"],type="primary"):
            try: add_category(name,"expense" if kl==t["Expense"] else "income"); st.rerun()
            except (ValueError,sqlite3.IntegrityError): st.error("Nama kategori kosong atau sudah ada / Name is blank or already exists")
    if cats:
        st.dataframe(pd.DataFrame([{t["Category name"]:c["name"],t["Type"]:tr[c["type"]]} for c in cats]),hide_index=True,width="stretch")
        options={c["id"]:c["name"] for c in cats}; ident=st.selectbox(t["Delete"],list(options),format_func=lambda i:options[i])
        if st.button(t["Delete"]):
            try:
                delete_category(ident)
            except ValueError:
                st.error("Kategori masih dipakai oleh transaksi atau anggaran." if lang == "Indonesia" else "This category is still used by transactions or budgets.")
            else:
                st.rerun()

elif page == "Budgets":
    st.title(t["Budgets"]); options={c["id"]:c["name"] for c in cats if c["type"]=="expense"}
    with st.form("budget",clear_on_submit=True):
        month=st.date_input(t["Budget month"],value=today.replace(day=1)); cat=st.selectbox(t["Category"],list(options),format_func=lambda i:options[i]) if options else None
        amount=st.number_input(t["Budget limit (IDR)"],min_value=.01,step=100000.0)
        if st.form_submit_button(t["Save budget"],type="primary") and cat:
            try: add_budget(cat,month.strftime("%Y-%m"),amount); st.rerun()
            except ValueError: st.error("Jumlah harus lebih dari nol / Amount must be positive")
    budgets=get_budgets()
    if not budgets: st.info(t["No budgets yet."])
    for z in budgets:
        with st.container(border=True):
            a,b,c=st.columns([3,2,1]); a.markdown(f'**{z["category"]}** · {z["month"]}'); b.write(f'{t["Spent"]}: {money(z["spent"])} / {money(z["amount"])}'); c.write(f'{t["Remaining"]}: {money(z["amount"]-z["spent"])}'); st.progress(min(1,z["spent"]/z["amount"]))
            if st.button(t["Delete"],key=f'b{z["id"]}'): delete_budget(z["id"]); st.rerun()

elif page == "Reports":
    def local(id_text, en_text):
        return id_text if lang == 'Indonesia' else en_text

    st.title(local('Laporan', 'Reports'))
    st.caption(local('Ringkas pemasukan dan pengeluaran berdasarkan rentang tanggal.', 'Summarize income and expenses over a date range.'))
    a, b, c = st.columns(3)
    start = a.date_input(local('Dari tanggal', 'Start date'), today.replace(day=1))
    end = b.date_input(local('Sampai tanggal', 'End date'), today, max_value=date(9999, 12, 30))
    periods = {'daily': local('Harian', 'Daily'), 'weekly': local('Mingguan', 'Weekly'),
               'monthly': local('Bulanan', 'Monthly'), 'yearly': local('Tahunan', 'Yearly')}
    period = c.selectbox(local('Kelompokkan', 'Group by'), list(periods), format_func=periods.get)
    if start > end:
        st.error(local('Tanggal akhir tidak boleh mendahului tanggal awal.', 'The end date must not precede the start date.'))
    else:
        report = summarize(get_transactions(start.isoformat(), (end + timedelta(days=1)).isoformat()), period)
        if report:
            headers = [local('Awal periode', 'Period start'), t['Income'], t['Expense'], t['Net balance']]
            display = [(day, float(inc), float(exp), float(net)) for day, inc, exp, net in report]
            st.dataframe(pd.DataFrame(display, columns=headers), hide_index=True, width='stretch')
            st.download_button(local('Unduh laporan CSV', 'Download report CSV'), report_csv(headers, report), 'fintrack_report.csv', 'text/csv')
        else:
            st.info(t['No transactions yet.'])

elif page == "Settings":
    st.title(labels.get(page, page))
    indonesia = lang == 'Indonesia'
    st.subheader('Profil lokal' if indonesia else 'Local profile')
    with st.form('profile'):
        name = st.text_input('Nama tampilan' if indonesia else 'Display name', get_profile_name(), max_chars=80)
        if st.form_submit_button(t['Save'], type='primary'):
            save_profile_name(name)
            st.success('Profil disimpan.' if indonesia else 'Profile saved.')
    st.divider()
    st.subheader('Tampilan dan privasi' if indonesia else 'Appearance and privacy')
    st.write('Mata uang: Rupiah (IDR).' if indonesia else 'Currency: Indonesian rupiah (IDR).')
    st.write('Ubah tema terang atau gelap lewat menu Streamlit → Settings.' if indonesia else 'Switch between light and dark in the Streamlit menu → Settings.')
    st.info('Profil bukan akun masuk. Data disimpan di komputer ini; batasi akses lewat akun sistem operasi.' if indonesia else 'This profile is not a sign-in account. Data stays on this computer; restrict access using your operating system account.')

else:
    st.title(t["Savings goals"])
    with st.form("goal",clear_on_submit=True):
        name=st.text_input(t["Goal name"]); target=st.number_input(t["Target (IDR)"],min_value=.01,step=100000.0); current=st.number_input(t["Current savings (IDR)"],min_value=0.0,step=10000.0); due=st.date_input(t["Target date (optional)"],value=None)
        if st.form_submit_button(t["Save goal"],type="primary"):
            try: add_goal(name,target,current,due.isoformat() if due else None); st.rerun()
            except ValueError: st.error("Nama dan target valid diperlukan / Name and valid target required")
    goals=get_goals()
    if not goals: st.info(t["No savings goals yet."])
    for z in goals:
        with st.container(border=True):
            st.markdown(f'**{z["name"]}** · {money(z["current_amount"])} / {money(z["target_amount"])}'); st.progress(min(1,z["current_amount"]/z["target_amount"]))
            with st.form(f'g{z["id"]}'):
                current=st.number_input(t["Current savings (IDR)"],min_value=0.0,value=float(z["current_amount"]),step=10000.0); a,b=st.columns(2)
                if a.form_submit_button(t["Save"]): update_goal(z["id"],current); st.rerun()
                if b.form_submit_button(t["Delete"]): delete_goal(z["id"]); st.rerun()

with st.expander("Database / Lokasi database"):
    st.code(str(DB_PATH))
