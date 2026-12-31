'use client';

import { useEffect } from 'react';

/**
 * "เรียนจบบท" motion on /path (design from DesignBookmark "Step Progress", 2026-12-31).
 *
 * The page is rendered in its new state by the server. This remembers, per learner on this device, which lessons
 * were already finished the last time /path was shown; a lesson finished since then gets the motion once:
 * its number turns green, a check draws itself and pops, the route runs down to the next lesson, which pops amber,
 * and the check gives way to the number again. The first visit on a device only takes note (no motion), and
 * reduced motion skips it (the CSS has no animation then).
 */
export function PathDoneMotion({ storageKey, completed }: { storageKey: string; completed: string[] }) {
  useEffect(() => {
    let seen: string[] | null = null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      seen = raw ? (JSON.parse(raw) as string[]) : null;
      window.localStorage.setItem(storageKey, JSON.stringify(completed));
    } catch {
      return; // storage blocked: no motion, nothing breaks
    }
    if (seen === null) return; // first visit here: nothing to compare with
    const fresh = completed.filter((slug) => !seen!.includes(slug));
    if (fresh.length === 0) return;

    const rows: HTMLElement[] = [];
    fresh.forEach((slug) => {
      const row = document.querySelector<HTMLElement>(`[data-testid="lesson-card-${slug}"]`);
      if (!row) return;
      row.classList.add('just-done');
      rows.push(row);
      // the lesson it opened (the next row, now ready) pops in amber after the route reaches it
      const next = row.nextElementSibling as HTMLElement | null;
      if (next?.dataset.state === 'unlocked') {
        next.classList.add('just-ready');
        rows.push(next);
      }
    });
    if (rows.length === 0) return;
    rows[0].scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    // the classes go once the motion is over, so a later re-render starts clean (not cleared on unmount: the effect
    // runs twice in development, and the second run already finds the lesson noted)
    window.setTimeout(() => rows.forEach((r) => r.classList.remove('just-done', 'just-ready')), 3200);
  }, [storageKey, completed]);
  return null;
}
