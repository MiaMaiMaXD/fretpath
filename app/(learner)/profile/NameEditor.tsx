'use client';

import { useRef, useState, useTransition } from 'react';
import { DISPLAY_NAME_MAX, nameLength } from '@/lib/validation';
import { updateDisplayName } from './actions';
import { PencilIcon } from './icons';
import { useToast } from './Toast';

/**
 * The checks run while typing (design "Permutation: Edit Name Field", 2026-12-10):
 * empty or spaces only → "กรุณากรอกชื่อ"; over 50 characters → "ชื่อต้องมีความยาวไม่เกิน 50 ตัวอักษร";
 * the same name as now → no message, but nothing to save. "บันทึก" stays grey until the name can be saved.
 */
export function nameError(draft: string): string | null {
  const next = draft.trim();
  if (!next) return 'กรุณากรอกชื่อ';
  if (nameLength(next) > DISPLAY_NAME_MAX) return `ชื่อต้องมีความยาวไม่เกิน ${DISPLAY_NAME_MAX} ตัวอักษร`;
  return null;
}

export function NameEditor({ initialName }: { initialName: string }) {
  const [name, setName] = useState(initialName);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialName);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const editBtn = useRef<HTMLButtonElement>(null);
  const toast = useToast();

  // Server actions revalidate the layout, so the header menu and avatar initial follow on their own.
  const apply = setName;

  const error = nameError(draft) ?? serverError;
  const canSave = !error && draft.trim() !== name && !pending;

  function open() {
    setDraft(name);
    setServerError(null);
    setEditing(true);
  }
  function close() {
    setEditing(false);
    setServerError(null);
    // wait for the button to come back, then return focus to it
    requestAnimationFrame(() => editBtn.current?.focus());
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    const next = draft.trim();
    const old = name;
    toast(null); // an older "เลิกทำ" would undo the wrong value
    startTransition(async () => {
      const res = await updateDisplayName(next);
      if (!res.ok) {
        setServerError(res.message ?? 'บันทึกไม่สำเร็จ');
        return;
      }
      apply(next);
      close();
      toast({
        message: 'บันทึกชื่อแล้ว',
        undo: () =>
          startTransition(async () => {
            const back = await updateDisplayName(old);
            if (back.ok) apply(old);
            else toast({ message: back.message ?? 'เลิกทำไม่สำเร็จ', error: true });
          }),
      });
    });
  }

  if (!editing) {
    return (
      <div className="name-row">
        <span className="name" data-testid="profile-name">
          {name}
        </span>
        <button type="button" className="icon-btn" aria-label="แก้ชื่อที่แสดง" onClick={open} ref={editBtn}>
          <PencilIcon />
        </button>
      </div>
    );
  }

  return (
    <form className="name-edit" onSubmit={save} noValidate>
      <div className="name-field">
        <input
          className="input"
          aria-label="ชื่อที่แสดง"
          aria-describedby={error ? 'name-err' : undefined}
          aria-invalid={error ? true : undefined}
          autoComplete="nickname"
          autoFocus
          value={draft}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setServerError(null);
            setDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
        />
        {error ? (
          <p className="field-err" id="name-err" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {/* visible "บันทึก"; the hidden word makes the spoken name "บันทึกชื่อ" (it starts with what is shown) */}
      <button className="pill pill-primary" disabled={!canSave}>
        {pending ? 'กำลังบันทึก…' : 'บันทึก'}
        <span className="sr-only">ชื่อ</span>
      </button>
      <button type="button" className="pill pill-line" onClick={close} disabled={pending}>
        ยกเลิก
      </button>
    </form>
  );
}
