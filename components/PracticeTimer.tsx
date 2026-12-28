'use client';

import { useState } from 'react';
import { formatClock, usePauseOnLeave, usePracticeTimer } from '@/components/practice/PracticeSession';
import { minutesFromElapsed } from '@/lib/timer';

const LONG_MS = 3 * 60 * 60 * 1000;

/** Stage timer on /practice. Leaving the page pauses it; the time is kept for when the learner comes back. */
export function PracticeTimer({ onFinish, week }: { onFinish: (minutes: number) => void; week: React.ReactNode }) {
  const { running, elapsed, start, pause, reset } = usePracticeTimer();
  usePauseOnLeave();
  const [used, setUsed] = useState<string | null>(null);
  const [mm, ss] = formatClock(elapsed);
  const kicker = running ? 'กำลังจับเวลา' : elapsed > 0 ? 'พักเวลาไว้' : 'พร้อมซ้อมแล้วกดเริ่มได้เลย';

  return (
    <section aria-label="ตัวจับเวลา" className={`stage-timer${running ? ' is-running' : ''}`}>
      <p className="kicker">
        <span className="rec" aria-hidden="true" />
        {kicker}
      </p>
      <p className="clock" data-testid="timer-display">
        {mm}
        <span className="colon">:</span>
        {ss}
      </p>
      <div className="stage-actions">
        {running ? (
          <button type="button" className="btn btn-ghost btn-big" onClick={pause}>
            หยุดจับเวลา
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-amber btn-big"
            onClick={() => {
              setUsed(null);
              start();
            }}
          >
            {elapsed > 0 ? 'จับเวลาต่อ' : 'เริ่มจับเวลา'}
          </button>
        )}
        <button
          type="button"
          // the main action once some time is on the clock (design "Training Log", 2026-12-28)
          className={`btn ${elapsed >= 1000 ? 'btn-amber' : 'btn-ghost'} btn-big`}
          disabled={elapsed < 1000}
          onClick={() => {
            pause();
            const m = minutesFromElapsed(elapsed);
            onFinish(m);
            // only the "forgot to stop?" warning is shown; the plain "ใส่ N นาทีในใบบันทึกแล้ว" was removed (2026-12-28)
            setUsed(elapsed > LONG_MS ? `จับเวลาไว้นานกว่า 3 ชั่วโมง ลืมหยุดหรือเปล่า? ใส่ ${m} นาทีไว้ให้ ตรวจตัวเลขก่อนบันทึก` : null);
          }}
        >
          จบรอบและบันทึก
        </button>
        {elapsed > 0 ? (
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              reset();
              setUsed(null);
            }}
          >
            รีเซ็ต
          </button>
        ) : null}
      </div>
      <p className="timer-status" role="status">
        {used}
      </p>
      <div className="stage-week">{week}</div>
    </section>
  );
}
