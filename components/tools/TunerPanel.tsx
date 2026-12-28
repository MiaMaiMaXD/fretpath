"use client";

import { useEffect, useRef, useState } from "react";
import { detectPitch, hzToMidi, midiName } from "@/lib/audio/detect";
import { getAudioContext } from "@/lib/audio/strings";
import { playTunedCue, TUNED_MUTE_MS } from "@/lib/audio/cues";
import { Switch } from "./Switch";
import { ToolPanel, TUNER_ICON } from "./ToolPanel";

/** Standard tuning, thick to thin; `name` is how the string is labelled (thin E written small, design 2026-12-28). */
const STRINGS = [
  { string: 6, note: "E", octave: 2, name: "E", hz: 82.41 },
  { string: 5, note: "A", octave: 2, name: "A", hz: 110.0 },
  { string: 4, note: "D", octave: 3, name: "D", hz: 146.83 },
  { string: 3, note: "G", octave: 3, name: "G", hz: 196.0 },
  { string: 2, note: "B", octave: 3, name: "B", hz: 246.94 },
  { string: 1, note: "E", octave: 4, name: "e", hz: 329.63 },
] as const;

/** Within this many cents counts as in tune. */
const IN_TUNE = 5;
/** a string must stay in tune this long before it counts ("ค้างเสียงไว้" → "ตรงแล้ว!", 2026-12-28) */
const HOLD_MS = 500;
/** Further than this from every open string: not an open string, so the tuner names the note it hears instead. */
const FAR = 100;
const FFT = 4096;
/** quieter than this (RMS) is treated as silence */
const GATE = 0.008;

const AUDIO: MediaStreamConstraints = {
  // the browser's voice processing would bend the guitar's pitch: switch it off
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
};

type Reading = {
  index: number;
  hz: number;
  cents: number;
  held: boolean;
} | null;

const cents = (hz: number, target: number) => 1200 * Math.log2(hz / target);
/** In auto mode the string whose open note is closest (in cents) to what is heard. */
function nearest(hz: number): number {
  let best = 0;
  STRINGS.forEach((s, i) => {
    if (Math.abs(cents(hz, s.hz)) < Math.abs(cents(hz, STRINGS[best].hz)))
      best = i;
  });
  return best;
}

/**
 * Guitar tuner (2026-12-24): listens through the microphone, finds the pitch with the same detector as the practical
 * quiz (YIN), and shows how far the string is from standard tuning. "ฟังอัตโนมัติ" picks the closest string;
 * "เลือกสายเอง" always measures against the chosen one.
 */
export function TunerPanel({
  onClose,
  onOpen,
}: {
  onClose: () => void;
  onOpen: () => void;
}) {
  // "ฟังอัตโนมัติ" finds the closest string; picking a string turns it off and measures against that string
  // (design "Tools", 2026-12-28). With it off and no string picked, the closest string is still used.
  const [auto, setAuto] = useState(true);
  const [picked, setPicked] = useState<number | null>(null);
  const [reading, setReading] = useState<Reading>(null);
  // strings tuned during this visit turn green, as on the first tuner (2026-12-24)
  const [done, setDone] = useState<Set<number>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const pickedRef = useRef<number | null>(null);
  useEffect(() => {
    pickedRef.current = auto ? null : picked;
  }, [auto, picked]);

  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current();
  }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let timer: number | null = null;
    let cancelled = false;
    const recent: number[] = [];
    // the bell rings once when a string comes in tune; it rings again only after the string has drifted off or changed
    let rung: number | null = null;
    let mutedUntil = 0;
    let inSince: number | null = null;
    let inIndex = -1;
    (async () => {
      const ctx = getAudioContext();
      if (!ctx || !navigator.mediaDevices?.getUserMedia) {
        setError("เบราว์เซอร์นี้ใช้ไมโครโฟนไม่ได้ (ต้องเปิดเว็บผ่าน https)");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia(AUDIO);
      } catch {
        setError("ใช้ไมโครโฟนไม่ได้ กด “อนุญาต” ให้เว็บใช้ไมค์ แล้วเปิดจูนเนอร์ใหม่");
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = FFT;
      source.connect(analyser);
      setListening(true);
      const buf = new Float32Array(FFT);
      timer = window.setInterval(() => {
        if (performance.now() < mutedUntil) return; // the bell is still ringing
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        if (Math.sqrt(sum / buf.length) < GATE) {
          recent.length = 0;
          return; // silence: keep showing the last reading
        }
        const p = detectPitch(buf, ctx.sampleRate);
        if (!p || p.clarity < 0.85 || p.hz < 70 || p.hz > 420) return;
        // the median of the last few readings keeps the needle from jumping
        recent.push(p.hz);
        if (recent.length > 5) recent.shift();
        const hz = [...recent].sort((a, b) => a - b)[
          Math.floor(recent.length / 2)
        ];
        const index = pickedRef.current ?? nearest(hz);
        const c = cents(hz, STRINGS[index].hz);
        const now = performance.now();
        const inTune = Math.abs(c) <= IN_TUNE;
        if (!inTune) inSince = null;
        else if (inSince === null || inIndex !== index) inSince = now;
        inIndex = index;
        const held = inTune && now - inSince! >= HOLD_MS;
        setReading({ index, hz, cents: c, held });
        if (held) {
          setDone((d) => (d.has(index) ? d : new Set(d).add(index)));
          if (rung !== index) {
            rung = index;
            playTunedCue(ctx);
            mutedUntil = now + TUNED_MUTE_MS;
            recent.length = 0;
          }
        } else if (rung !== index || Math.abs(c) > IN_TUNE * 2) rung = null;
      }, 80);
    })();
    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      source?.disconnect();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const choosing = !auto && picked !== null;
  // a note far from every open string (a fretted note, a voice…) is named as heard, with the needle at rest
  const far = Boolean(reading) && !choosing && Math.abs(reading!.cents) > FAR;
  const heard = reading ? midiName(Math.round(hzToMidi(reading.hz))) : "";
  const target = STRINGS[choosing ? picked! : (reading?.index ?? 1)];
  // the first tuner's read-outs (2026-12-24), in the new look: what is heard, and what to do
  // the words follow the reference tuner (Play a note / Tune higher / Tune lower / Hold the note / You're in tune!), in Thai
  const status = !reading
    ? {
        cls: "",
        icon: "wait" as const,
        text: listening ? "ดีดสายได้เลย" : "กำลังเปิดไมโครโฟน…",
      }
    : far
      ? { cls: "", icon: "wait" as const, text: "ดีดสายได้เลย" }
      : reading.held
        ? { cls: "ok", icon: "ok" as const, text: "ตรงแล้ว!" }
        : Math.abs(reading.cents) <= IN_TUNE
          ? { cls: "hold", icon: "wait" as const, text: "ค้างเสียงไว้" }
          : reading.cents < 0
            ? { cls: "off", icon: "up" as const, text: "ขันให้สูงขึ้น" }
            : { cls: "off", icon: "down" as const, text: "คลายให้ต่ำลง" };

  return (
    <ToolPanel
      title="จูนเนอร์"
      icon={TUNER_ICON}
      onClose={onClose}
      testId="tool-tuner"
      guide={{ title: "ข้อควรรู้ของจูนเนอร์", cards: <TunerGuideCards /> }}
      // ฟังอัตโนมัติ: a spring toggle switch in the top right, before the ✕ (2026-12-28)
      headExtra={
        <label className="tn-auto">
          <span>ฟังอัตโนมัติ</span>
          <Switch
            checked={auto}
            label="ฟังอัตโนมัติ"
            testId="tuner-auto"
            onChange={(on) => {
              setAuto(on);
              setPicked(null);
              setReading(null);
            }}
          />
        </label>
      }
      // while the microphone listens, a green live dot takes the place of the tuner icon (2026-12-28)
      iconNode={
        listening ? (
          <span
            className="tn-live"
            role="img"
            aria-label="กำลังฟังจากไมโครโฟน"
            data-testid="tuner-live"
          />
        ) : undefined
      }
    >
      {/* order from the design 2026-12-28: note name → status icon → what to do → gauge → Hz → strings */}
      <p className={`tn-note ${status.cls}`} data-testid="tuner-note">
        {far ? (
          <b>
            {heard.replace(/-?\d+$/, "")}
            <sub>{heard.match(/-?\d+$/)?.[0]}</sub>
          </b>
        ) : (
          <b>
            {target.note}
            <sub>{target.octave}</sub>
          </b>
        )}
      </p>
      <StatusIcon kind={status.icon} />
      <p
        className={`tn-status ${status.cls}`}
        role="status"
        data-testid="tuner-status"
      >
        {status.text}
      </p>
      <Meter cents={reading && !far ? reading.cents : null} />
      <p className="tn-heard" data-testid="tuner-heard">
        {/* only what was heard; the target too once a string is picked by hand (2026-12-28) */}
        {[
          reading ? `ได้ยิน ${reading.hz.toFixed(1)} Hz` : "",
          choosing ? `เป้าหมาย ${Math.round(target.hz)} Hz` : "",
        ]
          .filter(Boolean)
          .join(" · ") || "\u00a0"}
      </p>
      <div className="tn-strings" role="group" aria-label="เลือกสาย">
        {STRINGS.map((st, i) => (
          <button
            key={st.string}
            type="button"
            // on = the string picked by hand (filled amber); now = the string heard in ฟังอัตโนมัติ (amber frame, as on the first tuner)
            className={`${choosing && picked === i ? "on" : ""} ${!choosing && !far && reading?.index === i ? "now" : ""} ${done.has(i) ? "done" : ""}`}
            aria-pressed={choosing && picked === i}
            aria-label={`สาย ${st.string} (${st.name})${done.has(i) ? " ตรงแล้ว" : ""}`}
            onClick={() => {
              setAuto(false);
              setPicked(i);
              setReading(null);
            }}
          >
            <b>{st.name}</b>
            <small>สาย {st.string}</small>
          </button>
        ))}
      </div>
      {error ? (
        <p className="tool-note err" role="alert">
          {error}
        </p>
      ) : null}
    </ToolPanel>
  );
}

/**
 * The cents meter (design "Tunner Card", 2026-12-28): 11 white bars, tallest in the middle, one bar = 10 cents, and a
 * line that moves with the pitch. Green when in tune, yellow within 3 bars of the middle, red further out.
 */
const METER_H = [20, 30, 40, 58, 80, 120, 80, 58, 40, 30, 20];
function Meter({ cents }: { cents: number | null }) {
  // in tune, the line sits right on the middle bar (2026-12-28): green is only ever seen there
  const c = cents === null || Math.abs(cents) <= IN_TUNE ? 0 : Math.max(-50, Math.min(50, cents));
  const colour =
    cents === null
      ? ""
      : Math.abs(cents) <= IN_TUNE
        ? "#10b981"
        : Math.abs(cents) <= 30
          ? "#f59e0b"
          : "#ef4444";
  return (
    <svg className="tn-meter" viewBox="0 0 360 130" aria-hidden="true">
      {METER_H.map((h, i) => (
        <line
          key={i}
          x1={30 + i * 30}
          x2={30 + i * 30}
          y1={126 - h}
          y2={126}
          stroke="#fff"
          strokeWidth="5"
          strokeLinecap="round"
        />
      ))}
      {cents === null ? null : (
        <line
          className="tn-meter-mark"
          x1="0"
          x2="0"
          y1="6"
          y2="126"
          stroke={colour}
          strokeWidth="5"
          strokeLinecap="round"
          style={{ transform: `translateX(${185 + c * 3}px)` }}
        />
      )}
    </svg>
  );
}

/** The cents dial: white arc and ticks, a green "in tune" zone at the top, a yellow needle (design "Tools", 2026-12-28). */
function Gauge({
  cents: c,
  small = false,
}: {
  cents: number;
  small?: boolean;
}) {
  return (
    <svg
      className={small ? "tg-gauge" : "tn-gauge"}
      viewBox="0 0 300 170"
      aria-hidden="true"
    >
      <path
        d="M42 160 A108 108 0 0 1 258 160"
        fill="none"
        stroke="#fff"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M136 52.9 A108 108 0 0 1 164 52.9"
        fill="none"
        stroke="#10b981"
        strokeWidth="9"
      />
      {Array.from({ length: 11 }, (_, i) => {
        const a = ((-90 + i * 18) * Math.PI) / 180;
        const r1 = i % 5 ? 86 : 78;
        return (
          <line
            key={i}
            x1={150 + Math.sin(a) * r1}
            y1={160 - Math.cos(a) * r1}
            x2={150 + Math.sin(a) * 94}
            y2={160 - Math.cos(a) * 94}
            stroke="#fff"
            strokeWidth={i % 5 ? 3 : 4}
            strokeLinecap="round"
          />
        );
      })}
      <g fill="#fff" fontSize="14" fontWeight="700" textAnchor="middle">
        <text x="18" y="164">
          -50
        </text>
        <text x="150" y="34">
          0
        </text>
        <text x="284" y="164">
          +50
        </text>
      </g>
      <g className="tn-needle" style={{ transform: `rotate(${c * 1.8}deg)` }}>
        <line
          x1="150"
          y1="160"
          x2="150"
          y2="66"
          stroke="#fbbf24"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="150" cy="160" r="13" fill="#fbbf24" />
      </g>
    </svg>
  );
}

/** "ข้อควรรู้ของจูนเนอร์" (design "Tools", 2026-12-28). */
function TunerGuideCards() {
  return (
    <>
      <li>
        <h3>ฟังเสียงอัตโนมัติ</h3>
        <div className="tg-art" aria-hidden="true">
          <span className="tg-auto">ฟังอัตโนมัติ</span>
        </div>
        <p>
          กดปุ่ม “ฟังอัตโนมัติ”
          <br />
          เพื่อให้ระบบตรวจจับเสียงกีตาร์และระบุสายที่กำลังเล่นโดยอัตโนมัติ
          <br />
          ควรดีดสายทีละเส้นและปล่อยให้เสียงดังชัดเจน
          <br />
          ถ้าเลือกสาย “ฟังอัตโนมัติ” จะหยุดทำงาน
        </p>
      </li>
      <li>
        <h3>เลือกสายกีตาร์</h3>
        <div className="tg-art tg-strings" aria-hidden="true">
          {STRINGS.map((st) => (
            <span key={st.string}>
              <b>{st.name}</b>
              <small>สาย {st.string}</small>
            </span>
          ))}
        </div>
        <p>
          สามารถเลือกสายที่ต้องการตั้งเสียงได้ด้วยตนเอง โดยเรียงจากสาย 6 ถึงสาย 1 ได้แก่ E A
          D G B e เมื่อเลือกแล้ว ระบบจะแสดงเสียงเป้าหมายของสายนั้นเพื่อใช้ในการตั้งสาย
        </p>
      </li>
      <li>
        <h3>วิธีอ่านค่ามาตรวัดเสียง</h3>
        <div className="tg-art" aria-hidden="true">
          <Gauge cents={0} small />
        </div>
        <p>สังเกตตำแหน่งเข็มบนมาตรวัดเพื่อดูความเพี้ยนของเสียง</p>
        <dl className="tg-list">
          <dt>0</dt>
          <dd>เสียงตรงตามระดับที่กำหนด</dd>
          <dt>-50</dt>
          <dd>ค่าติดลบ เสียงต่ำเกินไป ควรปรับให้ตึงขึ้น</dd>
          <dt>+50</dt>
          <dd>ค่าบวก เสียงสูงเกินไป ควรปรับให้หย่อนลง</dd>
        </dl>
        <p>ปรับจนเข็มอยู่ตรงกลางบริเวณสีเขียว แสดงว่าตั้งสายได้ตรงตามเป้าหมายแล้ว</p>
      </li>
      <li>
        <h3>ข้อควรระวังในการตั้งสาย</h3>
        <ul className="tg-bullets">
          <li>ดีดสายทีละเส้น ไม่ควรดีดหลายสายพร้อมกัน</li>
          <li>หมุนลูกบิดปรับสายทีละน้อย เพื่อป้องกันสายตึงหรือหย่อนมากเกินไป</li>
        </ul>
      </li>
    </>
  );
}

/** The small sign between the note and the words: ✓ in tune, ↑ tighten, ↓ loosen, three dots while it waits for a clear string. */
function StatusIcon({ kind }: { kind: "ok" | "up" | "down" | "wait" }) {
  if (kind === "wait")
    return (
      <p className="tn-sign wait" aria-hidden="true">
        <i />
        <i />
        <i />
      </p>
    );
  return (
    <p className={`tn-sign ${kind}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <circle
          cx="12"
          cy="12"
          r="9.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        {kind === "ok" ? (
          <path
            d="M8 12.4l2.7 2.7L16.2 9.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d={
              kind === "up"
                ? "M12 16.5v-9M8.4 11l3.6-3.6 3.6 3.6"
                : "M12 7.5v9M8.4 13l3.6 3.6 3.6-3.6"
            }
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </p>
  );
}
