import Link from 'next/link';
import { PracticeTable } from '@/components/practice/PracticeTable';
import type { PracticeLog } from '@/lib/data/practice';

/**
 * Below the log sheet on /practice: the five latest sessions, drawn like the dashboard's
 * "ประวัติการฝึกซ้อมล่าสุด" card (2026-12-06). Read-only; editing happens on /practice/history.
 */
export function RecentPractice({
  logs,
  today,
  totals,
  lessonNo,
}: {
  logs: PracticeLog[];
  today: string;
  totals: { sessions: number; minutes: number };
  lessonNo: Record<string, number>;
}) {
  return (
    <section className="recent" aria-labelledby="recent-title">
      <div className="card-head">
        <div>
          <h2 id="recent-title">ประวัติการฝึกซ้อมล่าสุด</h2>
          <p className="card-sub">รายการบันทึกการซ้อมของคุณ</p>
        </div>
        {totals.sessions > 0 ? (
          <Link href="/practice/history" className="see-all">
            ดูทั้งหมด
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        ) : null}
      </div>
      {logs.length === 0 ? (
        <p className="recent-empty" data-testid="practice-empty">
          ยังไม่มีบันทึก
        </p>
      ) : (
        <PracticeTable
          logs={logs}
          labelledBy="recent-title"
          minutesHead={`เวลา (รวม ${totals.minutes} นาที)`}
          today={today}
          lessonNo={lessonNo}
          actions={false}
        />
      )}
    </section>
  );
}
