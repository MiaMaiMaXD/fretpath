/** "แบบทดสอบปฏิบัติ" pill (design "Trainning Status", 2026-12-14): on the end-of-lesson quiz when it has a practical part. */
export function PracticalBadge() {
  return (
    <span className="lv-chip amber practical" data-testid="practical-badge">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18V5l11-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="17" cy="16" r="3" />
      </svg>
      แบบทดสอบปฏิบัติ
    </span>
  );
}
