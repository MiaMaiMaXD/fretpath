'use client';

import { useEffect, useRef } from 'react';

/** Which tempo is for what (beginner guidance, 2026-12-06). `max` bounds the band a BPM is highlighted in. */
export const TEMPO_GUIDE = [
  { bpm: 60, max: 70, name: 'ช้า', fits: 'เพิ่งเริ่ม หรือเพิ่งเรียนคอร์ดใหม่', drill: 'ดีดลง 1 ครั้งต่อ 1 จังหวะ เปลี่ยนคอร์ดทุก 4 จังหวะ' },
  { bpm: 80, max: 90, name: 'ฝึกเปลี่ยนคอร์ด', fits: 'เปลี่ยนคอร์ดได้แล้ว แต่ยังไม่ลื่น', drill: 'เปลี่ยนคอร์ด เช่น C → Am → G ให้ทันจังหวะที่ 1' },
  { bpm: 100, max: 110, name: 'ปานกลาง', fits: 'ดีดลงคล่องแล้ว', drill: 'ดีดลง-ขึ้น (ลง ขึ้น ลง ขึ้น) และเพลงช้า ๆ ง่าย ๆ' },
  { bpm: 120, max: Infinity, name: 'เพลงเร็ว', fits: 'ทำที่ 100 ได้สะอาดแล้ว', drill: 'เล่นเพลงจริงที่จังหวะเร็ว' },
] as const;

/** The guide row the current BPM falls in. */
export function tempoBand(bpm: number): number {
  return (TEMPO_GUIDE.find((t) => bpm <= t.max) ?? TEMPO_GUIDE[TEMPO_GUIDE.length - 1]).bpm;
}

/**
 * The metronome's "i" help: what a metronome is, how to read the box, which tempo suits which drill
 * (the row for the current BPM is highlighted, each row can set its tempo) and practice tips.
 * A native modal <dialog>: focus trap, Escape; a click on the backdrop closes it too.
 */
export function MetronomeInfo({ bpm, step, onPick, onClose }: { bpm: number; step: number; onPick: (bpm: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      closeRef.current?.focus();
    }
  }, []);

  const band = tempoBand(bpm);

  return (
    <dialog
      ref={ref}
      className="metro-info"
      aria-labelledby="metro-info-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close(); // the backdrop
      }}
    >
      <div className="mi-head">
        <h2 id="metro-info-title">วิธีใช้เมโทรนอม</h2>
        <button ref={closeRef} type="button" className="mi-close" aria-label="ปิด" onClick={() => ref.current?.close()}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <section aria-labelledby="mi-what">
        <h3 id="mi-what">เมโทรนอมคืออะไร</h3>
        <p>เสียง “ติ๊ก” ที่ดังสม่ำเสมอ ช่วยให้ดีดตรงจังหวะ ไม่เร็วขึ้นหรือช้าลงเอง</p>
        <p>
          <b>BPM</b> = จำนวนครั้งที่เคาะใน 1 นาที ตัวเลขยิ่งมาก ยิ่งเร็ว
        </p>
      </section>

      <section aria-labelledby="mi-read">
        <h3 id="mi-read">อ่านหน้าจอยังไง</h3>
        <ul>
          <li>4 ช่องสี่เหลี่ยม = 1 ห้อง มี 4 จังหวะ</li>
          <li>ช่องแรกสีส้ม = จังหวะที่ 1 เสียงหนักกว่า ใช้นับ “1-2-3-4”</li>
          <li>ปุ่ม − / + ปรับทีละ {step} BPM</li>
        </ul>
      </section>

      <section aria-labelledby="mi-which">
        <h3 id="mi-which">ความเร็วไหน ฝึกอะไร</h3>
        <p className="mi-now">
          ตอนนี้ตั้งไว้ <b>{bpm} BPM</b>
        </p>
        <ul className="mi-tempos">
          {TEMPO_GUIDE.map((t) => {
            const current = t.bpm === band;
            return (
              <li key={t.bpm} className={current ? 'current' : undefined} aria-current={current ? 'true' : undefined}>
                <span className="mi-bpm">
                  <b>{t.bpm}</b> {t.name}
                </span>
                <span className="mi-text">
                  <span className="mi-fits">เหมาะกับ: {t.fits}</span>
                  <span>ฝึก: {t.drill}</span>
                </span>
                <button type="button" className="mi-use" aria-label={`ใช้ความเร็ว ${t.bpm} BPM`} disabled={bpm === t.bpm} onClick={() => onPick(t.bpm)}>
                  {bpm === t.bpm ? 'ใช้อยู่' : 'ใช้ความเร็วนี้'}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="mi-tips">
        <h3 id="mi-tips">เคล็ดลับการซ้อม</h3>
        <ul>
          <li>เริ่มช้าไว้ก่อน ดีดช้าแต่ถูก ดีกว่าดีดเร็วแต่ผิด</li>
          <li>เล่นถูกติดกัน 3 รอบแล้ว ค่อยเพิ่มทีละ {step} BPM (กด +)</li>
          <li>ถ้าผิดบ่อย ลดลงมา 5–10 BPM ไม่ใช่เรื่องผิด</li>
        </ul>
      </section>
    </dialog>
  );
}
