import React, { useState } from 'react';
import { Lock } from '@/components/animate-ui/icons/lock';
import { Spinner } from '@/components/Spinner';
import { api, session } from '@/lib/api';

export function PinSetup({ onCreated }) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!/^\d{4,6}$/.test(pin)) {
      setError('PIN harus terdiri dari 4 sampai 6 angka.');
      return;
    }
    if (pin !== confirm) {
      setError('Konfirmasi PIN tidak sama.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api('pin', { method: 'POST', body: { pin } });
      session.set(result.token);
      onCreated();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <section className="panel pin-setup" aria-labelledby="pin-setup-title">
      <div className="pin-setup-head">
        <span className="pin-badge" aria-hidden="true">
          <Lock size={18} />
        </span>
        <div>
          <h2 id="pin-setup-title">Amankan dengan PIN</h2>
          <p className="muted">
            Buat PIN 4–6 angka supaya akses dari laptop maupun Wi-Fi selalu meminta PIN. Menutup tab akan keluar otomatis.
          </p>
        </div>
      </div>
      <form className="inline-form" onSubmit={submit}>
        <label>
          PIN baru
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            placeholder="4–6 angka"
            value={pin}
            onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
        </label>
        <label>
          Ulangi PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            placeholder="Ketik ulang PIN"
            value={confirm}
            onChange={e => setConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <><Spinner size={15} /> Menyimpan...</> : 'Buat PIN'}
        </button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
