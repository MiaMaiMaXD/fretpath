'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { QuizResultView } from '@/components/QuizResultView';
import { thaiError } from '@/lib/errors';
import { unansweredIds, type PracticalQuestion, type QuizQuestion, type QuizResult } from '@/lib/quiz';
import { PracticalCheck } from '@/components/lesson/PracticalCheck';
import { submitQuiz } from '@/app/(learner)/lessons/[slug]/quiz/actions';
import './lesson/lesson-viewer.css';
import { blockCopy } from '@/lib/quiz-copy';

/** Answers picked but not sent yet, kept on this device so กลับ or leaving the page does not lose them. */
const draftKey = (lessonId: string) => `fp-quiz-answers:${lessonId}`;

function readDraft(lessonId: string, questions: QuizQuestion[]): Record<string, string> {
  try {
    const saved = JSON.parse(window.localStorage.getItem(draftKey(lessonId)) ?? '{}') as Record<string, unknown>;
    // keep only answers that still match a question and one of its choices
    return Object.fromEntries(
      questions.flatMap((q) => {
        const c = saved[q.id];
        return typeof c === 'string' && q.choices.some((x) => x.id === c) ? [[q.id, c]] : [];
      }),
    );
  } catch {
    return {};
  }
}

function writeDraft(lessonId: string, answers: Record<string, string>) {
  try {
    if (Object.keys(answers).length === 0) window.localStorage.removeItem(draftKey(lessonId));
    else window.localStorage.setItem(draftKey(lessonId), JSON.stringify(answers));
  } catch {
    // storage full or blocked: answers just are not remembered
  }
}

/**
 * The quiz screen (2026-11 design): kicker + title with the score pill top right, the questions, then
 * กลับ / ส่งคำตอบ. The result replaces the questions in place.
 */
export function QuizForm({
  lessonId,
  slug,
  onRestart,
  questions,
  title = 'แบบทดสอบ',
  onBack,
  practical = null,
  practicalPassed = false,
  onPracticalPassed,
  grade,
}: {
  lessonId: string;
  /** the lesson's slug: "เรียนอีกครั้ง" on the pass result goes back to it */
  slug?: string;
  /** "เรียนอีกครั้ง" when the quiz sits inside the lesson viewer */
  onRestart?: () => void;
  questions: QuizQuestion[];
  /** the chord question graded with the microphone; until it passes, ส่งคำตอบ only says so */
  practical?: PracticalQuestion | null;
  practicalPassed?: boolean;
  onPracticalPassed?: () => void;
  title?: string;
  /** กลับ: back to the quiz intro */
  onBack?: () => void;
  /** admin preview (2026-12-28): marks the answers here instead of sending them; nothing is saved */
  grade?: (answers: { question_id: string; choice_id: string }[], practicalPassed: boolean) => QuizResult;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  // ส่งคำตอบ was pressed with something unfinished: that is marked in red until the learner does anything else
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedNetwork, setFailedNetwork] = useState(false);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);

  // Score chip (2026-12-14): while answering it counts the choice questions only (the practical part has its own
  // "คะแนน: 0/4" chip); the result counts every point — one per choice question plus one per chord, e.g. 9/9.
  const chordPoints = practical ? practical.chords.length : 0;
  const correct = result
    ? (result.points ?? result.results.filter((r) => r.is_correct).length + (result.practical_passed ? chordPoints : 0))
    : 0;
  const total = result ? (result.max_points ?? questions.length + chordPoints) : questions.length;
  const missing = tried ? unansweredIds(questions, answers) : [];
  const practicalMissing = tried && Boolean(practical) && !practicalPassed;

  // any click, tap or change on the page clears the red marks (2026-12-21); pressing ส่งคำตอบ again brings them back,
  // because its submit comes after its click
  useEffect(() => {
    if (!tried) return;
    const clear = () => setTried(false);
    document.addEventListener('click', clear);
    document.addEventListener('input', clear);
    return () => {
      document.removeEventListener('click', clear);
      document.removeEventListener('input', clear);
    };
  }, [tried]);

  // bring back answers picked before กลับ / leaving the page (after hydration: storage is client-only)
  useEffect(() => {
    if (grade) return; // the preview keeps no draft
    const saved = readDraft(lessonId, questions);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from localStorage
    if (Object.keys(saved).length > 0) setAnswers(saved);
  }, [lessonId, questions, grade]);

  function choose(questionId: string, choiceId: string) {
    setAnswers((a) => {
      const next = { ...a, [questionId]: choiceId };
      if (!grade) writeDraft(lessonId, next);
      return next;
    });
  }

  function send() {
    if (inFlight.current) return;
    setTried(true);
    // the button always works (2026-12-21): with something unfinished it marks what is left instead of sending
    if (unansweredIds(questions, answers).length > 0 || (practical && !practicalPassed)) return;
    inFlight.current = true;
    setError(null);
    setFailedNetwork(false);
    const payload = questions.map((q) => ({ question_id: q.id, choice_id: answers[q.id] }));
    if (grade) {
      setResult(grade(payload, practicalPassed));
      inFlight.current = false;
      return;
    }
    startTransition(async () => {
      try {
        const res = await submitQuiz(lessonId, payload, practicalPassed);
        if (res.ok) {
          setResult(res.result);
          writeDraft(lessonId, {}); // sent: start the next try fresh
        } else setError(thaiError(res.code));
      } catch {
        setError(thaiError('NETWORK'));
        setFailedNetwork(true);
      } finally {
        inFlight.current = false;
      }
    });
  }

  const header = (
    <div className="lv-quiz-head">
      <div>
        <p className="lv-kicker">แบบทดสอบ</p>
        <h1 className="lv-title">{title}</h1>
      </div>
      <span className={`lv-chip score ${result ? (result.passed ? 'good' : 'bad') : ''}`} data-testid="quiz-points">
        คะแนน: {correct}/{total}
      </span>
    </div>
  );

  if (result) {
    return (
      <>
        {header}
        <hr />
        <QuizResultView
          result={result}
          slug={slug}
          onRestart={onRestart}
          practical={practical}
          questions={questions}
          onRetry={() => {
            setAnswers({});
            setTried(false);
            setResult(null);
          }}
        />
      </>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className="lv-form"
    >
      {header}
      <hr />
      <ol className="lv-questions" onCopy={blockCopy} onCut={blockCopy} onDragStart={blockCopy}>
        {questions.map((q, i) => {
          const isMissing = missing.includes(q.id);
          return (
            <li key={q.id} className={`lv-q ${isMissing ? 'missing' : ''}`}>
              <p className="lv-q-prompt" id={`q-${q.id}-label`}>
                ข้อที่ {i + 1}: {q.prompt}
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {q.imageUrl ? <img src={q.imageUrl} alt="" className="lv-q-img" /> : null}
              <div role="radiogroup" aria-label={`ข้อ ${i + 1}`} aria-invalid={isMissing} className="lv-choices">
                {q.choices.map((c) => (
                  <label key={c.id} className={answers[q.id] === c.id ? 'on' : ''}>
                    <input
                      type="radio"
                      name={`q-${q.id}`}
                      value={c.id}
                      checked={answers[q.id] === c.id}
                      onChange={() => choose(q.id, c.id)}
                    />
                    <span>{c.text}</span>
                  </label>
                ))}
              </div>
              {isMissing ? <p className="lv-q-missing">ยังไม่ได้ตอบ</p> : null}
            </li>
          );
        })}
        {practical ? (
          <li className={`lv-q-practical ${practicalMissing ? 'missing' : ''}`}>
            <PracticalCheck
              prompt={practical.prompt}
              chords={practical.chords}
              passed={practicalPassed}
              onPassed={() => {
                setError(null);
                onPracticalPassed?.();
              }}
            />
            {practicalMissing ? <p role="alert" className="lv-q-missing">ยังไม่ผ่านข้อปฏิบัติ กด “เริ่ม” แล้วดีดให้ผ่านทุกคอร์ด</p> : null}
          </li>
        ) : null}
      </ol>
      {missing.length > 0 ? (
        <p role="alert" className="lv-alert">
          ยังไม่ได้ตอบ {missing.length} ข้อ (ข้อที่ {missing.map((id) => questions.findIndex((q) => q.id === id) + 1).join(', ')})
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="lv-alert">
          {error}
        </p>
      ) : null}
      <div className="lv-actions center">
        {onBack ? (
          <button type="button" className="lv-pill slate" onClick={onBack} disabled={pending}>
            กลับ
          </button>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="lv-pill amber"
        >
          {pending ? 'กำลังส่ง…' : failedNetwork ? 'ส่งอีกครั้ง' : 'ส่งคำตอบ'}
        </button>
      </div>
    </form>
  );
}
