import React, { useState } from 'react';
import { Spinner } from '@/components/Spinner';
import { api, session } from '@/lib/api';
import fintrackLogo from '@/assets/FinTrack.png';

export function LockScreen({ hasPin, onUnlock }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!/^\d{4,6}$/.test(pin)) {
      setError('Masukkan PIN 4 sampai 6 angka.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api('login', { method: 'POST', body: { pin } });
      session.set(result.token);
      onUnlock();
    } catch (err) {
      setError(err.message);
      setPin('');
      setBusy(false);
    }
  }

  return (
    <main className="lock-page">
      <section className="panel lock-card" aria-labelledby="lock-title">
        <div className="lock-mark">
          <img
            src={fintrackLogo}
            alt="FinTrack"
            width={136}
            height={40}
            className="brand-logo"
          />
        </div>
        {!hasPin ? (
          <>
            <h1 id="lock-title">Buat PIN dulu dari laptop</h1>
            <p className="muted">
              Akses dari perangkat lain di jaringan Wi-Fi baru terbuka setelah PIN dibuat lewat komputer yang menjalankan FinTrack.
            </p>
          </>
        ) : (
          <>
            <h1 id="lock-title">Masukkan PIN</h1>
            <p className="muted">Sesi berakhir saat tab ditutup atau setelah 12 jam tidak aktif.</p>
            <form className="stack" onSubmit={submit}>
              <label>
                PIN (4–6 angka)
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  maxLength={6}
                  placeholder="••••"
                  value={pin}
                  onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? <><Spinner size={15} /> Memeriksa...</> : 'Masuk'}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
