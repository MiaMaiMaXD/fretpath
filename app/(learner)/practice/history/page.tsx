import type { Metadata } from 'next';
import Link from 'next/link';
import { PracticeList } from '@/components/PracticeList';
import { bangkokToday } from '@/lib/bangkok';
import { getPath } from '@/lib/data/path';
import { listMyPracticeLogs, myPracticeTotals } from '@/lib/data/practice';
import { layoutPath, lessonNumbers } from '@/lib/path-frets';
import './history.css';

export const metadata: Metadata = { title: 'ประวัติการฝึกซ้อม — FretPath' };

export default async function PracticeHistoryPage() {
  const today = bangkokToday();
  const [path, logs, totals] = await Promise.all([getPath(), listMyPracticeLogs(200), myPracticeTotals()]);
  const all = path?.lessons ?? [];
  const lessons = all.filter((l) => l.state !== 'locked').map((l) => ({ id: l.id, title: l.title }));
  const lessonNo = path ? lessonNumbers(layoutPath(path.course.slug, all)) : {};
  return (
    <div className="fp-hist">
      {/* breadcrumb back to the practice page (2026-12-29), styled like the lesson breadcrumb */}
      <nav className="hist-crumb" aria-label="ตำแหน่งในเว็บ">
        <ol>
          <li>
            <Link href="/practice">บันทึกการฝึก</Link>
          </li>
          <li aria-current="page">ประวัติการฝึกซ้อม</li>
        </ol>
      </nav>
      {/* the big heading was taken off the screen (2026-12-29): the breadcrumb names the page; kept for screen readers */}
      <h1 className="sr-only">ประวัติการฝึกซ้อม</h1>
      <PracticeList logs={logs} today={today} lessons={lessons} lessonNo={lessonNo} totals={totals} />
    </div>
  );
}
