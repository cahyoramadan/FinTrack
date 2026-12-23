import React, { useMemo, useState } from 'react';
import { PinSetup } from '@/components/PinSetup';
import { compactRupiah, rupiah, signedRupiah } from '@/lib/rupiah';
import { dayLabel, monthLabel, monthsEndingAt, shortMonthLabel, thisMonth } from '@/lib/dates';

function CashFlowChart({ series }) {
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const maxVal = Math.max(...series.flatMap(s => [s.income, s.expense]), 1);
  const hasData = series.some(s => s.income > 0 || s.expense > 0);

  if (!hasData) {
    return (
      <div className="empty-box">
        <p>Belum ada catatan arus kas dalam 6 bulan terakhir.</p>
      </div>
    );
  }

  const width = 520;
  const height = 210;
  const padLeft = 58;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 30;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const step = chartW / series.length;
  const barW = Math.min(20, step * 0.28);
  const ticks = [0, 0.5, 1];
  const activeIdx = hovered !== null ? hovered : selected;
  const active = activeIdx !== null ? series[activeIdx] : null;

  return (
    <div className="chart-wrap">
      <div className="chart-meta">
        <div className="legend">
          <span><i className="swatch swatch-income" aria-hidden="true" />Pemasukan</span>
          <span><i className="swatch swatch-expense" aria-hidden="true" />Pengeluaran</span>
        </div>
        <span className="chart-readout tabular">
          {active
            ? `${monthLabel(active.month)}: +${rupiah(active.income)} / -${rupiah(active.expense)}`
            : 'Ketuk atau arahkan ke batang untuk detail'}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="bar-svg"
        role="img"
        aria-label="Grafik pemasukan dan pengeluaran 6 bulan terakhir"
        onMouseLeave={() => setHovered(null)}
      >
        {ticks.map(t => {
          const y = padTop + chartH * (1 - t);
          return (
            <g key={t}>
              <line x1={padLeft} x2={width - padRight} y1={y} y2={y} className="grid-line" />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" className="axis-text">
                {compactRupiah(Math.round(maxVal * t))}
              </text>
            </g>
          );
        })}
        {series.map((item, idx) => {
          const cx = padLeft + step * idx + step / 2;
          const incH = (item.income / maxVal) * chartH;
          const expH = (item.expense / maxVal) * chartH;
          const incY = padTop + chartH - incH;
          const expY = padTop + chartH - expH;
          const isActive = activeIdx === idx;
          return (
            <g
              key={item.month}
              className={`bar-group${isActive ? ' is-active' : ''}`}
              tabIndex={0}
              role="button"
              aria-label={`${monthLabel(item.month)}: Pemasukan ${rupiah(item.income)}, Pengeluaran ${rupiah(item.expense)}`}
              aria-pressed={selected === idx}
              onMouseEnter={() => setHovered(idx)}
              onFocus={() => setHovered(idx)}
              onBlur={() => setHovered(null)}
              onClick={() => setSelected(prev => (prev === idx ? null : idx))}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelected(prev => (prev === idx ? null : idx));
                }
              }}
            >
              <rect
                x={cx - step / 2}
                y={padTop}
                width={step}
                height={chartH + padBottom}
                fill="transparent"
              />
              <rect
                x={cx - barW - 2}
                y={incY}
                width={barW}
                height={Math.max(incH, item.income > 0 ? 2 : 0)}
                rx="3"
                className="bar-income"
              >
                <title>{`${monthLabel(item.month)}: Pemasukan ${rupiah(item.income)}`}</title>
              </rect>
              <rect
                x={cx + 2}
                y={expY}
                width={barW}
                height={Math.max(expH, item.expense > 0 ? 2 : 0)}
                rx="3"
                className="bar-expense"
              >
                <title>{`${monthLabel(item.month)}: Pengeluaran ${rupiah(item.expense)}`}</title>
              </rect>
              <text x={cx} y={height - 8} textAnchor="middle" className="axis-text">
                {shortMonthLabel(item.month)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Dashboard({ data, hasPin, onPinCreated, onNavigate }) {
  const [month, setMonth] = useState(thisMonth);

  const assetNames = useMemo(
    () => new Map(data.assets.map(a => [a.id, a.name])),
    [data.assets]
  );
  const categoryNames = useMemo(
    () => new Map(data.categories.map(c => [c.id, c.name])),
    [data.categories]
  );

  const totalAssets = useMemo(
    () => data.assets.reduce((sum, a) => sum + a.balance, 0),
    [data.assets]
  );

  const monthlyTx = useMemo(
    () => data.transactions.filter(t => t.transaction_date.startsWith(month)),
    [data.transactions, month]
  );

  const monthIncome = monthlyTx.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const monthExpense = monthlyTx.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const monthNet = monthIncome - monthExpense;

  const sixMonths = useMemo(() => {
    const keys = monthsEndingAt(month, 6);
    const map = new Map(keys.map(k => [k, { month: k, income: 0, expense: 0 }]));
    for (const tx of data.transactions) {
      const m = tx.transaction_date.slice(0, 7);
      const bucket = map.get(m);
      if (bucket) bucket[tx.type] += tx.amount;
    }
    return keys.map(k => map.get(k));
  }, [data.transactions, month]);

  const spendingByCategory = useMemo(() => {
    const totals = new Map();
    for (const tx of monthlyTx) {
      if (tx.type !== 'expense') continue;
      const label = categoryNames.get(tx.category_id) ?? 'Tanpa kategori';
      totals.set(label, (totals.get(label) || 0) + tx.amount);
    }
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, amount]) => ({ name, amount }));
  }, [monthlyTx, categoryNames]);

  const monthBudgets = useMemo(
    () => data.budgets.filter(b => b.month === month),
    [data.budgets, month]
  );

  const recentTx = data.transactions.slice(0, 5);

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Ringkasan keuangan untuk {monthLabel(month)}</p>
        </div>
        <label className="month-picker">
          <span>Bulan</span>
          <input type="month" value={month} onChange={e => setMonth(e.target.value)} />
        </label>
      </div>

      {!hasPin && <PinSetup onCreated={onPinCreated} />}

      <section className="panel hero-balance" aria-label="Ringkasan saldo dan arus kas">
        <div className="hero-primary">
          <span className="eyebrow-text">Total saldo semua aset</span>
          <strong className={`hero-amount tabular${totalAssets < 0 ? ' text-red' : ''}`}>
            {rupiah(totalAssets)}
          </strong>
          {data.assets.length === 0 && (
            <p className="muted">
              Belum ada aset tercatat.{' '}
              <button type="button" className="text-link" onClick={() => onNavigate('kelola-aset')}>
                Tambah aset sekarang
              </button>
            </p>
          )}
        </div>
        <div className="hero-metrics">
          <div className="metric-item">
            <span className="muted">Pemasukan bulan ini</span>
            <strong className="tabular text-green">{rupiah(monthIncome)}</strong>
          </div>
          <div className="metric-item">
            <span className="muted">Pengeluaran bulan ini</span>
            <strong className="tabular text-red">{rupiah(monthExpense)}</strong>
          </div>
          <div className="metric-item">
            <span className="muted">Selisih bulan ini</span>
            <strong className={`tabular${monthNet < 0 ? ' text-red' : ''}`}>
              {monthNet > 0 ? `+${rupiah(monthNet)}` : rupiah(monthNet)}
            </strong>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel">
          <h2>Pemasukan vs pengeluaran, 6 bulan terakhir</h2>
          <CashFlowChart series={sixMonths} />
        </section>

        <section className="panel">
          <h2>Pengeluaran per kategori bulan ini</h2>
          {spendingByCategory.length === 0 ? (
            <div className="empty-box">
              <p>Belum ada pengeluaran di {monthLabel(month)}.</p>
            </div>
          ) : (
            <ul className="meter-list">
              {spendingByCategory.map(item => {
                const pct = monthExpense > 0 ? Math.round((item.amount / monthExpense) * 100) : 0;
                return (
                  <li key={item.name}>
                    <div className="meter-head">
                      <span>{item.name}</span>
                      <span className="tabular">
                        <strong>{rupiah(item.amount)}</strong> <span className="muted">({pct}%)</span>
                      </span>
                    </div>
                    <div className="meter-track" aria-hidden="true">
                      <div className="meter-fill" style={{ width: `${Math.max(pct, 2)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="grid-2">
        <section className="panel">
          <div className="section-head">
            <h2>Sisa anggaran bulan ini</h2>
            <button type="button" className="text-link" onClick={() => onNavigate('kelola-pengaturan')}>
              Atur anggaran
            </button>
          </div>
          {monthBudgets.length === 0 ? (
            <div className="empty-box">
              <p>Belum ada anggaran untuk {monthLabel(month)}.</p>
              <button type="button" className="btn btn-secondary" onClick={() => onNavigate('kelola-pengaturan')}>
                Tambah anggaran
              </button>
            </div>
          ) : (
            <ul className="meter-list">
              {monthBudgets.map(b => {
                const remaining = b.amount - b.spent;
                const pct = Math.min(100, Math.round((b.spent / b.amount) * 100));
                const over = remaining < 0;
                return (
                  <li key={b.id}>
                    <div className="meter-head">
                      <span>{b.category}</span>
                      <span className={`tabular${over ? ' text-red' : ''}`}>
                        {over ? `Lebih ${rupiah(Math.abs(remaining))}` : `Sisa ${rupiah(remaining)}`}
                      </span>
                    </div>
                    <div className="meter-track" aria-hidden="true">
                      <div
                        className={`meter-fill${over ? ' meter-over' : ''}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="meter-sub tabular muted">
                      Terpakai {rupiah(b.spent)} dari {rupiah(b.amount)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="section-head">
            <h2>5 transaksi terakhir</h2>
            <button type="button" className="text-link" onClick={() => onNavigate('transaksi')}>
              Lihat semua
            </button>
          </div>
          {recentTx.length === 0 ? (
            <div className="empty-box">
              <p>Belum ada transaksi. Catat pemasukan atau pengeluaran pertamamu.</p>
              <button type="button" className="btn btn-secondary" onClick={() => onNavigate('transaksi')}>
                Buka Transaksi
              </button>
            </div>
          ) : (
            <ul className="tx-compact">
              {recentTx.map(tx => (
                <li key={tx.id}>
                  <div>
                    <p className="tx-desc">{tx.description}</p>
                    <p className="muted tx-meta">
                      {dayLabel(tx.transaction_date)} · {assetNames.get(tx.asset_id) ?? 'Aset'}
                      {tx.category_id ? ` · ${categoryNames.get(tx.category_id) ?? ''}` : ''}
                    </p>
                  </div>
                  <strong className={`tabular ${tx.type === 'income' ? 'text-green' : 'text-red'}`}>
                    {signedRupiah(tx.amount, tx.type)}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
