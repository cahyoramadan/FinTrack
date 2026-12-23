import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ModalLockContext = createContext({
  isModalLocked: false,
  lockModal: () => {},
  unlockModal: () => {},
});

export function ModalLockProvider({ children }) {
  const [lockedIds, setLockedIds] = useState(() => new Set());

  const lockModal = useCallback(id => {
    setLockedIds(prev => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const unlockModal = useCallback(id => {
    setLockedIds(prev => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      isModalLocked: lockedIds.size > 0,
      lockModal,
      unlockModal,
    }),
    [lockedIds, lockModal, unlockModal]
  );

  return (
    <ModalLockContext.Provider value={value}>
      {children}
    </ModalLockContext.Provider>
  );
}

export function useModalLock() {
  return useContext(ModalLockContext);
}
