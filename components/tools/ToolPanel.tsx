'use client';

import { useEffect, useRef } from 'react';

/** Shared frame of the two panels: a non-modal card above the +; Escape or ✕ closes it. */
export function ToolPanel({ title, icon, onClose, children, testId }: { title: string; icon: string; onClose: () => void; children: React.ReactNode; testId: string }) {
  const ref = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  // focus the panel once when it opens (not on every render: the metronome re-renders on each beat)
  useEffect(() => {
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <section ref={ref} className="tool-panel" role="dialog" aria-label={title} tabIndex={-1} data-testid={testId}>
      <div className="tool-head">
        <h2>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} />
          {title}
        </h2>
        <button type="button" className="tool-x" onClick={onClose} aria-label={`ปิด${title}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {children}
    </section>
  );
}
