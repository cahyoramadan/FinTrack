import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import * as Dialog from '@animate-ui/react/primitives/radix-ui/dialog';
import { useModalLock } from '@/components/ModalLockContext';

const OVERLAY_ENTER = { duration: 0.18, ease: [0.16, 1, 0.3, 1] };
const OVERLAY_EXIT = { duration: 0.15, ease: 'easeIn' };
const CONTENT_ENTER = { duration: 0.2, ease: [0.16, 1, 0.3, 1] };
const CONTENT_EXIT = { duration: 0.16, ease: 'easeIn' };

export function LockedModal({
  open,
  title,
  description,
  isDirty = false,
  isBusy = false,
  onClose,
  children,
}) {
  const modalId = useId();
  const { lockModal, unlockModal } = useModalLock();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const triggerRef = useRef(null);
  const continueBtnRef = useRef(null);
  const wasOpenRef = useRef(false);

  // Capture the trigger element right when the modal opens so focus returns cleanly on close.
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) {
        triggerRef.current = active;
      }
      setConfirmDiscard(false);
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (open) {
      lockModal(modalId);
      return () => unlockModal(modalId);
    }
    unlockModal(modalId);
  }, [open, modalId, lockModal, unlockModal]);

  useEffect(() => {
    if (confirmDiscard) {
      continueBtnRef.current?.focus();
    }
  }, [confirmDiscard]);

  const requestCancel = useCallback(() => {
    if (isBusy) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isBusy, isDirty, onClose]);

  function handleDiscardConfirm() {
    setConfirmDiscard(false);
    onClose();
  }

  function handleContinueEditing() {
    setConfirmDiscard(false);
  }

  function preventClose(event) {
    event.preventDefault();
  }

  function handleCloseAutoFocus(event) {
    const trigger = triggerRef.current;
    if (trigger && trigger.isConnected) {
      event.preventDefault();
      trigger.focus();
      triggerRef.current = null;
    }
  }

  return (
    <Dialog.Root
      open={open}
      modal
      onOpenChange={() => {
        // Locked modals only close through explicit Batal or Simpan actions.
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay
          className="overlay"
          transition={OVERLAY_ENTER}
          exitTransition={OVERLAY_EXIT}
        />
        <Dialog.Content
          className="modal"
          aria-describedby={description ? undefined : undefined}
          transition={CONTENT_ENTER}
          exitTransition={CONTENT_EXIT}
          onPointerDownOutside={preventClose}
          onInteractOutside={preventClose}
          onEscapeKeyDown={preventClose}
          onCloseAutoFocus={handleCloseAutoFocus}
        >
          <Dialog.Title>{title}</Dialog.Title>
          {description && (
            <Dialog.Description className="muted">
              {description}
            </Dialog.Description>
          )}

          {confirmDiscard && (
            <div className="discard-confirm" role="alertdialog" aria-modal="false" aria-labelledby={`${modalId}-discard-msg`}>
              <p id={`${modalId}-discard-msg`} className="discard-confirm-text">
                Batalkan perubahan? Data yang belum disimpan akan hilang.
              </p>
              <div className="dialog-actions">
                <button
                  ref={continueBtnRef}
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleContinueEditing}
                >
                  Lanjutkan Mengisi
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleDiscardConfirm}
                >
                  Buang Perubahan
                </button>
              </div>
            </div>
          )}

          <div className={confirmDiscard ? 'modal-body-hidden' : undefined} aria-hidden={confirmDiscard || undefined}>
            {typeof children === 'function' ? children({ requestCancel }) : children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
