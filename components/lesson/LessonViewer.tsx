'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChordDiagram } from '@/components/ChordDiagram';
import { useAudioSupported } from '@/components/StringPlayer';
import { YouTubeEmbed } from '@/components/YouTubeEmbed';
import { chordFrequencies, fingerGuide, type ChordName } from '@/lib/audio/chords';
import { getAudioContext, pluck } from '@/lib/audio/strings';
import { PracticalBadge } from './PracticalBadge';
import { QuizPanel, type LearnerQuiz } from './QuizPanel';
import type { QuizResult } from '@/lib/quiz';
import './lesson-viewer.css';

export type ViewerPage =
  | { key: string; kind: 'text'; title: string; html: string }
  | { key: string; kind: 'video'; title: string; videoUrl: string }
  | { key: string; kind: 'quiz'; title: string };

export type ViewerQuestion =
  /** correct: index of the right choice (admin preview marks answers with it) */
  | { key: string; kind: 'choice'; prompt: string; choices: string[]; correct?: number | null }
  | { key: string; kind: 'practical'; prompt: string; chords: ChordName[] };

/** Where a learner stopped in a lesson, kept on this device by "บันทึกและออกจากบทเรียน". */
const placeKey = (slug: string) => `fp-lesson-page:${slug}`;

/**
 * A lesson one page at a time (2026-11 flow): chord lab on the left, the page in a white card with
 * กลับ / ถัดไป (ออก instead of กลับ on the first page for learners), then the quiz intro and quiz full width. Used by learners (graded quiz) and by the admin
 * preview, which looks the same (2026-12-28): its quiz has the same intro and quiz screen, marked on the page and
 * never saved. Text page HTML must already be safe.
 */
export function LessonViewer({
  no,
  title,
  summary,
  passScore,
  chords,
  pages,
  mode,
  slug,
  quizHref,
  questions = [],
  quiz,
  onExit,
  maxAttempts = null,
}: {
  no: number;
  title: string;
  summary: string;
  passScore: number;
  chords: ChordName[];
  pages: ViewerPage[];
  mode: 'learner' | 'preview';
  /** learner: lesson slug, to remember the page */
  slug?: string;
  /** learner: where the quiz step sends them when the quiz cannot be embedded */
  quizHref?: string;
  /** learner: the graded quiz, shown on the quiz step */
  quiz?: LearnerQuiz;
  /** preview: the quiz to show on the quiz step */
  questions?: ViewerQuestion[];
  /** preview: back to the editor */
  onExit?: () => void;
  /** preview: the quiz's attempt limit, shown on the intro as learners see it */
  maxAttempts?: number | null;
}) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const page = pages[i];
  const last = i === pages.length - 1;
  // the admin preview gets the learners' quiz too, marked on the page (2026-12-28)
  const previewQuiz = useMemo(
    () => (mode === 'preview' ? buildPreviewQuiz(no, pages, questions, passScore, maxAttempts) : null),
    [mode, no, pages, questions, passScore, maxAttempts],
  );
  const shownQuiz = mode === 'learner' ? quiz : previewQuiz?.quiz;
  // the quiz is taken full width, by learners and in the preview
  const onQuiz = page?.kind === 'quiz' && Boolean(shownQuiz);

  // pick up where the learner left off
  useEffect(() => {
    if (!slug) return;
    const saved = Number(window.localStorage.getItem(placeKey(slug)));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from localStorage after hydration
    if (Number.isInteger(saved) && saved > 0 && saved < pages.length) setI(saved);
  }, [slug, pages.length]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [i]);

  /** Remember the page, so the lesson opens here next time. */
  function savePlace() {
    if (slug) window.localStorage.setItem(placeKey(slug), String(i));
  }

  function saveAndExit() {
    savePlace();
    router.push('/path');
  }

  return (
    <div className={`lv ${onQuiz ? 'full' : ''}`} ref={top}>
      {/* learners get a breadcrumb here and "ออก" at the end of the first page (2026-12-21); the admin preview keeps its way back */}
      <div className="lv-top">
        {mode === 'learner' ? (
          <nav className="lv-crumb" aria-label="ตำแหน่งในเว็บ">
            <ol>
              <li>
                <Link href="/path" onClick={savePlace}>
                  เส้นทางการเรียน
                </Link>
              </li>
              {/* the lesson is the last step on every page, the quiz too ("› แบบทดสอบ" removed 2026-12-28) */}
              <li className="grow" aria-current="page">
                <span>
                  บทที่ {no}: {title}
                </span>
              </li>
            </ol>
          </nav>
        ) : onExit ? (
          <button type="button" className="lv-pill amber lv-exit" onClick={onExit}>
            ‹ กลับไปหน้าแก้ไขบทเรียน
          </button>
        ) : null}
      </div>
      {onQuiz ? null : (
        <aside className="lv-side">
          {pages.length > 0 ? <PageList pages={pages} current={i} onPick={setI} /> : null}
          {/* the open-string player ("ฟังเสียงสายเปล่า") was removed from lessons without chords (2026-12-20) */}
          {chords.length > 0 ? <ChordPanel chords={chords} /> : null}
        </aside>
      )}

      <section className="lv-card lv-main" aria-live="polite">
        {page?.kind === 'quiz' && shownQuiz ? (
          <QuizPanel
            quiz={shownQuiz}
            grade={previewQuiz?.grade}
            pageLabel={`หน้า ${i + 1}/${pages.length}`}
            onBack={i > 0 ? () => setI(i - 1) : undefined}
            onRestart={() => setI(0)}
          />
        ) : (
          <>
            <div className="lv-meta">
              <span className="lv-chip">
                หน้า {pages.length ? i + 1 : 0}/{pages.length}
              </span>
              {/* the pass mark and the practical badge belong to the end-of-lesson quiz only (2026-12-14) */}
              {page?.kind === 'quiz' && questions.some((q) => q.kind !== 'choice') ? <PracticalBadge /> : null}
              {page?.kind === 'quiz' ? <span className="lv-chip pass">เกณฑ์คะแนนผ่าน {passScore}%</span> : null}
              <span className="lv-badge">{mode === 'preview' ? 'ตัวอย่าง' : 'กำลังเรียน'}</span>
            </div>
            <hr />

            {!page ? (
              <p className="lv-empty">บทเรียนนี้ยังไม่มีเนื้อหา</p>
            ) : page.kind === 'quiz' ? (
              <QuizStep page={page} mode={mode} quizHref={quizHref} questions={questions} no={no} />
            ) : (
              <>
                <h1 className="lv-title">{i === 0 ? `บทที่ ${no}: ${title}` : title}</h1>
                {i === 0 && summary ? <p className="lv-summary">{summary}</p> : null}
                <hr />
                {/* later pages: the page's own title under the lesson title */}
                {i > 0 && page.title ? <p className="lv-page-title">{page.title}</p> : null}
                {page.kind === 'video' ? (
                  page.videoUrl ? (
                    <div className="lv-video">
                      <YouTubeEmbed url={page.videoUrl} title={page.title || title} />
                    </div>
                  ) : (
                    <p className="lv-empty">ยังไม่ได้ใส่ลิงก์วิดีโอ</p>
                  )
                ) : (
                  <div className="lv-html" dangerouslySetInnerHTML={{ __html: page.html }} />
                )}
              </>
            )}

            <nav className="lv-nav" aria-label="เปลี่ยนหน้า">
              {/* the first page has nothing before it, so learners get ออก there and กลับ on every later page */}
              {(mode === 'learner' || onExit) && i === 0 ? (
                <button type="button" className="lv-pill slate" onClick={mode === 'learner' ? saveAndExit : onExit} data-testid="lesson-exit">
                  ออก
                </button>
              ) : (
                <button type="button" className="lv-pill slate" disabled={i === 0} onClick={() => setI(i - 1)}>
                  กลับ
                </button>
              )}
              {!last ? (
                <button type="button" className="lv-pill amber" onClick={() => setI(i + 1)}>
                  ถัดไป
                </button>
              ) : null}
            </nav>
          </>
        )}
      </section>
    </div>
  );
}

function QuizStep({
  page,
  mode,
  quizHref,
  questions,
  no,
}: {
  no: number;
  page: Extract<ViewerPage, { kind: 'quiz' }>;
  mode: 'learner' | 'preview';
  quizHref?: string;
  questions: ViewerQuestion[];
}) {
  const choice = questions.filter((q) => q.kind === 'choice');
  return (
    <>
      <p className="lv-kicker">แบบทดสอบ บทที่ {no}</p>
      <h1 className="lv-title sm">{page.title || 'แบบทดสอบ'}</h1>
      {mode === 'learner' ? (
        <div className="lv-quiz-start">
          <p>ทำแบบทดสอบให้ผ่านเกณฑ์เพื่อปลดล็อกบทถัดไป</p>
          {quizHref ? (
            <Link href={quizHref} className="lv-pill amber">
              เริ่มทำแบบทดสอบ
            </Link>
          ) : null}
        </div>
      ) : (
        <ol className="lv-questions">
          {questions.length === 0 ? <p className="lv-empty">ยังไม่มีคำถาม</p> : null}
          {questions.map((q, n) =>
            q.kind === 'choice' ? (
              <li key={q.key} className="lv-q">
                <p className="lv-q-prompt">
                  ข้อที่ {choice.indexOf(q) + 1}: {q.prompt}
                </p>
                <div className="lv-choices" role="radiogroup" aria-label={`ข้อที่ ${n + 1}`}>
                  {q.choices.map((c, ci) => (
                    <label key={ci}>
                      <input type="radio" name={q.key} />
                      <span>{c}</span>
                    </label>
                  ))}
                </div>
              </li>
            ) : (
              <li key={q.key} className="lv-q practical">
                <p className="lv-q-prompt">ข้อปฏิบัติ: {q.prompt}</p>
                <p className="lv-chords">{q.chords.join(' → ')}</p>
                <p className="lv-note">ผู้เรียนต้องดีดคอร์ดผ่านไมโครโฟนให้ผ่านก่อนจึงจะส่งแบบทดสอบได้</p>
              </li>
            ),
          )}
        </ol>
      )}
    </>
  );
}

const CHORD_LONG: Partial<Record<ChordName, string>> = {
  C: 'C Major (คอร์ด C)',
  G: 'G Major (คอร์ด G)',
  D: 'D Major (คอร์ด D)',
  A: 'A Major (คอร์ด A)',
  E: 'E Major (คอร์ด E)',
  F: 'F Major (คอร์ด F)',
  Am: 'A Minor (คอร์ด Am)',
  Em: 'E Minor (คอร์ด Em)',
  Dm: 'D Minor (คอร์ด Dm)',
  Bm: 'B Minor (คอร์ด Bm)',
};

function ChordPanel({ chords }: { chords: ChordName[] }) {
  const [name, setName] = useState<ChordName>(chords[0]);
  const current = chords.includes(name) ? name : chords[0];
  const supported = useAudioSupported();
  const play = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    const freqs = chordFrequencies(current);
    freqs.forEach((hz, k) => window.setTimeout(() => pluck(ctx, hz, 2, 1 / freqs.length), k * 60));
  };
  return (
    <section className="lv-lab" aria-labelledby="lv-lab-h">
      <div className="lv-lab-head">
        <div>
          <h2 id="lv-lab-h">ห้องทดลองจับคอร์ด &amp; ฟังเสียงจริง</h2>
          <p>คลิกเลือกคอร์ดเพื่อดูตำแหน่งนิ้วและฟังเสียงดีด</p>
        </div>
        <button type="button" className="lv-play" onClick={play} disabled={!supported} aria-label={`ฟังเสียงคอร์ด ${current}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="lv-lab-chips">
        {chords.map((c) => (
          <button key={c} type="button" className={c === current ? 'on' : ''} aria-pressed={c === current} onClick={() => setName(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="lv-lab-card">
        <p className="lv-lab-name">{CHORD_LONG[current] ?? current}</p>
        <p className="lv-lab-guide">{fingerGuide(current)}</p>
        <ChordDiagram name={current} stringNames />
      </div>
    </section>
  );
}

const PAGE_FALLBACK = { text: 'บทเรียน', video: 'วิดีโอ', quiz: 'แบบทดสอบ' } as const;

/** Page-type icons (design "LES00-00-บทเรียนข้อความ", 2026-12-20): green page, red camera, amber star sheet. */
function PageIcon({ kind }: { kind: ViewerPage['kind'] }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
  if (kind === 'video')
    return (
      <svg {...common} stroke="#ef4444">
        <rect x="2.5" y="6.5" width="13" height="11" rx="1.5" />
        <path d="M15.5 10.5l6-3.5v10l-6-3.5" />
      </svg>
    );
  if (kind === 'quiz')
    return (
      <svg {...common} stroke="#d97706">
        <path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z" />
        <path d="M14 2.5V8h5.5" />
        <path d="M12 10.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" />
      </svg>
    );
  return (
    <svg {...common} stroke="#059669">
      <path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z" />
      <path d="M14 2.5V8h5.5M8.5 12.5h7M8.5 16h7M8.5 9h3" />
    </svg>
  );
}

/** "เนื้อหาบทเรียน": every page of the lesson; picking one opens it. */
function PageList({ pages, current, onPick }: { pages: ViewerPage[]; current: number; onPick: (i: number) => void }) {
  return (
    <nav className="lv-card lv-pages" aria-labelledby="lv-pages-h">
      <h2 id="lv-pages-h">เนื้อหาบทเรียน</h2>
      <p className="lv-pages-sub">เลือกหน้าที่ต้องการเรียนได้เลย</p>
      <ol>
        {pages.map((pg, n) => (
          <li key={pg.key}>
            <button type="button" className={n === current ? 'on' : ''} aria-current={n === current ? 'page' : undefined} onClick={() => onPick(n)}>
              <PageIcon kind={pg.kind} />
              <span className="lv-pages-n">{n + 1}</span>
              <span className="lv-pages-t">{pg.title || PAGE_FALLBACK[pg.kind]}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The admin preview's quiz (2026-12-28): the editor's questions in the learners' shape, and a marker that scores
 * them the way the server does (one point per right choice, plus one per chord once the practical part has passed).
 */
function buildPreviewQuiz(
  no: number,
  pages: ViewerPage[],
  questions: ViewerQuestion[],
  passScore: number,
  maxAttempts: number | null,
): { quiz: LearnerQuiz; grade: (a: { question_id: string; choice_id: string }[], practicalPassed: boolean) => QuizResult } | null {
  const choice = questions.filter((q) => q.kind === 'choice');
  const practicalQ = questions.find((q) => q.kind === 'practical');
  if (choice.length === 0 && !practicalQ) return null;
  const quiz: LearnerQuiz = {
    lessonId: 'preview',
    slug: '',
    lessonNo: no,
    title: pages.find((p) => p.kind === 'quiz')?.title || 'แบบทดสอบท้ายบท',
    passScore,
    questions: choice.map((q) => ({ id: q.key, prompt: q.prompt, imageUrl: null, choices: q.choices.map((text, ci) => ({ id: `${q.key}:${ci}`, text })) })),
    practical: practicalQ ? { id: practicalQ.key, prompt: practicalQ.prompt, chords: practicalQ.chords } : null,
    maxAttempts,
    attemptsLeft: maxAttempts,
    retryAt: null,
  };
  const grade = (answers: { question_id: string; choice_id: string }[], practicalPassed: boolean): QuizResult => {
    const results = answers.map((a) => {
      const q = choice.find((x) => x.key === a.question_id);
      const right = q && q.correct !== null && q.correct !== undefined ? `${q.key}:${q.correct}` : null;
      return { question_id: a.question_id, choice_id: a.choice_id, is_correct: a.choice_id === right };
    });
    const chordPoints = practicalQ ? practicalQ.chords.length : 0;
    const points = results.filter((r) => r.is_correct).length + (practicalPassed ? chordPoints : 0);
    const max = choice.length + chordPoints;
    const pct = max ? Math.round((points / max) * 100) : 0;
    return {
      attempt_id: 'preview',
      score_pct: pct,
      passed: pct >= passScore,
      pass_score: passScore,
      next_lesson_slug: null,
      attempts_left: maxAttempts,
      points,
      max_points: max,
      practical_points: chordPoints,
      practical_passed: practicalPassed,
      results,
    };
  };
  return { quiz, grade };
}
