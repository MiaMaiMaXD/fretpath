import Link from 'next/link';
import type { PlannedLesson } from '@/lib/path-frets';
import type { LessonState, PathLesson } from '@/lib/path-state';
import { LessonMedal } from './LessonMedal';

/** A planned lesson that has no content yet: shown so learners can see the whole course. */
export function SoonRow({ plan, fret }: { plan: PlannedLesson; fret: number }) {
  return (
    <li id={`fret-${fret}`} className="lesson-row soon" data-testid="lesson-soon">
      <div className="row-inner">
        <span className="no" aria-hidden="true">
          {fret + 1}
        </span>
        <span className="row-main">
          <span className="row-title">
            <span className="sr-only">บทที่ {fret + 1}: </span>
            {plan.title}
          </span>
        </span>
        <span className="row-state soon">เร็ว ๆ นี้</span>
        <LessonMedal state="locked" />
      </div>
    </li>
  );
}

export const STATE_LABEL: Record<LessonState, string> = {
  locked: 'ไม่พร้อมเข้าเรียน',
  unlocked: 'พร้อมเข้าเรียน',
  completed: 'เรียนจบแล้ว',
};

/** One lesson in the path list. Locked lessons render no link, so their content can't be opened from here. */
export function LessonRow({ lesson, fret, current }: { lesson: PathLesson; fret: number; current: boolean }) {
  const body = (
    <>
      <span className="no" aria-hidden="true">
        {/* the number, plus a check and a ring that only show in the "เรียนจบบท" motion (PathDoneMotion) */}
        <b>{fret + 1}</b>
        {lesson.state === 'completed' ? (
          <>
            <svg className="no-check" viewBox="0 0 24 24">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            <i className="no-ring" />
          </>
        ) : null}
      </span>
      <span className="row-main">
        <span className="row-title">
          <span className="sr-only">บทที่ {fret + 1}: </span>
          {lesson.title}
        </span>
      </span>
      <span className="row-side">
        <span className={`row-state ${lesson.state}`}>{STATE_LABEL[lesson.state]}</span>
        {lesson.bestScore !== null ? <span className="row-score">คะแนนสอบ: {lesson.bestScore}%</span> : null}
      </span>
      <LessonMedal state={lesson.state} />
    </>
  );
  return (
    <li
      id={`fret-${fret}`}
      className={`lesson-row ${current ? 'now' : lesson.state}`}
      data-testid={`lesson-card-${lesson.slug}`}
      data-state={lesson.state}
    >
      {lesson.state === 'locked' ? (
        <div className="row-inner">{body}</div>
      ) : (
        <Link href={`/lessons/${lesson.slug}`} className="row-inner">
          {body}
        </Link>
      )}
    </li>
  );
}
