'use client';

import { useState, useTransition } from 'react';
import { goalDigits, goalInputError } from '@/lib/profile-ui';
import { updateWeeklyGoal } from './actions';
import { useToast } from './Toast';

/** A goal of 0 means "no goal": the box shows its placeholder instead of a 0 (design 2026-12-10). */
const shown = (goal: number) => (goal > 0 ? String(goal) : '');

export function GoalForm({ initialGoal }: { initialGoal: number }) {
  const [saved, setSaved] = useState(initialGoal);
  const [value, setValue] = useState(shown(initialGoal));
  // the "please enter" message only after the learner has typed in the box (an untouched empty box is just a placeholder)
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const inputError = goalInputError(value);
  const error = (value === '' && !touched ? '' : inputError) || serverError;
  const canSave = !inputError && !serverError && Number(value) !== saved && !pending;

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    const next = Number(value);
    const old = saved;
    toast(null); // an older "เลิกทำ" would undo the wrong value
    startTransition(async () => {
      const res = await updateWeeklyGoal(String(next));
      if (!res.ok) {
        setServerError(res.message ?? 'บันทึกไม่สำเร็จ');
        return;
      }
      setSaved(next);
      setValue(shown(next));
      setTouched(false);
      toast({
        message: 'บันทึกเป้าหมายแล้ว',
        undo: () =>
          startTransition(async () => {
            const back = await updateWeeklyGoal(String(old));
            if (back.ok) {
              setSaved(old);
              setValue(shown(old));
              setTouched(false);
            } else toast({ message: back.message ?? 'เลิกทำไม่สำเร็จ', error: true });
          }),
      });
    });
  }

  return (
    <section id="goal" className="goal" aria-labelledby="goal-h">
      <h2 id="goal-h">เป้าหมายการฝึกต่อสัปดาห์ (นาที)</h2>
      <p className="sec-hint">ใช้คำนวณแถบ &quot;สัปดาห์นี้&quot; ในหน้าภาพรวม</p>
      <form className="goal-field" onSubmit={save} noValidate>
        <input
          className="input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          placeholder="กรอกเป้าหมายต่อสัปดาห์ (นาที)"
          aria-labelledby="goal-h"
          aria-describedby={error ? 'goal-err' : undefined}
          aria-invalid={error ? true : undefined}
          data-testid="goal-input"
          value={value}
          onBeforeInput={(e) => {
            // block a typed non-digit key; longer text (paste, autofill) is cleaned in onChange instead
            const data = (e.nativeEvent as InputEvent).data;
            if (data && data.length === 1 && /\D/.test(data)) e.preventDefault();
          }}
          onChange={(e) => {
            setServerError(null);
            setTouched(true);
            setValue(goalDigits(e.target.value));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setServerError(null);
              setTouched(false);
              setValue(shown(saved));
            }
          }}
        />
        {/* visible text stays "บันทึก"; the hidden word makes the spoken name "บันทึกเป้าหมาย" and still starts with what is shown */}
        <button className="pill pill-primary" disabled={!canSave}>
          {pending ? 'กำลังบันทึก…' : 'บันทึก'}
          <span className="sr-only">เป้าหมาย</span>
        </button>
      </form>
      {error ? (
        <p className="field-err" id="goal-err" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
