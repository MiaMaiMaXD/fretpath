"use client";

import { useEffect, useRef } from "react";

/** Which tempo is for what (the user's "คู่มือการใช้เมโทรนอม" design, 2026-12-07). */
export const TEMPO_GUIDE = [
  {
    bpm: 60,
    name: "ช้า",
    text: "เหมาะสำหรับผู้เริ่มต้นฝึกจับจังหวะ ฝึกวางนิ้วจับคอร์ด\nและฝึกเปลี่ยนคอร์ดอย่างช้า ๆ",
  },
  {
    bpm: 80,
    name: "ปานกลาง",
    text: "เหมาะสำหรับฝึกตีคอร์ดเบื้องต้น ฝึกจังหวะขึ้น-ลง และฝึกเปลี่ยนคอร์ดให้ต่อเนื่อง",
  },
  {
    bpm: 100,
    name: "ค่อนข้างเร็ว",
    text: "เหมาะสำหรับฝึกตีคอร์ดให้คล่องขึ้น ฝึกความแม่นยำ และรักษาจังหวะขณะเล่น",
  },
  {
    bpm: 120,
    name: "เร็ว",
    text: "เหมาะสำหรับผู้ที่เริ่มเล่นได้คล่องแล้ว\nต้องการฝึกตีคอร์ดและเล่นเพลงที่มีจังหวะเร็วขึ้น",
  },
] as const;

/**
 * The metronome's "i" help, "คู่มือการใช้เมโทรนอม". A native modal <dialog>: focus trap and Escape;
 * the X button and a click on the backdrop close it too.
 */
export function MetronomeInfo({
  step,
  onClose,
}: {
  step: number;
  onClose: () => void;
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
      className="metro-info"
      aria-labelledby="metro-info-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close(); // the backdrop
      }}
    >
      {/* the card clips to its rounded corners; only the inner body scrolls on a short screen */}
      <div className="mi-body">
        <div className="mi-head">
          <h2 id="metro-info-title">คู่มือการใช้เมโทรนอม</h2>
          <button
            ref={closeRef}
            type="button"
            className="mi-close"
            aria-label="ปิด"
            onClick={() => ref.current?.close()}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <p className="mi-intro">
          <b>เมโทรนอม (Metronome)</b> คือเครื่องมือช่วยกำหนดจังหวะในการฝึกเล่นดนตรี
          <br />
          โดยจะส่งเสียงคลิกตามความเร็วที่กำหนดเพื่อช่วยให้ผู้เรียนสามารถเล่นกีตาร์ได้
          <br />
          ตรงจังหวะและรักษาความสม่ำเสมอในการเล่น
        </p>

        <section aria-labelledby="mi-read">
          <h3 id="mi-read">อ่านหน้าจอยังไง</h3>
          <div className="mi-indent">
            <p>4 ช่องสี่เหลี่ยม = 1 ห้อง มี 4 จังหวะ</p>
            <p>ช่องแรกสีส้ม = จังหวะที่ 1 เสียงหนักกว่า ใช้นับ “1-2-3-4”</p>
            <p>ปุ่ม − / + ปรับทีละ {step} BPM</p>
          </div>
        </section>

        <section aria-labelledby="mi-which">
          <h3 id="mi-which" className="mi-accent">
            ความเร็วไหนใช้ฝึกอะไร
          </h3>
          <dl className="mi-indent mi-tempos">
            {TEMPO_GUIDE.map((t) => (
              <div key={t.bpm}>
                <dt>
                  {t.bpm} BPM – {t.name}
                </dt>
                <dd>{t.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="mi-tips" className="mi-tips">
          <h3 id="mi-tips">เคล็ดลับสำหรับผู้เริ่มต้น</h3>
          <p>
            ควรเริ่มฝึกจากความเร็วต่ำ เมื่อสามารถเล่นได้ถูกต้องและตรงจังหวะอย่างสม่ำเสมอ
            <br />
            แล้วจึงค่อย ๆ เพิ่ม BPM ขึ้น ไม่จำเป็นต้องรีบเล่นให้เร็ว
          </p>
        </section>
      </div>
    </dialog>
  );
}
