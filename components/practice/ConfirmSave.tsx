'use client';

import { useEffect, useRef } from 'react';

/**
 * Shown when "บันทึกการซ้อม" is pressed on /practice (design "Login Card", 2026-12-06): a short question with
 * "ตกลง" (saves) and "ยกเลิก" (closes, nothing is sent). A native modal <dialog> gives the focus trap, Escape
 * and the inert page behind it.
 */
export function ConfirmSave({ onConfirm, onClose }: { onConfirm: () => void; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) {
      d.showModal();
      okRef.current?.focus();
    }
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby="save-confirm-title" aria-describedby="save-confirm-desc" onClose={onClose} className="save-confirm">
      <svg className="save-confirm-icon" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="21" />
        <path d="M15 24.5l6 6 12-13" />
      </svg>
      <h2 id="save-confirm-title">ต้องการบันทึกการซ้อมนี้หรือไม่?</h2>
      <p id="save-confirm-desc">ข้อมูลการซ้อมนี้จะบันทึกลงในประวัติการซ้อมของคุณ</p>
      <div className="save-confirm-actions">
        <button
          ref={okRef}
          type="button"
          className="btn ok"
          onClick={() => {
            onConfirm();
            dialogRef.current?.close();
          }}
        >
          ตกลง
        </button>
        <button type="button" className="btn cancel" onClick={() => dialogRef.current?.close()}>
          ยกเลิก
        </button>
      </div>
    </dialog>
  );
}
