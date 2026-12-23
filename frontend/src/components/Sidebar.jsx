import React, { useEffect, useState } from 'react';
import { AnimateIcon } from '@animate-ui/react/icons';
import * as Dialog from '@animate-ui/react/primitives/radix-ui/dialog';
import { useModalLock } from '@/components/ModalLockContext';
import { LayoutDashboard } from '@/components/animate-ui/icons/layout-dashboard';
import { ArrowUpDown } from '@/components/animate-ui/icons/arrow-up-down';
import { Wallet } from '@/components/animate-ui/icons/wallet';
import { Settings } from '@/components/animate-ui/icons/settings';
import { Layers } from '@/components/animate-ui/icons/layers';
import { Menu } from '@/components/animate-ui/icons/menu';
import { Lock } from '@/components/animate-ui/icons/lock';
import { X } from '@/components/animate-ui/icons/x';
import fintrackLogo from '@/assets/FinTrack.png';

export const NAV = [
  { label: 'Keuangan', items: [
    { key: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { key: 'transaksi', label: 'Transaksi', Icon: ArrowUpDown },
    { key: 'aset', label: 'Aset', Icon: Wallet },
  ] },
  { label: 'Kelola', items: [
    { key: 'kelola-pengaturan', label: 'Kelola Pengaturan', Icon: Settings },
    { key: 'kelola-aset', label: 'Kelola Aset', Icon: Layers },
  ] },
];

export const PAGES = Object.fromEntries(NAV.flatMap(g => g.items.map(i => [i.key, i.label])));

function CollapseIcon({ compact }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {compact ? <path d="m9 18 6-6-6-6" /> : <path d="m15 18-6-6 6-6" />}
    </svg>
  );
}

function NavList({ page, go, hasPin, lock, compact = false, locked = false, idPrefix = 'nav' }) {
  return <>
    {NAV.map(group => <div className="nav-group" key={group.label}>
      <p className="nav-label" id={`${idPrefix}-${group.label}`}>{group.label}</p>
      <ul aria-labelledby={`${idPrefix}-${group.label}`}>
        {group.items.map(({ key, label, Icon }) => <li key={key}>
          <AnimateIcon animateOnHover={!locked} asChild>
            <button
              type="button"
              className="nav-item"
              aria-current={page === key ? 'page' : undefined}
              aria-disabled={locked || undefined}
              aria-label={compact ? label : undefined}
              title={compact ? label : undefined}
              onClick={() => { if (!locked) go(key); }}
            >
              <Icon size={20} aria-hidden="true" />
              <span className="nav-item-text">{label}</span>
            </button>
          </AnimateIcon>
        </li>)}
      </ul>
    </div>)}
    {hasPin && <AnimateIcon animateOnHover={!locked} asChild>
      <button
        type="button"
        className="nav-item nav-lock"
        aria-disabled={locked || undefined}
        aria-label={compact ? 'Kunci' : undefined}
        title={compact ? 'Kunci' : undefined}
        onClick={() => { if (!locked) lock(); }}
      >
        <Lock size={20} aria-hidden="true" />
        <span className="nav-item-text">Kunci</span>
      </button>
    </AnimateIcon>}
  </>;
}

export function Sidebar(props) {
  const { isModalLocked } = useModalLock();
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = e => setCompact(!e.matches);
    sync(mq);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const go = key => {
    if (isModalLocked) return;
    props.go(key);
    setOpen(false);
  };

  const lock = () => {
    if (isModalLocked) return;
    props.lock();
    setOpen(false);
  };

  return <>
    <aside className={`sidebar${compact ? ' is-compact' : ''}${isModalLocked ? ' is-locked' : ''}`}>
      <div className="sidebar-head">
        <div className="brand">
          <img
            src={fintrackLogo}
            alt="FinTrack"
            width={compact ? 48 : 136}
            height={compact ? 28 : 40}
            className={compact ? 'brand-logo brand-logo-compact' : 'brand-logo'}
          />
        </div>
        <button
          type="button"
          className="sidebar-toggle"
          aria-expanded={!compact}
          aria-label={compact ? 'Perluas navigasi' : 'Perkecil navigasi'}
          title={compact ? 'Perluas navigasi' : 'Perkecil navigasi'}
          onClick={() => setCompact(prev => !prev)}
        >
          <CollapseIcon compact={compact} />
        </button>
      </div>
      <nav aria-label="Navigasi utama" className="nav">
        <NavList {...props} go={go} lock={lock} compact={compact} locked={isModalLocked} idPrefix="sidebar-nav" />
      </nav>
    </aside>

    <header className="topbar">
      <div className="brand">
        <img
          src={fintrackLogo}
          alt="FinTrack"
          width={120}
          height={36}
          className="brand-logo brand-logo-topbar"
        />
      </div>
      <Dialog.Root
        open={open}
        onOpenChange={next => {
          if (isModalLocked && next) return;
          setOpen(next);
        }}
      >
        <AnimateIcon animateOnHover={!isModalLocked} asChild>
          <Dialog.Trigger
            className="menu-trigger"
            aria-label="Buka menu navigasi"
            aria-disabled={isModalLocked || undefined}
          >
            <Menu size={20} aria-hidden="true" />
            <span>Menu</span>
          </Dialog.Trigger>
        </AnimateIcon>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="sheet" aria-describedby={undefined}>
            <div className="sheet-head">
              <Dialog.Title className="brand">
                <img
                  src={fintrackLogo}
                  alt="FinTrack"
                  width={128}
                  height={38}
                  className="brand-logo"
                />
              </Dialog.Title>
              <Dialog.Close className="icon-button" aria-label="Tutup menu">
                <X size={22} aria-hidden="true" />
              </Dialog.Close>
            </div>
            <nav aria-label="Navigasi utama" className="nav">
              <NavList {...props} go={go} lock={lock} locked={isModalLocked} idPrefix="sheet-nav" />
            </nav>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  </>;
}
