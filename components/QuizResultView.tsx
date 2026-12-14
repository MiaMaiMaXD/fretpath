import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { PracticalQuestion, QuizQuestion, QuizResult } from '@/lib/quiz';
import { RetryCountdown } from './RetryCountdown';

export function QuizResultView({
  result,
  slug,
  onRestart,
  practical = null,
  questions,
  onRetry,
}: {
  result: QuizResult;
  /** the lesson's slug, for "เรียนอีกครั้ง" */
  slug?: string;
  /** inside the lesson viewer: go to its first page in place (a link to the same URL would not move) */
  onRestart?: () => void;
  /** the microphone question, shown under the choice results (design 2026-12-14) */
  practical?: PracticalQuestion | null;
  questions: QuizQuestion[];
  onRetry: () => void;
}) {
  const scoreRef = useRef<HTMLParagraphElement>(null);
  // the attempt that used up the quota locks the quiz for 24 hours from now
  const [reopensAt] = useState(() => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString());
  // Move focus to the score so screen-reader and keyboard users land on the result.
  useEffect(() => scoreRef.current?.focus(), []);
  const byQuestion = new Map(result.results.map((r) => [r.question_id, r]));
  // the answers can only be sent once the practical part has passed, so a result with one has it passed
  const practicalPassed = result.practical_passed ?? Boolean(practical);
  return (
    <div className="lv-result">
      <div className={`lv-score ${result.passed ? 'pass' : 'fail'}`}>
        <p ref={scoreRef} tabIndex={-1} data-testid="quiz-score" className="lv-score-n">
          {result.score_pct}%
        </p>
        <div>
          <p className="lv-score-verdict">{result.passed ? 'ผ่าน' : 'ไม่ผ่าน'}</p>
          <p className="lv-score-sub">
            {result.passed ? 'เยี่ยมมาก! ปลดล็อกบทถัดไปแล้ว' : `ต้องได้อย่างน้อย ${result.pass_score}% จึงจะผ่าน`}
          </p>
        </div>
      </div>
      <ol aria-label="ผลรายข้อ" className="lv-questions">
        {questions.map((q, i) => {
          const r = byQuestion.get(q.id);
          if (!r) return null;
          return (
            <li key={q.id} className={`lv-q ${r.is_correct ? 'right' : 'wrong'}`}>
              <p className="lv-q-prompt">
                ข้อที่ {i + 1}: {q.prompt}
                <span className="lv-mark">{r.is_correct ? 'ถูก' : 'ผิด'}</span>
              </p>
              {/* every choice as on the quiz; only the learner's own one is marked (the key is not shown) */}
              <div className="lv-choices result">
                {q.choices.map((c) => {
                  const chosen = c.id === r.choice_id;
                  return (
                    <div key={c.id} className={chosen ? (r.is_correct ? 'chosen right' : 'chosen wrong') : ''}>
                      <span className="lv-dot" aria-hidden="true" />
                      <span>{c.text}</span>
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
      {practical ? (
        <section className="lv-practical-result" aria-label="ผลข้อปฏิบัติ" data-testid="practical-result">
          <div className="lv-pr-head">
            <span className="lv-chip amber practical">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 18V5l11-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="17" cy="16" r="3" />
              </svg>
              ข้อปฏิบัติ
            </span>
            <span className="lv-pr-title">ให้ดีดคอร์ดทีละสาย {practical.chords.join(', ')}</span>
            <span className={`lv-pr-badge${practicalPassed ? '' : ' bad'}`}>
              {practicalPassed ? 'ผ่าน' : 'ไม่ผ่าน'} {practicalPassed ? practical.chords.length : 0}/{practical.chords.length}
            </span>
          </div>
          <ul className="lv-pr-chords">
            {practical.chords.map((c) => (
              <li key={c} className={practicalPassed ? 'ok' : ''}>
                {c}
                {practicalPassed ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-label="ผ่าน">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="lv-actions center">
        {result.passed ? (
          // passed (design 2026-12-14): เรียนอีกครั้ง back to the lesson's first page, ออก to the learning path
          <>
            {result.next_lesson_slug ? null : <p className="lv-done">จบคอร์สแล้ว ยินดีด้วย!</p>}
            {onRestart ? (
              <button type="button" className="lv-pill slate" onClick={onRestart}>
                เรียนอีกครั้ง
              </button>
            ) : slug ? (
              <Link
                href={`/lessons/${slug}`}
                className="lv-pill slate"
                onClick={() => {
                  try {
                    window.localStorage.removeItem(`fp-lesson-page:${slug}`); // start the lesson again from page 1
                  } catch {
                    // storage blocked: the lesson just opens where it was left
                  }
                }}
              >
                เรียนอีกครั้ง
              </Link>
            ) : null}
            <Link href="/path" className="lv-pill amber">
              ออก
            </Link>
          </>
        ) : (
          <>
            <Link href="/path" className="lv-pill slate">
              ทบทวนบทเรียน
            </Link>
            {result.attempts_left === 0 ? (
              <>
                <button type="button" className="lv-pill amber" disabled>
                  สอบใหม่
                </button>
                <div data-testid="quiz-exhausted" className="lv-quota-row">
                  <RetryCountdown until={reopensAt} />
                </div>
              </>
            ) : (
              <button type="button" onClick={onRetry} className="lv-pill amber">
                สอบใหม่
                {typeof result.attempts_left === 'number' ? ` (เหลือ ${result.attempts_left} ครั้ง)` : ''}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
