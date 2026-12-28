"use client";

import { useEffect, useRef, useState } from "react";

/** Guitar headstock with a tuner needle and sound waves: the user's icon (2026-12-28), redrawn as vectors on its 40-px grid. */
export const TUNER_ICON =
  '<g transform="scale(.6)" stroke-width="2.1"><path d="M11.5 6.2Q20 -0.6 28.5 6.2"/><path d="M15.2 9.6Q20 5.8 24.8 9.6"/><path d="M13.2 15.4L17 13.2Q20 11.6 23 13.2L26.8 15.4L24.4 36.6H15.6Z"/><path d="M20 18.6V26.6"/><circle cx="20" cy="28.8" r="2.1"/><path d="M8 20.2H13.4M8 25.4H13.9M8 30.8H14.4M32 20.2H26.6M32 25.4H26.1M32 30.8H25.6"/><g fill="currentColor" stroke="none"><circle cx="7.8" cy="20.2" r="2.2"/><circle cx="7.8" cy="25.4" r="2.2"/><circle cx="7.8" cy="30.8" r="2.2"/><circle cx="32.2" cy="20.2" r="2.2"/><circle cx="32.2" cy="25.4" r="2.2"/><circle cx="32.2" cy="30.8" r="2.2"/></g></g>';
/** Metronome with its arm swung out: the user's icon (2026-12-28), redrawn as vectors on its 40-px grid. */
export const METRO_ICON =
  '<g transform="scale(.6)" stroke-width="2.1"><path d="M26.8 12.4L24.6 6.8Q24 5 22 5H18Q16 5 15.4 6.8L7 30.4"/><path d="M29.4 21.4L33 30.4"/><path d="M19.8 8.6V26.6M17.6 12.6H22M17.6 17.4H22M17.6 22H22"/><path d="M21.6 29.4L33.2 9.4"/><path d="M27.2 14.6L31 16.8L29.4 20.6L25.6 18.4Z" fill="currentColor"/><path d="M6 30.6H34Q35.2 30.6 35 32L34.6 34.2Q34.4 35.4 33.2 35.4H6.8Q5.6 35.4 5.4 34.2L5 32Q4.8 30.6 6 30.6Z" fill="currentColor"/><path d="M9 35.6V36.8M31 35.6V36.8" stroke-width="2.6"/></g>';

const Icon = ({ paths }: { paths: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: paths }}
  />
);

/** Where the card was dragged to (an offset from its home above the +); kept while the page is open, so a reopened card comes back there. */
let dragged = { x: 0, y: 0 };

/** Keeps the card on screen: the offset is reduced until the whole card is inside the window (8px margin). */
function clampOffset(el: HTMLElement, x: number, y: number) {
  const r = el.getBoundingClientRect();
  // the offset this card is drawn with right now (none yet on a card that just opened)
  const ax = Number(el.dataset.ox ?? 0);
  const ay = Number(el.dataset.oy ?? 0);
  const homeL = r.left - ax;
  const homeT = r.top - ay;
  const m = 8;
  return {
    x: Math.min(
      Math.max(x, m - homeL),
      window.innerWidth - m - r.width - homeL,
    ),
    y: Math.min(
      Math.max(y, m - homeT),
      window.innerHeight - m - r.height - homeT,
    ),
  };
}

/**
 * Shared frame of the two panels: a non-modal card above the +, with an ⓘ beside the title that opens the tool's guide.
 * Escape or ✕ closes it.
 */
export function ToolPanel({
  title,
  icon,
  onClose,
  children,
  testId,
  guide,
  iconNode,
  headExtra,
}: {
  title: string;
  icon: string;
  onClose: () => void;
  children: React.ReactNode;
  testId: string;
  /** the "ข้อควรรู้ของ…" dialog opened by the ⓘ */
  guide: { title: string; cards: React.ReactNode };
  /** shown in place of the icon (the tuner swaps in a green live dot while it listens) */
  iconNode?: React.ReactNode;
  /** a control shown in the top right, before the ✕ (the tuner's ฟังอัตโนมัติ switch) */
  headExtra?: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const infoRef = useRef<HTMLButtonElement>(null);
  const [info, setInfo] = useState(false);
  const close = useRef(onClose);
  const guideOpen = useRef(false);
  useEffect(() => {
    close.current = onClose;
    guideOpen.current = info;
  }, [onClose, info]);
  // focus the panel once when it opens (not on every render: the metronome re-renders on each beat)
  useEffect(() => {
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !guideOpen.current) close.current(); // Escape in the guide only closes the guide
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  // drag the card by its header (2026-12-28); the buttons in the header still click as before
  const drag = useRef<{
    id: number;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);
  const place = (x: number, y: number) => {
    const el = ref.current;
    if (!el) return;
    dragged = clampOffset(el, x, y);
    el.style.translate = `${dragged.x}px ${dragged.y}px`;
    el.dataset.ox = String(dragged.x);
    el.dataset.oy = String(dragged.y);
  };
  useEffect(() => {
    place(dragged.x, dragged.y); // a reopened card comes back where it was left
    const keep = () => place(dragged.x, dragged.y); // and stays on screen when the window gets smaller
    window.addEventListener("resize", keep);
    return () => window.removeEventListener("resize", keep);
  }, []);
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      e.button !== 0 ||
      (e.target as HTMLElement).closest("button, label, input")
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      ox: dragged.x,
      oy: dragged.y,
    };
    ref.current?.classList.add("dragging");
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    place(d.ox + e.clientX - d.sx, d.oy + e.clientY - d.sy);
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    ref.current?.classList.remove("dragging");
  };
  return (
    <section
      ref={ref}
      className="tool-panel"
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      data-testid={testId}
    >
      <div
        className="tool-head"
        data-testid="tool-drag"
        title="ลากเพื่อย้าย"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <h2>
          {iconNode ?? <Icon paths={icon} />}
          {title}
        </h2>
        <button
          ref={infoRef}
          type="button"
          className="tool-info"
          aria-label={guide.title}
          aria-haspopup="dialog"
          onClick={() => setInfo(true)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle
              cx="12"
              cy="12"
              r="9.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M12 11v6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="12" cy="7.6" r="1.2" fill="currentColor" />
          </svg>
        </button>
        {headExtra ? <div className="tool-head-extra">{headExtra}</div> : null}
        <button
          type="button"
          className="tool-x"
          onClick={onClose}
          aria-label={`ปิด${title}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M6 6l12 12M18 6L6 18"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      {children}
      {info ? (
        <ToolGuide
          title={guide.title}
          onClose={() => {
            setInfo(false);
            infoRef.current?.focus();
          }}
        >
          {guide.cards}
        </ToolGuide>
      ) : null}
    </section>
  );
}

/** "ข้อควรรู้ของ…": four cards in a modal dialog, the same look as the practical quiz guide. */
function ToolGuide({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      closeRef.current?.focus();
    }
  }, []);
  return (
    <dialog
      ref={ref}
      className="tool-guide"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close(); // the backdrop
      }}
    >
      <div className="tool-guide-body">
        <div className="tool-guide-head">
          <h2>{title}</h2>
          <button
            ref={closeRef}
            type="button"
            className="tool-guide-close"
            aria-label="ปิด"
            onClick={() => ref.current?.close()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        <ol className="tool-guide-cards">{children}</ol>
      </div>
    </dialog>
  );
}
