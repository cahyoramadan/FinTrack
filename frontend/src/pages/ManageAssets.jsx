import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LockedModal } from '@/components/LockedModal';
import { RupiahInput } from '@/components/RupiahInput';
import { Spinner } from '@/components/Spinner';
import { api } from '@/lib/api';
import { rupiah } from '@/lib/rupiah';

function AssetForm({ row, onDone, onCancel, onDirtyChange, onBusyChange }) {
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = {
      name: row?.name ?? '',
      opening: row?.opening_balance ?? 0,
      description: row?.description ?? '',
    };
  }
  const initial = initialRef.current;

  const [name, setName] = useState(initial.name);
  const [opening, setOpening] = useState(initial.opening);
  const [description, setDescription] = useState(initial.description);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isDirty = (
    name !== initial.name ||
    String(opening) !== String(initial.opening) ||
    description !== initial.description
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setError('Nama aset wajib diisi.');
      return;
    }
    const parsedOpening = opening === '' || opening === '-' ? 0 : Number(opening);
    setBusy(true);
    setError('');
    try {
      await api('assets', {
        method: 'POST',
        body: {
          id: row?.id ?? null,
          name: name.trim(),
          type: row?.type_id ?? null,
          group: row?.group_id ?? null,
          opening_balance: parsedOpening,
          description: description.trim(),
        },
      });
      await onDone(row ? 'Aset diperbarui.' : 'Aset ditambahkan.');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        Nama aset
        <input
          type="text"
          maxLength={80}
          placeholder="Contoh: Bank Mandiri, GoPay, Emas"
          value={name}
          onChange={e => setName(e.target.value)}
          required
        />
      </label>

      <label>
        Nominal
        <RupiahInput value={opening} onValueChange={setOpening} allowNegative placeholder="0" />
      </label>

      <label>
        Deskripsi (opsional)
        <input
          type="text"
          maxLength={200}
          placeholder="Contoh: Rekening gaji, dompet harian"
          value={description}
          onChange={e => setDescription(e.target.value)}
        />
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

function GroupForm({ group, data, groupNames, onDone, onCancel, onDirtyChange, onBusyChange }) {
  const initialRef = useRef(null);
  if (!initialRef.current) {
    const initialIds = group ? data.assets.filter(a => a.group_id === group.id).map(a => a.id) : [];
    initialRef.current = {
      idsKey: [...initialIds].sort((a, b) => a - b).join(','),
      ids: initialIds,
      name: group?.name ?? '',
    };
  }
  const initial = initialRef.current;

  const [selectedIds, setSelectedIds] = useState(initial.ids);
  const [name, setName] = useState(initial.name);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const currentIdsKey = [...selectedIds].sort((a, b) => a - b).join(',');
  const isDirty = name !== initial.name || currentIdsKey !== initial.idsKey;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  function toggleAsset(id) {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (selectedIds.length === 0) {
      setError('Pilih minimal satu aset untuk dimasukkan ke grup.');
      return;
    }
    if (!name.trim()) {
      setError('Nama grup wajib diisi.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api('asset-groups', {
        method: 'POST',
        body: {
          id: group?.id ?? null,
          name: name.trim(),
          asset_ids: selectedIds,
        },
      });
      await onDone(group ? 'Grup aset diperbarui.' : 'Grup aset ditambahkan.');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <fieldset className="asset-picker">
        <legend>Pilih aset ({selectedIds.length} dipilih)</legend>
        {data.assets.length === 0 ? (
          <p className="muted">Belum ada aset. Tambahkan aset terlebih dahulu.</p>
        ) : (
          <div className="asset-check-list">
            {data.assets.map(a => {
              const checked = selectedIds.includes(a.id);
              const otherGroup = a.group_id && a.group_id !== group?.id ? groupNames.get(a.group_id) : null;
              return (
                <label key={a.id} className={`asset-check-row${checked ? ' is-selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAsset(a.id)}
                  />
                  <span className="asset-check-info">
                    <span className="asset-name">{a.name}</span>
                    {(a.description || otherGroup) && (
                      <span className="muted asset-type">
                        {a.description}
                        {a.description && otherGroup ? ' · ' : ''}
                        {otherGroup ? `Saat ini di ${otherGroup}` : ''}
                      </span>
                    )}
                  </span>
                  <strong className={`tabular nowrap${a.balance < 0 ? ' text-red' : ''}`}>
                    {rupiah(a.balance)}
                  </strong>
                </label>
              );
            })}
          </div>
        )}
      </fieldset>

      <label>
        Nama grup
        <input
          type="text"
          maxLength={80}
          placeholder="Contoh: Dana Darurat, Operasional"
          value={name}
          onChange={e => setName(e.target.value)}
          required
        />
      </label>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
          Batal
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy || data.assets.length === 0}>
          {busy ? <><Spinner size={15} /> Menyimpan...</> : 'Simpan grup'}
        </button>
      </div>
    </form>
  );
}

export function ManageAssets({ data, onRefresh, onStatus }) {
  const [dialog, setDialog] = useState(null);
  const [formDirty, setFormDirty] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [busyDelete, setBusyDelete] = useState(false);

  const groupNames = useMemo(
    () => new Map(data.asset_groups.map(g => [g.id, g.name])),
    [data.asset_groups]
  );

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

  async function confirmDeleteAsset() {
    if (busyDelete) return;
    setBusyDelete(true);
    setDeleteError('');
    try {
      await api(`assets/${dialog.row.id}`, { method: 'DELETE' });
      closeDialog();
      await onRefresh();
      onStatus('Aset dihapus.');
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setBusyDelete(false);
    }
  }

  async function confirmDeleteGroup() {
    if (busyDelete) return;
    setBusyDelete(true);
    setDeleteError('');
    try {
      await api(`asset-groups/${dialog.group.id}`, { method: 'DELETE' });
      closeDialog();
      await onRefresh();
      onStatus('Grup aset dihapus. Aset di dalamnya tetap tersimpan.');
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
          <h1>Kelola Aset</h1>
          <p className="muted">Tambah aset beserta nominalnya, lalu kelompokkan aset ke dalam grup.</p>
        </div>
      </div>

      <div className="grid-asset">
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Aset</h2>
              <p className="muted">Rekening bank, e-wallet, tunai, investasi, atau aset lainnya.</p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openDialog({ mode: 'add-asset' })}
            >
              Tambah aset
            </button>
          </div>

          {data.assets.length === 0 ? (
            <div className="empty-box">
              <p>Belum ada aset. Klik Tambah aset untuk mulai mencatat saldo.</p>
            </div>
          ) : (
            <ul className="asset-manage-list">
              {data.assets.map(a => (
                <li key={a.id} className="asset-manage-row">
                  <div className="asset-manage-info">
                    <p className="asset-name">{a.name}</p>
                    {a.description && <p className="muted asset-type">{a.description}</p>}
                    <p className="muted asset-type tabular">
                      {a.group_id ? groupNames.get(a.group_id) : 'Tanpa grup'} · Nominal awal {rupiah(a.opening_balance)}
                    </p>
                  </div>
                  <div className="asset-manage-right">
                    <strong className={`tabular nowrap${a.balance < 0 ? ' text-red' : ''}`}>
                      {rupiah(a.balance)}
                    </strong>
                    <div className="asset-manage-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        aria-label={`Ubah ${a.name}`}
                        onClick={() => openDialog({ mode: 'edit-asset', row: a })}
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost text-red"
                        aria-label={`Hapus ${a.name}`}
                        onClick={() => openDialog({ mode: 'delete-asset', row: a })}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Grup aset</h2>
              <p className="muted">Pilih aset yang ingin digabung, lalu beri nama grupnya.</p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={data.assets.length === 0}
              onClick={() => openDialog({ mode: 'add-group' })}
            >
              Buat grup
            </button>
          </div>
          {data.assets.length === 0 ? (
            <p className="muted">Tambahkan aset dulu untuk membuat grup aset.</p>
          ) : data.asset_groups.length === 0 ? (
            <p className="muted">Belum ada grup aset. Klik Buat grup untuk mengelompokkan asetmu.</p>
          ) : (
            <ul className="group-list">
              {data.asset_groups.map(g => {
                const members = data.assets.filter(a => a.group_id === g.id);
                const total = members.reduce((s, a) => s + a.balance, 0);
                return (
                  <li key={g.id}>
                    <div className="asset-manage-info">
                      <p className="asset-name">{g.name}</p>
                      <p className="muted asset-type tabular">
                        {members.length > 0
                          ? `${members.map(m => m.name).join(', ')} · ${rupiah(total)}`
                          : 'Belum ada aset di grup ini'}
                      </p>
                    </div>
                    <div className="asset-manage-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        aria-label={`Ubah grup ${g.name}`}
                        onClick={() => openDialog({ mode: 'edit-group', group: g })}
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost text-red"
                        aria-label={`Hapus grup ${g.name}`}
                        onClick={() => openDialog({ mode: 'delete-group', group: g })}
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <LockedModal
        open={!!dialog}
        title={
          dialog?.mode === 'delete-asset'
            ? 'Hapus aset'
            : dialog?.mode === 'delete-group'
              ? 'Hapus grup aset'
              : dialog?.mode === 'edit-asset'
                ? 'Ubah aset'
                : dialog?.mode === 'add-asset'
                  ? 'Tambah aset'
                  : dialog?.mode === 'edit-group'
                    ? 'Ubah grup aset'
                    : 'Buat grup aset'
        }
        description={
          dialog?.mode === 'delete-asset'
            ? 'Aset yang sudah dipakai transaksi tidak dapat dihapus.'
            : dialog?.mode === 'delete-group'
              ? 'Menghapus grup tidak menghapus aset yang ada di dalamnya.'
              : dialog?.mode === 'add-group' || dialog?.mode === 'edit-group'
                ? 'Pilih aset yang masuk ke grup ini, lalu tentukan nama grupnya.'
                : 'Isi nama aset, nominal awal, dan deskripsi bila perlu.'
        }
        isDirty={dialog?.mode === 'delete-asset' || dialog?.mode === 'delete-group' ? false : formDirty}
        isBusy={dialog?.mode === 'delete-asset' || dialog?.mode === 'delete-group' ? busyDelete : formBusy}
        onClose={closeDialog}
      >
        {({ requestCancel }) =>
          dialog?.mode === 'delete-asset' ? (
            <div className="stack">
              <p>Hapus aset <strong>{dialog.row.name}</strong>?</p>
              {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
              <div className="dialog-actions">
                <button type="button" className="btn btn-secondary" onClick={requestCancel} disabled={busyDelete}>
                  Batal
                </button>
                <button type="button" className="btn btn-danger" onClick={confirmDeleteAsset} disabled={busyDelete}>
                  {busyDelete ? <><Spinner size={15} /> Menghapus...</> : 'Hapus'}
                </button>
              </div>
            </div>
          ) : dialog?.mode === 'delete-group' ? (
            <div className="stack">
              <p>Hapus grup aset <strong>{dialog.group.name}</strong>?</p>
              {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
              <div className="dialog-actions">
                <button type="button" className="btn btn-secondary" onClick={requestCancel} disabled={busyDelete}>
                  Batal
                </button>
                <button type="button" className="btn btn-danger" onClick={confirmDeleteGroup} disabled={busyDelete}>
                  {busyDelete ? <><Spinner size={15} /> Menghapus...</> : 'Hapus'}
                </button>
              </div>
            </div>
          ) : dialog?.mode === 'add-asset' || dialog?.mode === 'edit-asset' ? (
            <AssetForm
              key={dialog.mode === 'edit-asset' ? `edit-asset-${dialog.row.id}` : 'add-asset'}
              row={dialog.row}
              onDirtyChange={setFormDirty}
              onBusyChange={setFormBusy}
              onCancel={requestCancel}
              onDone={async message => {
                closeDialog();
                await onRefresh();
                onStatus(message);
              }}
            />
          ) : dialog?.mode === 'add-group' || dialog?.mode === 'edit-group' ? (
            <GroupForm
              key={dialog.mode === 'edit-group' ? `edit-group-${dialog.group.id}` : 'add-group'}
              group={dialog.group}
              data={data}
              groupNames={groupNames}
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
