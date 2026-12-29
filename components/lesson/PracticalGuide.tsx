'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The "i" beside the practical score chip: opens "ข้อควรรู้ก่อนสอบปฏิบัติ" (design "Trick Card", 2026-12-15),
 * four cards — allow the microphone, hold the chord from memory, what the string symbols mean, tune the guitar. Native modal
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
            {/* the team's "mic-speaking" icon (2026-12-28), redrawn as a vector on its 120-px grid so it stays sharp */}
            <svg className="pc-guide-art" viewBox="0 0 120 120" aria-hidden="true">
              <path d="M5 10v20M25 15v9M95 15v9M115 10v20" stroke="#10b981" strokeWidth="8" strokeLinecap="round" />
              <rect x="45" y="10" width="30" height="60" rx="15" fill="none" stroke="#fff" strokeWidth="8" />
              <path d="M25 51v15a24 24 0 0 0 24 24h22a24 24 0 0 0 24-24V51" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
              <path d="M60 90v19M45 110h30" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
            </svg>
            <p>
              เบราว์เซอร์จะถามสิทธิ์ใช้ไมโครโฟนที่ด้านบนของหน้าจอ ให้กด <b className="pc-guide-hl">“อนุญาต”</b>{' '}
              เสียงถูกตรวจในเครื่องนี้เท่านั้น ไม่มีการอัดหรือส่งเสียงออกไป
            </p>
          </li>
          <li>
            <h3>จับคอร์ดตามโจทย์</h3>
            <div className="pc-guide-art pc-guide-chord" aria-hidden="true">
              <span>C</span>
            </div>
            <p>
              หน้าจอจะบอก<b className="pc-guide-hl">แค่ชื่อคอร์ด</b> ไม่มีภาพตำแหน่งนิ้ว วางนิ้วให้ครบ แล้วค้างไว้จนดีดครบทุกสาย
              เวลาถือกีตาร์ <b className="pc-guide-hl">สาย 6 คือสายบนสุด</b> (ใกล้หน้าเรา) ดีดตามสายที่หน้าจอบอก
            </p>
          </li>
          <li>
            <h3>ความหมายสัญลักษณ์</h3>
            <svg className="pc-guide-art" viewBox="0 0 300 150" aria-hidden="true">
              <g fontSize="14" fontWeight="600" textAnchor="middle">
                <text x="12" y="20" fill="#475569">6</text>
                <text x="12" y="44" fill="#fff">5</text>
                <text x="12" y="68" fill="#fff">4</text>
                <text x="12" y="92" fill="#fbbf24">3</text>
                <text x="12" y="116" fill="#fff">2</text>
                <text x="12" y="140" fill="#fff">1</text>
              </g>
              <rect x="40" y="0" width="212" height="150" rx="5" fill="#0f172a" />
              <rect x="40" y="0" width="20" height="150" rx="4" fill="#fff" />
              <path d="M160 0v150" stroke="#e7dccb" strokeWidth="2.4" />
              <path d="M60 15h192" stroke="#334155" strokeWidth="2.4" />
              <path d="M60 39h192M60 63h192" stroke="#10b981" strokeWidth="3" />
              <path d="M60 87h192" stroke="#fbbf24" strokeOpacity=".3" strokeWidth="12" />
              <path d="M60 87h192" stroke="#fbbf24" strokeWidth="3.6" />
              <path d="M60 111h192M60 135h192" stroke="#fff" strokeWidth="3" />
              <path d="M273 9l12 12M285 9l-12 12" stroke="#000" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M273 39l4.5 4.5 8.5-8.5M273 63l4.5 4.5 8.5-8.5" fill="none" stroke="#10b981" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M273 80l13 7-13 7z" fill="#fbbf24" />
              <path d="M276 105v12M282 105v12M276 129v12M282 129v12" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
            <p>ดีดทีละสายตามที่หน้าจอกำหนด แล้วสังเกตสัญลักษณ์ของแต่ละสาย</p>
            <ul className="pc-guide-legend">
              <li>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span><b className="pc-c-green">สีเขียว</b> ดีดสายถูกต้องแล้ว</span>
              </li>
              <li>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 5l12 7-12 7z" fill="#fbbf24" /></svg>
                <span><b className="pc-c-amber">สีเหลือง</b> สายที่ต้องดีดตอนนี้</span>
              </li>
              <li>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6v12M15 6v12" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>
                <span><b>สีขาว</b> สายที่ยังไม่ได้ดีด</span>
              </li>
              <li>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="#000" strokeWidth="2.4" strokeLinecap="round" /></svg>
                <span><b className="pc-c-grey">กากบาท</b> สายที่ไม่ต้องดีด</span>
              </li>
            </ul>
          </li>
          <li>
            <h3>ตั้งสายกีตาร์</h3>
            {/* the designer's tuning picture (2026-12-15) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="pc-guide-art pc-guide-img" src="/images/practical-guide-tuner.png" alt="" width={285} height={177} />
            {/* our own tuner first, then a phone app (wording by the team, 2026-12-28); no hand line breaks, so the card wraps evenly */}
            <p>
              แนะนำให้ตั้งสายกีตาร์ให้ตรงตามมาตรฐานก่อนเริ่มฝึก โดยสามารถ
              <b className="pc-guide-hl">กดปุ่ม ＋ มุมขวาล่าง แล้วเลือก <span className="pc-nowrap">&quot;ตั้งสายกีตาร์&quot;</span></b> หรือ
              <b className="pc-guide-hl">ดาวน์โหลดแอป Guitar Tuner บนโทรศัพท์มือถือ</b>{' '}
              เพื่อช่วยตรวจสอบและปรับเสียงสายกีตาร์ให้ถูกต้องได้ง่ายขึ้น
            </p>
          </li>
        </ol>
      </div>
    </dialog>
  );
}
