'use client';

import { useState } from 'react';
import type { FieldErrors } from '@/lib/validation';

/** Required practice-log fields and the red message shown under each when it is left empty (design 2026-12-07). */
export const REQUIRED_PRACTICE_FIELDS = [
  ['minutes', 'กรุณากรอกเวลาซ้อม'],
  ['practicedOn', 'กรุณาเลือกวันที่ซ้อม'],
  ['activity', 'กรุณาเลือกหมวดหมู่'],
] as const;

function fieldName(target: EventTarget): string | undefined {
  return target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement ? target.name : undefined;
}

/**
 * "Please fill" messages for a practice-log form (the /practice sheet and the history edit form).
 * Put `noValidate` on the form so these replace the browser's bubbles; call `check(form)` on submit
 * (false = something is missing, the first missing field is focused) and `onEdit` from onInput/onChange
 * so a field drops its message once it has a value. `reset()` clears them (e.g. after a server reply).
 */
export function useRequiredFields() {
  const [missing, setMissing] = useState<FieldErrors>({});

  function check(form: HTMLFormElement): boolean {
    const data = new FormData(form);
    const errors: FieldErrors = {};
    for (const [name, message] of REQUIRED_PRACTICE_FIELDS) if (String(data.get(name) ?? '').trim() === '') errors[name] = message;
    setMissing(errors);
    const first = REQUIRED_PRACTICE_FIELDS.find(([name]) => errors[name]);
    if (!first) return true;
    form.querySelector<HTMLInputElement>(`[name="${first[0]}"]`)?.focus();
    return false;
  }

  function onEdit(form: HTMLFormElement, target: EventTarget) {
    const name = fieldName(target);
    if (!name || !missing[name]) return;
    if (String(new FormData(form).get(name) ?? '').trim() === '') return;
    setMissing((m) => {
      const next = { ...m };
      delete next[name];
      return next;
    });
  }

  return { missing, check, onEdit, reset: () => setMissing({}) };
}
