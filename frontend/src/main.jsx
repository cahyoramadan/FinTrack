import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/plus-jakarta-sans';
import { ModalLockProvider, useModalLock } from '@/components/ModalLockContext';
import { PAGES, Sidebar } from '@/components/Sidebar';
import { Spinner } from '@/components/Spinner';
import { LockScreen } from '@/pages/Lock';
import { Dashboard } from '@/pages/Dashboard';
import { Transactions } from '@/pages/Transactions';
import { Assets } from '@/pages/Assets';
import { ManageSettings } from '@/pages/ManageSettings';
import { ManageAssets } from '@/pages/ManageAssets';
import { api, onSessionExpired, session } from '@/lib/api';
import './style.css';

function AppShell() {
  const { isModalLocked } = useModalLock();
  const [auth, setAuth] = useState(null);
  const [data, setData] = useState(null);
  const [page, setPage] = useState('dashboard');
  const [status, setStatus] = useState('');
  const [loadError, setLoadError] = useState('');
  const [isNavigating, setIsNavigating] = useState(false);
  const navTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const payload = await api('data');
      setData(payload);
    } catch (err) {
      setLoadError(err.message);
    }
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const info = await api('session');
      setAuth(info);
      if (info.authenticated) {
        await loadData();
      }
    } catch (err) {
      setLoadError(err.message);
    }
  }, [loadData]);

  useEffect(() => {
    onSessionExpired(() => {
      setData(null);
      setAuth(prev => (prev ? { ...prev, authenticated: false } : { pin: true, authenticated: false, local: false }));
    });
    checkSession();
  }, [checkSession]);

  async function lock() {
    if (isModalLocked) return;
    await api('logout', { method: 'POST' }).catch(() => {});
    session.clear();
    setData(null);
    setStatus('');
    setAuth(prev => ({ ...prev, authenticated: false }));
  }

  function go(nextPage) {
    if (isModalLocked) return;
    if (nextPage === page && !isNavigating) return;
    if (navTimerRef.current) clearTimeout(navTimerRef.current);
    setPage(nextPage);
    setStatus('');
    setIsNavigating(true);
    navTimerRef.current = setTimeout(() => {
      setIsNavigating(false);
      navTimerRef.current = null;
    }, 600);
  }

  if (!auth) {
    return (
      <main className="lock-page">
        <div className="loading-inline" role="status" aria-live="polite">
          {!loadError && <Spinner size={16} />}
          <p className="muted">{loadError || 'Memuat FinTrack...'}</p>
        </div>
      </main>
    );
  }

  if (!auth.authenticated) {
    return (
      <LockScreen
        hasPin={auth.pin}
        onUnlock={async () => {
          setAuth(prev => ({ ...prev, authenticated: true }));
          await loadData();
        }}
      />
    );
  }

  return (
    <div className="shell">
      <Sidebar page={page} go={go} hasPin={auth.pin} lock={lock} isNavigating={isNavigating} />
      <main className="content">
        {status && (
          <p className="status-banner" role="status">
            {status}
          </p>
        )}
        {loadError && (
          <p className="form-error" role="alert">
            {loadError}
          </p>
        )}
        {!data ? (
          <div className="page-loader" role="status" aria-live="polite">
            <Spinner size={28} className="spinner-page" />
            <p className="muted">Memuat data keuangan...</p>
          </div>
        ) : isNavigating ? (
          <div className="page-loader" role="status" aria-live="polite">
            <Spinner size={28} className="spinner-page" />
            <p className="muted">Memuat {PAGES[page] ?? 'halaman'}...</p>
          </div>
        ) : (
          <div key={page} className="page-transition">
            {page === 'dashboard' && (
              <Dashboard
                data={data}
                hasPin={auth.pin}
                onPinCreated={() => {
                  setAuth(prev => ({ ...prev, pin: true, authenticated: true }));
                  setStatus('PIN berhasil dibuat. Akses sekarang dilindungi PIN.');
                }}
                onNavigate={go}
              />
            )}
            {page === 'transaksi' && (
              <Transactions
                data={data}
                onRefresh={loadData}
                onNavigate={go}
                onStatus={setStatus}
              />
            )}
            {page === 'aset' && (
              <Assets data={data} onNavigate={go} />
            )}
            {page === 'kelola-pengaturan' && (
              <ManageSettings
                data={data}
                hasPin={auth.pin}
                onRefresh={loadData}
                onPinChanged={(enabled, msg) => {
                  setAuth(prev => ({ ...prev, pin: enabled }));
                  setStatus(msg);
                }}
                onStatus={setStatus}
              />
            )}
            {page === 'kelola-aset' && (
              <ManageAssets
                data={data}
                onRefresh={loadData}
                onStatus={setStatus}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ModalLockProvider>
        <AppShell />
      </ModalLockProvider>
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')).render(<App />);
