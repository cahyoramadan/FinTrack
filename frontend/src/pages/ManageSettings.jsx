import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LockedModal } from '@/components/LockedModal';
import { RupiahInput } from '@/components/RupiahInput';
import { PinSetup } from '@/components/PinSetup';
import { Spinner } from '@/components/Spinner';
import { api, session } from '@/lib/api';
import { rupiah } from '@/lib/rupiah';
import { monthLabel, shiftMonth, thisMonth } from '@/lib/dates';

function CategorySection({ title, kind, items, onRefresh, onStatus, onRequestDelete }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function add(e) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setError('Nama kategori wajib diisi.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api('categories', { method: 'POST', body: { name: name.trim(), kind } });
      setName('');
      await onRefresh();
      onStatus('Kategori ditambahkan.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel category-panel">
      <div className="section-head">
        <h2>{title}</h2>
        <span className="muted tabular">{items.length} kategori</span>
      </div>
      <form className="inline-add" onSubmit={add}>
        <input
          type="text"
          maxLength={80}
          placeholder={`Nama kategori ${kind === 'income' ? 'pemasukan' : 'pengeluaran'}`}
          aria-label={`Tambah ${title}`}
          value={name}
          onChange={e => setName(e.target.value)}
          required
        />
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <><Spinner size={15} /> Menyimpan...</> : 'Tambah'}
        </button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="category-list-container" role="region" aria-label={`Daftar ${title}`}>
        {items.length === 0 ? (
          <div className="category-empty">
            <p className="muted">Belum ada kategori. Tambahkan kategori baru melalui formulir di atas.</p>
          </div>
        ) : (
          <ul className="chip-list category-scroll-list">
            {items.map(c => (
              <li key={c.id} className="category-item">
                <span>{c.name}</span>
                <button
                  type="button"
                  className="btn btn-ghost text-red btn-sm"
                  onClick={() => onRequestDelete(c)}
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function EditBudgetForm({ budget, onDone, onCancel, onDirtyChange, onBusyChange }) {
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = { amount: budget.amount };
  }
  const initial = initialRef.current;

  const [amount, setAmount] = useState(initial.amount);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isDirty = String(amount) !== String(initial.amount);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!amount || Number(amount) <= 0) {
      setError('Masukkan batas anggaran lebih dari Rp0.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api('budgets', {
        method: 'POST',
        body: { month: budget.month, category: Number(budget.category_id), amount: Number(amount) },
      });
      await onDone(`Anggaran ${budget.category} (${monthLabel(budget.month)}) diperbarui.`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="form-grid">
        <label>
          Bulan
          <input type="text" value={monthLabel(budget.month)} disabled />
        </label>
        <label>
          Kategori
          <input type="text" value={budget.category} disabled />
        </label>
      </div>
      <label>
        Batas anggaran
        <RupiahInput value={amount} onValueChange={setAmount} required placeholder="0" />
      </label>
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

function PinSection({ hasPin, onPinChanged, onStatus }) {
  const [current, setCurrent] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [removeCurrent, setRemoveCurrent] = useState('');
  const [error, setError] = useState('');
  const [removeError, setRemoveError] = useState('');
  const [busyChange, setBusyChange] = useState(false);
  const [busyRemove, setBusyRemove] = useState(false);

  if (!hasPin) {
    return <PinSetup onCreated={() => onPinChanged(true, 'PIN berhasil dibuat.')} />;
  }

  async function changePin(e) {
    e.preventDefault();
    if (busyChange || busyRemove) return;
    if (!/^\d{4,6}$/.test(nextPin)) {
      setError('PIN baru harus 4 sampai 6 angka.');
      return;
    }
    if (nextPin !== confirm) {
      setError('Konfirmasi PIN baru tidak sama.');
      return;
    }
    setBusyChange(true);
    setError('');
    try {
      const res = await api('pin', { method: 'PUT', body: { current, pin: nextPin } });
      session.set(res.token);
      setCurrent('');
      setNextPin('');
      setConfirm('');
      onStatus('PIN diperbarui. Perangkat lain harus masuk ulang.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyChange(false);
    }
  }

  async function removePin(e) {
    e.preventDefault();
    if (busyChange || busyRemove) return;
    setBusyRemove(true);
    setRemoveError('');
    try {
      await api('pin/remove', { method: 'POST', body: { current: removeCurrent } });
      session.clear();
      setRemoveCurrent('');
      onPinChanged(false, 'PIN dihapus. Akses sekarang hanya dari laptop ini.');
    } catch (err) {
      setRemoveError(err.message);
    } finally {
      setBusyRemove(false);
    }
  }

  return (
    <section className="panel">
      <h2>PIN keamanan</h2>
      <p className="muted">
        Mengubah atau menghapus PIN akan mengeluarkan semua sesi yang sedang terbuka di perangkat lain.
      </p>
      <div className="grid-2 pin-forms">
        <form className="stack" onSubmit={changePin}>
          <h3>Ubah PIN</h3>
          <label>
            PIN saat ini
            <input
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={6}
              value={current}
              onChange={e => setCurrent(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </label>
          <label>
            PIN baru (4–6 angka)
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={6}
              value={nextPin}
              onChange={e => setNextPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </label>
          <label>
            Ulangi PIN baru
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={6}
              value={confirm}
              onChange={e => setConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div>
            <button type="submit" className="btn btn-primary" disabled={busyChange || busyRemove}>
              {busyChange ? <><Spinner size={15} /> Menyimpan...</> : 'Simpan PIN baru'}
            </button>
          </div>
        </form>

        <form className="stack" onSubmit={removePin}>
          <h3>Hapus PIN</h3>
          <p className="muted">
            Tanpa PIN, FinTrack hanya dapat diakses dari laptop ini dan perangkat di Wi-Fi akan diblokir.
          </p>
          <label>
            PIN saat ini
            <input
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={6}
              value={removeCurrent}
              onChange={e => setRemoveCurrent(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </label>
          {removeError && <p className="form-error" role="alert">{removeError}</p>}
          <div>
            <button type="submit" className="btn btn-danger" disabled={busyChange || busyRemove}>
              {busyRemove ? <><Spinner size={15} /> Menghapus...</> : 'Hapus PIN'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

export function ManageSettings({ data, hasPin, onRefresh, onPinChanged, onStatus }) {
  const incomeCategories = useMemo(
    () => data.categories.filter(c => c.type === 'income'),
    [data.categories]
  );
  const expenseCategories = useMemo(
    () => data.categories.filter(c => c.type === 'expense'),
    [data.categories]
  );

  const [month, setMonth] = useState(thisMonth);
  const [category, setCategory] = useState(() => (expenseCategories[0] ? String(expenseCategories[0].id) : ''));
  const [amount, setAmount] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const [busyBudget, setBusyBudget] = useState(false);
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

  useEffect(() => {
    if (expenseCategories.length === 0) {
      setCategory('');
      return;
    }
    const exists = expenseCategories.some(c => String(c.id) === category);
    if (!exists) {
      setCategory(String(expenseCategories[0].id));
    }
  }, [expenseCategories, category]);

  const monthBudgets = useMemo(
    () => data.budgets.filter(b => b.month === month),
    [data.budgets, month]
  );

  const savedMonths = useMemo(() => {
    const unique = [...new Set(data.budgets.map(b => b.month))];
    return unique.sort((a, b) => b.localeCompare(a));
  }, [data.budgets]);

  const budgetTotals = useMemo(() => {
    const limit = monthBudgets.reduce((sum, b) => sum + b.amount, 0);
    const spent = monthBudgets.reduce((sum, b) => sum + b.spent, 0);
    return { limit, spent, remaining: limit - spent };
  }, [monthBudgets]);

  async function saveBudget(e) {
    e.preventDefault();
    if (busyBudget) return;
    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      setBudgetError('Pilih bulan dan tahun anggaran terlebih dahulu.');
      return;
    }
    if (!category) {
      setBudgetError('Pilih kategori pengeluaran.');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setBudgetError('Masukkan batas anggaran lebih dari Rp0.');
      return;
    }
    setBusyBudget(true);
    setBudgetError('');
    try {
      await api('budgets', {
        method: 'POST',
        body: { month, category: Number(category), amount: Number(amount) },
      });
      setAmount('');
      await onRefresh();
      onStatus(`Anggaran ${monthLabel(month)} disimpan.`);
    } catch (err) {
      setBudgetError(err.message);
    } finally {
      setBusyBudget(false);
    }
  }

  async function confirmDeleteCategory() {
    if (busyDelete) return;
    setBusyDelete(true);
    setDeleteError('');
    try {
      await api(`categories/${dialog.item.id}`, { method: 'DELETE' });
      closeDialog();
      await onRefresh();
      onStatus('Kategori dihapus.');
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setBusyDelete(false);
    }
  }

  async function confirmDeleteBudget() {
    if (busyDelete) return;
    setBusyDelete(true);
    setDeleteError('');
    try {
      await api(`budgets/${dialog.item.id}`, { method: 'DELETE' });
      closeDialog();
      await onRefresh();
      onStatus('Anggaran dihapus.');
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setBusyDelete(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Kelola Pengaturan</h1>
          <p className="muted">Atur kategori pemasukan, kategori pengeluaran, anggaran bulanan, dan PIN.</p>
        </div>
      </div>

      <div className="grid-2">
        <CategorySection
          title="Kategori pemasukan"
          kind="income"
          items={incomeCategories}
          onRefresh={onRefresh}
          onStatus={onStatus}
          onRequestDelete={item => openDialog({ mode: 'delete-category', item })}
        />
        <CategorySection
          title="Kategori pengeluaran"
          kind="expense"
          items={expenseCategories}
          onRefresh={onRefresh}
          onStatus={onStatus}
          onRequestDelete={item => openDialog({ mode: 'delete-category', item })}
        />
      </div>

      <section className="panel">
        <div className="section-head">
          <div>
            <h2>Pengaturan anggaran bulanan</h2>
            <p className="muted">Anggaran disimpan terpisah per bulan dan tahun. Menampilkan periode {monthLabel(month)}.</p>
          </div>
          <div className="period-nav" aria-label="Navigasi bulan anggaran">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label="Bulan sebelumnya"
              onClick={() => setMonth(prev => shiftMonth(prev, -1))}
            >
              Sebelumnya
            </button>
            <strong className="period-active-label nowrap">{monthLabel(month)}</strong>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label="Bulan berikutnya"
              onClick={() => setMonth(prev => shiftMonth(prev, 1))}
            >
              Berikutnya
            </button>
          </div>
        </div>

        {savedMonths.length > 0 && (
          <div className="saved-months" aria-label="Bulan yang sudah memiliki anggaran">
            <span className="muted">Bulan tersimpan:</span>
            <div className="saved-month-list">
              {savedMonths.map(m => (
                <button
                  key={m}
                  type="button"
                  className={`month-chip${m === month ? ' is-active' : ''}`}
                  aria-pressed={m === month}
                  onClick={() => setMonth(m)}
                >
                  {monthLabel(m)}
                </button>
              ))}
            </div>
          </div>
        )}

        <form className="inline-form" onSubmit={saveBudget}>
          <label>
            Bulan dan tahun
            <input
              type="month"
              value={month}
              onChange={e => {
                if (e.target.value) setMonth(e.target.value);
              }}
              required
            />
          </label>
          <label>
            Kategori pengeluaran
            <select value={category} onChange={e => setCategory(e.target.value)} required>
              <option value="">Pilih kategori</option>
              {expenseCategories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label>
            Batas anggaran
            <RupiahInput value={amount} onValueChange={setAmount} required placeholder="0" />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busyBudget || expenseCategories.length === 0}>
            {busyBudget ? <><Spinner size={15} /> Menyimpan...</> : 'Simpan anggaran'}
          </button>
        </form>
        {budgetError && <p className="form-error" role="alert">{budgetError}</p>}

        {monthBudgets.length === 0 ? (
          <div className="empty-box">
            <p>Belum ada anggaran untuk {monthLabel(month)}. Pilih kategori dan masukkan batas anggaran di atas untuk mulai mengatur bulan ini.</p>
          </div>
        ) : (
          <>
            <div className="period-summary" aria-label={`Ringkasan anggaran ${monthLabel(month)}`}>
              <div className="metric-item">
                <span className="muted">Total batas ({monthLabel(month)})</span>
                <strong className="tabular">{rupiah(budgetTotals.limit)}</strong>
              </div>
              <div className="metric-item">
                <span className="muted">Total terpakai</span>
                <strong className="tabular text-red">{rupiah(budgetTotals.spent)}</strong>
              </div>
              <div className="metric-item">
                <span className="muted">Total sisa</span>
                <strong className={`tabular${budgetTotals.remaining < 0 ? ' text-red' : ' text-green'}`}>
                  {rupiah(budgetTotals.remaining)}
                </strong>
              </div>
            </div>

            <div className="desktop-table">
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Bulan</th>
                      <th scope="col">Kategori</th>
                      <th scope="col" className="num">Batas</th>
                      <th scope="col" className="num">Terpakai</th>
                      <th scope="col" className="num">Sisa</th>
                      <th scope="col" className="num">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthBudgets.map(b => {
                      const rest = b.amount - b.spent;
                      return (
                        <tr key={b.id}>
                          <td className="nowrap">{monthLabel(b.month)}</td>
                          <td>{b.category}</td>
                          <td className="num tabular nowrap">{rupiah(b.amount)}</td>
                          <td className="num tabular nowrap">{rupiah(b.spent)}</td>
                          <td className={`num tabular nowrap${rest < 0 ? ' text-red' : ''}`}>
                            <strong>{rupiah(rest)}</strong>
                          </td>
                          <td className="num nowrap">
                            <div className="table-actions">
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => openDialog({ mode: 'edit-budget', item: b })}
                              >
                                Ubah
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost text-red"
                                onClick={() => openDialog({ mode: 'delete-budget', item: b })}
                              >
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="mobile-card-list" aria-label={`Daftar anggaran ${monthLabel(month)}`}>
              {monthBudgets.map(b => {
                const rest = b.amount - b.spent;
                return (
                  <li key={b.id} className="mobile-card">
                    <div className="mobile-card-top">
                      <span className="mobile-card-title">{b.category}</span>
                      <span className="mobile-card-meta nowrap">{monthLabel(b.month)}</span>
                    </div>
                    <div className="mobile-card-grid">
                      <div className="mobile-card-stat">
                        <span>Batas</span>
                        <strong className="tabular">{rupiah(b.amount)}</strong>
                      </div>
                      <div className="mobile-card-stat">
                        <span>Terpakai</span>
                        <strong className="tabular">{rupiah(b.spent)}</strong>
                      </div>
                      <div className="mobile-card-stat">
                        <span>Sisa</span>
                        <strong className={`tabular${rest < 0 ? ' text-red' : ''}`}>{rupiah(rest)}</strong>
                      </div>
                    </div>
                    <div className="mobile-card-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openDialog({ mode: 'edit-budget', item: b })}
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost text-red btn-sm"
                        onClick={() => openDialog({ mode: 'delete-budget', item: b })}
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <PinSection hasPin={hasPin} onPinChanged={onPinChanged} onStatus={onStatus} />

      <LockedModal
        open={!!dialog}
        title={
          dialog?.mode === 'edit-budget'
            ? 'Ubah anggaran'
            : dialog?.mode === 'delete-budget'
              ? 'Hapus anggaran'
              : 'Hapus kategori'
        }
        description={
          dialog?.mode === 'edit-budget'
            ? 'Sesuaikan batas anggaran bulanan untuk kategori ini.'
            : dialog?.mode === 'delete-budget'
              ? 'Anggaran yang dihapus dapat dibuat kembali kapan saja.'
              : 'Kategori yang sedang dipakai transaksi atau anggaran tidak dapat dihapus.'
        }
        isDirty={dialog?.mode === 'edit-budget' ? formDirty : false}
        isBusy={dialog?.mode === 'edit-budget' ? formBusy : busyDelete}
        onClose={closeDialog}
      >
        {({ requestCancel }) =>
          dialog?.mode === 'edit-budget' ? (
            <EditBudgetForm
              key={`edit-budget-${dialog.item.id}`}
              budget={dialog.item}
              onDirtyChange={setFormDirty}
              onBusyChange={setFormBusy}
              onCancel={requestCancel}
              onDone={async message => {
                closeDialog();
                await onRefresh();
                onStatus(message);
              }}
            />
          ) : dialog?.mode === 'delete-budget' ? (
            <div className="stack">
              <p>
                Hapus anggaran <strong>{dialog.item.category}</strong> untuk{' '}
                <strong>{monthLabel(dialog.item.month)}</strong> ({rupiah(dialog.item.amount)})?
              </p>
              {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
              <div className="dialog-actions">
                <button type="button" className="btn btn-secondary" onClick={requestCancel} disabled={busyDelete}>
                  Batal
                </button>
                <button type="button" className="btn btn-danger" onClick={confirmDeleteBudget} disabled={busyDelete}>
                  {busyDelete ? <><Spinner size={15} /> Menghapus...</> : 'Hapus'}
                </button>
              </div>
            </div>
          ) : dialog?.mode === 'delete-category' ? (
            <div className="stack">
              <p>Hapus kategori <strong>{dialog.item.name}</strong>?</p>
              {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
              <div className="dialog-actions">
                <button type="button" className="btn btn-secondary" onClick={requestCancel} disabled={busyDelete}>
                  Batal
                </button>
                <button type="button" className="btn btn-danger" onClick={confirmDeleteCategory} disabled={busyDelete}>
                  {busyDelete ? <><Spinner size={15} /> Menghapus...</> : 'Hapus'}
                </button>
              </div>
            </div>
          ) : null
        }
      </LockedModal>
    </div>
  );
}
