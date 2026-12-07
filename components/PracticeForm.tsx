'use client';

import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { createPracticeLog } from '@/app/(learner)/practice/actions';
import { FormMessage } from '@/components/FormMessage';
import { Metronome } from '@/components/Metronome';
import { timerActions } from '@/components/practice/PracticeSession';
import { useStageFullscreen } from '@/components/practice/useStageFullscreen';
import { PracticeFields, type LessonOption } from '@/components/PracticeFields';
import { PracticeTimer } from '@/components/PracticeTimer';
import { ConfirmSave } from '@/components/practice/ConfirmSave';
import type { ActionState } from '@/lib/action-state';
import { useRequiredFields } from '@/components/practice/useRequiredFields';

/** Fields the learner types or picks (the date is pre-filled with today, so it is left out). */
const FILLABLE = ['topic', 'minutes', 'activity', 'feeling', 'note', 'lessonId'] as const;

export function PracticeForm({ today, lessons, week }: { today: string; lessons: LessonOption[]; week: React.ReactNode }) {
  const initial: ActionState = { ok: false };
  const [saves, setSaves] = useState(0);
  const [state, action, pending] = useActionState(createPracticeLog, initial);
  // Remount the fields when a save succeeds, in the same render that receives the new state
  // (no automatic form reset any more, and the fields must pick up the cleared defaults).
  const [seen, setSeen] = useState(state);
  // The save button stays grey (disabled) until the learner has entered something; the date is pre-filled so it does not count.
  const [empty, setEmpty] = useState(true);
  /** Required fields left empty when "บันทึกการซ้อม" was pressed (design "Permutation: Training Log Field", 2026-12-07). */
  const required = useRequiredFields();
  if (seen !== state) {
    setSeen(state);
    if (state.ok) setSaves((n) => n + 1);
    setEmpty(state.ok || !FILLABLE.some((k) => (state.values?.[k] ?? '').trim() !== ''));
    required.reset();
  }
  function onEdit(form: HTMLFormElement, target: EventTarget) {
    const data = new FormData(form);
    setEmpty(!FILLABLE.some((k) => String(data.get(k) ?? '').trim() !== ''));
    required.onEdit(form, target); // a field that now has a value drops its "please fill" message
  }
  const { ref: stageRef, full, enter, exit } = useStageFullscreen<HTMLDivElement>();
  const formRef = useRef<HTMLFormElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  /** The form data waiting in the confirm dialog (null: no dialog). */
  const [confirming, setConfirming] = useState<FormData | null>(null);
  // A saved session clears a paused timer so the next round starts at 00:00 (a running timer is left alone).
  useEffect(() => {
    if (state.ok) timerActions.resetIfPaused();
  }, [state]);
  const v = state.values ?? {};

  // Writes straight into the uncontrolled input; its defaultValue (and key) are unchanged, so it is not remounted.
  function fillMinutes(minutes: number) {
    const form = formRef.current;
    const input = form?.elements.namedItem('minutes');
    if (!(input instanceof HTMLInputElement)) return;
    input.value = String(minutes);
    setEmpty(false);
    input.classList.remove('flash');
    void input.offsetWidth; // restart the highlight animation
    input.classList.add('flash');
    // Bring the sheet into view and put the cursor where the learner types next.
    form?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const topic = form?.elements.namedItem('topic');
    if (topic instanceof HTMLInputElement) topic.focus({ preventScroll: true });
  }

  return (
    <>
      <div ref={stageRef} className={`stage${full ? ' is-full' : ''}`} role="group" aria-label="เครื่องมือระหว่างซ้อม">
        <PracticeTimer
          onFinish={async (minutes) => {
            if (full) await exit(); // the log sheet is behind the full-screen stage
            fillMinutes(minutes);
          }}
          week={week}
        />
        <Metronome />
        <button
          type="button"
          className="stage-full"
          aria-label={full ? 'ออกจากเต็มจอ' : 'ขยายเต็มจอ'}
          title={full ? 'ออกจากเต็มจอ (Esc)' : 'ขยายเต็มจอ'}
          onClick={full ? exit : enter}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
          </svg>
        </button>
      </div>

      <section className="sheet" aria-labelledby="form-title">
        <h2 id="form-title">จดบันทึกรอบนี้</h2>
        <p className="hint">กด “จบรอบและบันทึก” เวลาจะถูกกรอกให้ แก้ได้ถ้าไม่ตรง</p>
        <form
          ref={formRef}
          // our own red messages replace the browser's "please fill in this field" bubbles
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (!required.check(form)) return;
            // ask first: the confirm dialog sends the form data on "ตกลง"
            setConfirming(new FormData(form));
          }}
          onInput={(e) => onEdit(e.currentTarget, e.target)}
          onChange={(e) => onEdit(e.currentTarget, e.target)}
        >
          <PracticeFields
            // No automatic form reset any more: remount to clear the fields after a successful save.
            key={saves}
            today={today}
            lessons={lessons}
            errors={{ ...state.fieldErrors, ...required.missing }}
            noteResetKey={saves}
            values={{
              practicedOn: v.practicedOn ?? today,
              minutes: v.minutes ?? '',
              activity: v.activity ?? '',
              topic: v.topic ?? '',
              feeling: v.feeling ?? '',
              note: v.note ?? '',
              lessonId: v.lessonId ?? '',
            }}
          />
          <FormMessage state={state} />
          <button ref={saveRef} type="submit" className="btn btn-amber save-btn" disabled={pending || empty}>
            {pending ? 'กำลังบันทึก…' : 'บันทึกการซ้อม'}
          </button>
        </form>
        {confirming ? (
          <ConfirmSave
            onConfirm={() => startTransition(() => action(confirming))}
            onClose={() => {
              setConfirming(null);
              saveRef.current?.focus();
            }}
          />
        ) : null}
      </section>
    </>
  );
}
