import type { LessonState } from '@/lib/path-state';

/**
 * Medal at the end of a lesson row (option B, 2026-12-21): gold with a ribbon and a check when the lesson is
 * finished; without a ribbon, a solid amber play button when it is open and a grey padlock while locked. Decorative: the row already says its state in text.
 */
export function LessonMedal({ state }: { state: LessonState }) {
  return (
    <span className="medal" data-medal={state} aria-hidden="true">
      {/* without the ribbon the view moves down 4, so the round part sits in the middle of the row */}
      <svg width="34" height="34" viewBox={state === 'completed' ? '0 0 32 32' : '0 4 32 32'} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {state === 'completed' ? (
          <>
            <path d="M10 3l4 10M22 3l-4 10" stroke="#059669" strokeWidth="5" strokeLinecap="butt" />
            <circle cx="16" cy="20" r="9" fill="#fbbf24" stroke="#d97706" strokeWidth="2" />
            <path d="M12 20l3 3 5-6" stroke="#78350f" strokeWidth="2.4" />
          </>
        ) : state === 'unlocked' ? (
          <>
            {/* solid amber with a white play mark: the lesson to open next stands out (option 1, 2026-12-25) */}
            <circle cx="16" cy="20" r="10" fill="#f59e0b" />
            <path d="M13.6 15.6l7 4.4-7 4.4z" fill="#fff" stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <circle cx="16" cy="20" r="9" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="2" />
            <rect x="12.5" y="19" width="7" height="5.5" rx="1" fill="#94a3b8" />
            <path d="M13.8 19v-1.6a2.2 2.2 0 0 1 4.4 0V19" stroke="#94a3b8" strokeWidth="1.6" />
          </>
        )}
      </svg>
    </span>
  );
}
