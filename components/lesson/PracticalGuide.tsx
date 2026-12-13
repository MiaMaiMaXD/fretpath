'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The "i" beside the practical score chip: opens "ข้อควรรู้ก่อนสอบปฏิบัติ" (design "แบบทดสอบ 9", 2026-12-13),
 * three cards — allow the microphone, hold the chord from memory, pluck string by string. Native modal
 * <dialog>: focus trap and Escape; the X and a click on the backdrop close it too.
 */
export function PracticalGuide() {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  // the pointing hint shows on every page load, until the guide is opened or the hint is closed (2026-12-13)
  const [seen, setSeen] = useState(false);
  const markSeen = () => setSeen(true);
  return (
    <span className="pc-info-wrap">
      <button
        ref={btn}
        type="button"
        className={`pc-info-btn${seen ? '' : ' pulse'}`}
        aria-label="ข้อควรรู้ก่อนสอบปฏิบัติ"
        aria-haspopup="dialog"
        aria-describedby={seen ? undefined : 'pc-info-hint'}
        onClick={() => {
          markSeen();
          setOpen(true);
        }}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="7.6" r="1.2" fill="currentColor" />
        </svg>
      </button>
      {!seen ? (
        <span className="pc-info-hint" id="pc-info-hint" role="note">
          <span>กดอ่านข้อควรรู้ตรงนี้ก่อนเริ่มสอบ</span>
          <button type="button" className="pc-info-hint-x" aria-label="ปิดคำแนะนำ" onClick={markSeen}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
        </span>
      ) : null}
      {open ? (
        <GuideDialog
          onClose={() => {
            setOpen(false);
            btn.current?.focus();
          }}
        />
      ) : null}
    </span>
  );
}

function GuideDialog({ onClose }: { onClose: () => void }) {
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
      className="pc-guide"
      aria-labelledby="pc-guide-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close(); // the backdrop
      }}
    >
      <div className="pc-guide-body">
        <div className="pc-guide-head">
          <h2 id="pc-guide-title">ข้อควรรู้ก่อนสอบปฏิบัติ</h2>
          <button ref={closeRef} type="button" className="pc-guide-close" aria-label="ปิด" onClick={() => ref.current?.close()}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <ol className="pc-guide-cards">
          <li>
            <h3>กด “อนุญาต” ให้ใช้ไมค์</h3>
            <svg className="pc-guide-art" viewBox="0 0 160 120" aria-hidden="true">
              <path d="M40 34v22M54 40v10M106 40v10M120 34v22" stroke="#10b981" strokeWidth="6" strokeLinecap="round" />
              <rect x="64" y="14" width="32" height="56" rx="16" fill="none" stroke="#fff" strokeWidth="7" />
              <path d="M52 58a28 28 0 0 0 56 0" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
              <path d="M80 86v16M62 104h36" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
            </svg>
            <p>เบราว์เซอร์จะถามขึ้นมาด้านบน ให้กด “อนุญาต” เสียงจะถูกตรวจในเครื่องนี้เท่านั้น ไม่มีการอัดหรือส่งเสียงออกไป</p>
          </li>
          <li>
            <h3>จับคอร์ดตามโจทย์</h3>
            <div className="pc-guide-art pc-guide-chord" aria-hidden="true">
              <span>C</span>
            </div>
            <p>หน้าจอจะบอกแค่ชื่อคอร์ด ไม่มีภาพตำแหน่งนิ้ว วางนิ้วให้ครบ แล้วค้างไว้จนดีดครบทุกสาย</p>
          </li>
          <li>
            <h3>ดีดทีละสาย ทีละครั้ง</h3>
            <svg className="pc-guide-art" viewBox="0 0 200 120" aria-hidden="true">
              <g fontSize="11" fontWeight="700" textAnchor="middle">
                <text x="10" y="13" fill="#64748b">6</text>
                <text x="10" y="31" fill="#fff">5</text>
                <text x="10" y="49" fill="#fff">4</text>
                <text x="10" y="67" fill="#fbbf24">3</text>
                <text x="10" y="85" fill="#fff">2</text>
                <text x="10" y="103" fill="#fff">1</text>
              </g>
              <rect x="22" y="0" width="150" height="112" rx="3" fill="#0f172a" />
              <rect x="22" y="0" width="9" height="112" rx="2" fill="#fff" />
              <path d="M101 0v112M168 0v112" stroke="#e7dccb" strokeWidth="1.6" />
              <path d="M31 9h141" stroke="#334155" strokeWidth="2" />
              <path d="M31 27h141M31 45h141" stroke="#10b981" strokeWidth="2.4" />
              <path d="M31 63h141" stroke="#fbbf24" strokeWidth="3" />
              <path d="M31 81h141M31 99h141" stroke="#fff" strokeWidth="2" />
              <path d="M184 5l7 7M191 5l-7 7" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M183 27l3 3 6-6M183 45l3 3 6-6" fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M192 63a5 5 0 1 1-1.5-3.6M191 56v4h-4" fill="none" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M186 77v8M190 77v8M186 95v8M190 95v8" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <p>เวลาถือกีตาร์ สาย 6 คือสายบนสุด (ใกล้หน้าเรา) ดีดตามสายที่หน้าจอบอก</p>
          </li>
        </ol>
      </div>
    </dialog>
  );
}
