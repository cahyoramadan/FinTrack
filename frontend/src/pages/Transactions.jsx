import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LockedModal } from '@/components/LockedModal';
import { RupiahInput } from '@/components/RupiahInput';
import { Spinner } from '@/components/Spinner';
import { api } from '@/lib/api';
import { rupiah, signedRupiah } from '@/lib/rupiah';
import { dayLabel, fullDayLabel, monthLabel, shiftDay, shiftMonth, thisMonth, today } from '@/lib/dates';

function downloadCsv(filename, headers, rows) {
  const escape = v => {
    const text = String(v ?? '');
    const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const body = [headers, ...rows].map(r => r.map(escape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function TransactionForm({ row, data, onDone, onCancel, onDirtyChange, onBusyChange }) {
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = {
      kind: row?.type ?? 'expense',
      day: row?.transaction_date ?? today(),
      asset: row?.asset_id ? String(row.asset_id) : (data.assets[0] ? String(data.assets[0].id) : ''),
      category: row?.category_id ? String(row.category_id) : '',
      description: row?.description ?? '',
      amount: row?.amount ?? '',
    };
  }
  const initial = initialRef.current;

  const [kind, setKind] = useState(initial.kind);
  const [day, setDay] = useState(initial.day);
  const [asset, setAsset] = useState(initial.asset);
  const [category, setCategory] = useState(initial.category);
  const [description, setDescription] = useState(initial.description);
  const [amount, setAmount] = useState(initial.amount);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isDirty = (
    kind !== initial.kind ||
    day !== initial.day ||
    asset !== initial.asset ||
    category !== initial.category ||
    description !== initial.description ||
    String(amount) !== String(initial.amount)
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  const categories = data.categories.filter(c => c.type === kind);
  const selectedAsset = data.assets.find(a => String(a.id) === asset) ?? null;

  useEffect(() => {
    if (data.assets.length === 0) {
      setAsset('');
      return;
    }
    const exists = data.assets.some(a => String(a.id) === asset);
    if (!exists) {
      setAsset(String(data.assets[0].id));
    }
  }, [data.assets, asset]);

  const numericAmount = Number(amount) || 0;
  // When editing an existing expense on the same asset, add back its old amount to check available balance.
  const effectiveBalance = selectedAsset
    ? selectedAsset.balance + (row && row.type === 'expense' && String(row.asset_id) === asset ? row.amount : 0)
    : 0;
  const exceedsBalance = kind === 'expense' && selectedAsset && numericAmount > 0 && numericAmount > effectiveBalance;

  function switchKind(next) {
    setKind(next);
    setCategory('');
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!asset) {
      setError('Pilih sumber dana (aset) terlebih dahulu.');
      return;
    }
    if (!description.trim()) {
      setError('Keterangan transaksi wajib diisi.');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setError('Masukkan nominal lebih dari Rp0.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api('transactions', {
        method: 'POST',
        body: {
          id: row?.id ?? null,
          day,
          kind,
          asset: Number(asset),
          category: category ? Number(category) : null,
          description: description.trim(),
          amount: Number(amount),
        },
      });
      await onDone(row ? 'Transaksi diperbarui.' : 'Transaksi ditambahkan.');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="segmented" role="group" aria-label="Jenis transaksi">
        <button
          type="button"
          className={kind === 'expense' ? 'is-active' : ''}
          aria-pressed={kind === 'expense'}
          onClick={() => switchKind('expense')}
        >
          Pengeluaran
        </button>
        <button
          type="button"
          className={kind === 'income' ? 'is-active' : ''}
          aria-pressed={kind === 'income'}
          onClick={() => switchKind('income')}
        >
          Pemasukan
        </button>
      </div>

      <div className="form-grid">
        <label>
          Tanggal
          <input type="date" value={day} onChange={e => setDay(e.target.value)} required />
        </label>
        <label>
          Sumber dana (Aset)
          <select value={asset} onChange={e => setAsset(e.target.value)} required>
            <option value="">Pilih sumber dana</option>
            {data.assets.map(a => (
              <option key={a.id} value={a.id}>{a.name} ({rupiah(a.balance)})</option>
            ))}
          </select>
        </label>
      </div>

      <label>
        Kategori
        <select value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">Tanpa kategori</option>
          {categories.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </label>

      <label>
        Keterangan
        <input
          type="text"
          maxLength={200}
          placeholder="Contoh: Makan siang, Gaji bulanan"
          value={description}
          onChange={e => setDescription(e.target.value)}
          required
        />
      </label>

      <label>
        Jumlah
        <RupiahInput value={amount} onValueChange={setAmount} required placeholder="0" />
      </label>

      {exceedsBalance && (
        <p className="form-hint" role="note">
          Saldo {selectedAsset.name} saat ini {rupiah(effectiveBalance)}. Pengeluaran ini akan membuat saldo menjadi negatif.
        </p>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
          Batal
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <><Spinner size={15} /> Menyimpan...</> : 'Simpan'}
        </button>
      </div>
    </form>
  );
}

export function Transactions({ data, onRefresh, onNavigate, onStatus }) {
  const [periodMode, setPeriodMode] = useState('monthly');
  const [selectedDay, setSelectedDay] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(thisMonth);
  const [selectedYear, setSelectedYear] = useState(() => today().slice(0, 4));
  const [categoryFilter, setCategoryFilter] = useState('');
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [dialog, setDialog] = useState(null);
  const [formDirty, setFormDirty] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [busyDelete, setBusyDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  function openDialog(next) {
    setFormDirty(false);
    setFormBusy(false);
    setDeleteError('');
    setDialog(next);
  }

  function closeDialog() {
    setFormDirty(false);
    setFormBusy(false);
    setDeleteError('');
    setDialog(null);
  }

  const assetNames = useMemo(
    () => new Map(data.assets.map(a => [a.id, a.name])),
    [data.assets]
  );
  const categoryNames = useMemo(
    () => new Map(data.categories.map(c => [c.id, c.name])),
    [data.categories]
  );

  const availableYears = useMemo(() => {
    const currentYear = Number(today().slice(0, 4));
    const years = new Set([currentYear - 1, currentYear, currentYear + 1, Number(selectedYear)]);
    for (const tx of data.transactions) {
      const y = Number(tx.transaction_date.slice(0, 4));
      if (!Number.isNaN(y)) years.add(y);
    }
    return [...years].sort((a, b) => b - a).map(String);
  }, [data.transactions, selectedYear]);

  const activePeriodLabel = useMemo(() => {
    if (periodMode === 'daily') return fullDayLabel(selectedDay);
    if (periodMode === 'yearly') return `Tahun ${selectedYear}`;
    return monthLabel(selectedMonth);
  }, [periodMode, selectedDay, selectedMonth, selectedYear]);

  function shiftPeriod(delta) {
    if (periodMode === 'daily') {
      setSelectedDay(prev => shiftDay(prev, delta));
    } else if (periodMode === 'yearly') {
      setSelectedYear(prev => String(Number(prev) + delta));
    } else {
      setSelectedMonth(prev => shiftMonth(prev, delta));
    }
  }

  const periodTransactions = useMemo(() => {
    return data.transactions.filter(tx => {
      if (periodMode === 'daily') return tx.transaction_date === selectedDay;
      if (periodMode === 'yearly') return tx.transaction_date.startsWith(`${selectedYear}-`);
      return tx.transaction_date.startsWith(`${selectedMonth}-`);
    });
  }, [data.transactions, periodMode, selectedDay, selectedMonth, selectedYear]);

  const periodTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of periodTransactions) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return { income, expense, net: income - expense, count: periodTransactions.length };
  }, [periodTransactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = periodTransactions.filter(tx => {
      if (kind !== 'all' && tx.type !== kind) return false;
      if (categoryFilter === 'none' && tx.category_id !== null) return false;
      if (categoryFilter && categoryFilter !== 'none' && String(tx.category_id) !== categoryFilter) return false;
      if (q) {
        const desc = (tx.description || '').toLowerCase();
        const cat = (categoryNames.get(tx.category_id) || 'tanpa kategori').toLowerCase();
        const ast = (assetNames.get(tx.asset_id) || '').toLowerCase();
        if (!desc.includes(q) && !cat.includes(q) && !ast.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.transaction_date.localeCompare(b.transaction_date) || a.id - b.id;
      if (sortBy === 'highest') return b.amount - a.amount || b.id - a.id;
      if (sortBy === 'lowest') return a.amount - b.amount || a.id - b.id;
      return b.transaction_date.localeCompare(a.transaction_date) || b.id - a.id;
    });
  }, [periodTransactions, kind, categoryFilter, query, sortBy, categoryNames, assetNames]);

  const hasExtraFilter = Boolean(query.trim() || categoryFilter || kind !== 'all');

  function resetExtraFilters() {
    setQuery('');
    setCategoryFilter('');
    setKind('all');
  }

  async function confirmDelete() {
    if (busyDelete) return;
    setBusyDelete(true);
    setDeleteError('');
    try {
      await api(`transactions/${dialog.row.id}`, { method: 'DELETE' });
      closeDialog();
      await onRefresh();
      onStatus('Transaksi dihapus.');
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setBusyDelete(false);
    }
  }

  function exportCsv() {
    const head = ['Tanggal', 'Jenis', 'Kategori', 'Aset', 'Keterangan', 'Jumlah'];
    const rows = filtered.map(tx => [
      tx.transaction_date,
      tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      categoryNames.get(tx.category_id) ?? 'Tanpa kategori',
      assetNames.get(tx.asset_id) ?? '',
      tx.description,
      tx.amount,
    ]);
    downloadCsv('fintrack-transaksi.csv', head, rows);
  }

  const noAssets = data.assets.length === 0;

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Transaksi</h1>
          <p className="muted">Catat semua pemasukan dan pengeluaranmu.</p>
        </div>
        <div className="head-actions">
          {filtered.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={exportCsv}>
              Unduh CSV
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={noAssets}
            onClick={() => openDialog({ mode: 'add' })}
          >
            Tambah transaksi
          </button>
        </div>
      </div>

      {noAssets ? (
        <section className="panel empty-state">
          <h2>Belum ada aset</h2>
          <p className="muted">
            Tambahkan rekening bank, e-wallet, atau tunai dulu di Kelola Aset sebelum mencatat transaksi.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('kelola-aset')}>
            Buka Kelola Aset
          </button>
        </section>
      ) : data.transactions.length === 0 ? (
        <section className="panel empty-state">
          <h2>Belum ada transaksi</h2>
          <p className="muted">Catat pemasukan atau pengeluaran pertamamu.</p>
          <button type="button" className="btn btn-primary" onClick={() => openDialog({ mode: 'add' })}>
            Tambah transaksi
          </button>
        </section>
      ) : (
        <>
          <section className="panel period-panel" aria-label="Filter periode transaksi">
            <div className="period-toolbar">
              <div className="segmented" role="group" aria-label="Mode tampilan periode">
                {[
                  ['daily', 'Harian'],
                  ['monthly', 'Bulanan'],
                  ['yearly', 'Tahunan'],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={periodMode === mode ? 'is-active' : ''}
                    aria-pressed={periodMode === mode}
                    onClick={() => setPeriodMode(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="period-controls">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-label="Periode sebelumnya"
                  onClick={() => shiftPeriod(-1)}
                >
                  Sebelumnya
                </button>

                {periodMode === 'daily' && (
                  <label className="period-input-label">
                    <span className="sr-only">Pilih tanggal</span>
                    <input
                      type="date"
                      value={selectedDay}
                      onChange={e => {
                        if (e.target.value) setSelectedDay(e.target.value);
                      }}
                    />
                  </label>
                )}

                {periodMode === 'monthly' && (
                  <label className="period-input-label">
                    <span className="sr-only">Pilih bulan dan tahun</span>
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={e => {
                        if (e.target.value) setSelectedMonth(e.target.value);
                      }}
                    />
                  </label>
                )}

                {periodMode === 'yearly' && (
                  <label className="period-input-label">
                    <span className="sr-only">Pilih tahun</span>
                    <select value={selectedYear} onChange={e => setSelectedYear(e.target.value)}>
                      {availableYears.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </label>
                )}

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-label="Periode berikutnya"
                  onClick={() => shiftPeriod(1)}
                >
                  Berikutnya
                </button>
              </div>
            </div>

            <div className="period-status-row">
              <p className="period-active-heading">
                Periode aktif: <strong>{activePeriodLabel}</strong>{' '}
                <span className="muted tabular">({periodTotals.count} transaksi)</span>
              </p>
            </div>

            <div className="period-summary" aria-label={`Ringkasan transaksi ${activePeriodLabel}`}>
              <div className="metric-item">
                <span className="muted">Total pemasukan</span>
                <strong className="tabular text-green">{rupiah(periodTotals.income)}</strong>
              </div>
              <div className="metric-item">
                <span className="muted">Total pengeluaran</span>
                <strong className="tabular text-red">{rupiah(periodTotals.expense)}</strong>
              </div>
              <div className="metric-item">
                <span className="muted">Selisih periode</span>
                <strong className={`tabular${periodTotals.net < 0 ? ' text-red' : ''}`}>
                  {periodTotals.net > 0 ? `+${rupiah(periodTotals.net)}` : rupiah(periodTotals.net)}
                </strong>
              </div>
            </div>
          </section>

          <div className="filter-bar">
            <label className="filter-search">
              <span>Cari</span>
              <input
                type="search"
                placeholder="Cari keterangan, kategori, aset..."
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </label>
            <label className="filter-category">
              <span>Kategori</span>
              <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}>
                <option value="">Semua kategori</option>
                <option value="none">Tanpa kategori</option>
                {data.categories.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type === 'income' ? 'Pemasukan' : 'Pengeluaran'})
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-sort">
              <span>Urutkan</span>
              <select value={sortBy} onChange={e => setSortBy(e.target.value)}>
                <option value="newest">Tanggal terbaru</option>
                <option value="oldest">Tanggal terlama</option>
                <option value="highest">Nominal terbesar</option>
                <option value="lowest">Nominal terkecil</option>
              </select>
            </label>
            <div className="segmented" role="group" aria-label="Filter jenis">
              {[
                ['all', 'Semua'],
                ['income', 'Pemasukan'],
                ['expense', 'Pengeluaran'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={kind === key ? 'is-active' : ''}
                  aria-pressed={kind === key}
                  onClick={() => setKind(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <section className="panel table-panel">
            {filtered.length === 0 ? (
              <div className="empty-box">
                <p>
                  {periodTransactions.length === 0
                    ? `Belum ada transaksi pada ${activePeriodLabel}. Pilih periode lain atau tambahkan transaksi baru.`
                    : `Tidak ada transaksi yang cocok dengan filter pencarian pada ${activePeriodLabel}.`}
                </p>
                {hasExtraFilter ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={resetExtraFilters}>
                    Reset filter
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openDialog({ mode: 'add' })}>
                    Tambah transaksi
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="desktop-table">
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Tanggal</th>
                          <th scope="col">Keterangan</th>
                          <th scope="col">Kategori</th>
                          <th scope="col">Aset</th>
                          <th scope="col" className="num">Jumlah</th>
                          <th scope="col" className="num">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map(tx => (
                          <tr key={tx.id}>
                            <td className="nowrap">{dayLabel(tx.transaction_date)}</td>
                            <td>{tx.description}</td>
                            <td className="muted">{categoryNames.get(tx.category_id) ?? 'Tanpa kategori'}</td>
                            <td>{assetNames.get(tx.asset_id) ?? '-'}</td>
                            <td className={`num tabular nowrap ${tx.type === 'income' ? 'text-green' : 'text-red'}`}>
                              <strong>{signedRupiah(tx.amount, tx.type)}</strong>
                            </td>
                            <td className="num nowrap">
                              <div className="table-actions">
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  onClick={() => openDialog({ mode: 'edit', row: tx })}
                                >
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost text-red"
                                  onClick={() => openDialog({ mode: 'delete', row: tx })}
                                >
                                  Hapus
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <ul className="mobile-card-list" aria-label="Daftar transaksi">
                  {filtered.map(tx => (
                    <li key={tx.id} className="mobile-card">
                      <div className="mobile-card-top">
                        <span className="mobile-card-title">{tx.description}</span>
                        <strong className={`tabular nowrap ${tx.type === 'income' ? 'text-green' : 'text-red'}`}>
                          {signedRupiah(tx.amount, tx.type)}
                        </strong>
                      </div>
                      <p className="mobile-card-meta">
                        {dayLabel(tx.transaction_date)} · {categoryNames.get(tx.category_id) ?? 'Tanpa kategori'} · {assetNames.get(tx.asset_id) ?? '-'}
                      </p>
                      <div className="mobile-card-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openDialog({ mode: 'edit', row: tx })}
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost text-red btn-sm"
                          onClick={() => openDialog({ mode: 'delete', row: tx })}
                        >
                          Hapus
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </>
      )}

      <LockedModal
        open={!!dialog}
        title={
          dialog?.mode === 'delete'
            ? 'Hapus transaksi'
            : dialog?.mode === 'edit'
              ? 'Ubah transaksi'
              : 'Tambah transaksi'
        }
        description={
          dialog?.mode === 'delete'
            ? 'Saldo aset akan otomatis menyesuaikan setelah transaksi dihapus.'
            : 'Semua nominal dalam bilangan bulat Rupiah.'
        }
        isDirty={dialog?.mode === 'delete' ? false : formDirty}
        isBusy={dialog?.mode === 'delete' ? busyDelete : formBusy}
        onClose={closeDialog}
      >
        {({ requestCancel }) =>
          dialog?.mode === 'delete' ? (
            <div className="stack">
              <p>
                Hapus <strong>{dialog.row.description}</strong> ({rupiah(dialog.row.amount)})?
              </p>
              {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
              <div className="dialog-actions">
                <button type="button" className="btn btn-secondary" onClick={requestCancel} disabled={busyDelete}>
                  Batal
                </button>
                <button type="button" className="btn btn-danger" onClick={confirmDelete} disabled={busyDelete}>
                  {busyDelete ? <><Spinner size={15} /> Menghapus...</> : 'Hapus'}
                </button>
              </div>
            </div>
          ) : dialog ? (
            <TransactionForm
              key={dialog.mode === 'edit' ? `edit-${dialog.row.id}` : 'add'}
              row={dialog.row}
              data={data}
              onDirtyChange={setFormDirty}
              onBusyChange={setFormBusy}
              onCancel={requestCancel}
              onDone={async message => {
                closeDialog();
                await onRefresh();
                onStatus(message);
              }}
            />
          ) : null
        }
      </LockedModal>
    </div>
  );
}
