import { randomUUID } from 'node:crypto';
import { test, expect } from '../fixtures';
import { LoginPage } from '../pages/LoginPage';
import { createCompleteLesson, createCourse, deleteCourse } from '../utils/adminCourse';
import { adminClient } from '../utils/supabaseAdmin';

// Runs in the `mic` project: Chrome's microphone plays e2e/utils/fakeMic.ts D_CHORD_WITH_MISTAKE
// (D chord, string 2 first one fret too high, then right), as in the instructor's browser tests.

test('TC-QZ-30 practical question: wrong string is named, chord passes, then the quiz can be sent @regression', async ({
  page,
  member,
}) => {
  test.setTimeout(90_000);
  const db = adminClient();
  const courseId = await createCourse();
  try {
    const slug = `qa-${randomUUID().slice(0, 8)}`;
    const lessonId = await createCompleteLesson(courseId, slug, 'บทดีดคอร์ด D', true);
    const pq = await db
      .from('quiz_questions')
      .insert({ lesson_id: lessonId, prompt: 'ดีดคอร์ด D', kind: 'practical', practical_chords: ['D'], sort_order: 2 })
      .select('id')
      .single();
    if (pq.error) throw new Error(pq.error.message);
    // this member learns only the test course
    await db.from('enrollments').delete().eq('user_id', member.id);
    const en = await db.from('enrollments').insert({ user_id: member.id, course_id: courseId });
    if (en.error) throw new Error(en.error.message);
    const pr = await db.from('lesson_progress').upsert({ user_id: member.id, lesson_id: lessonId, status: 'unlocked' });
    if (pr.error) throw new Error(pr.error.message);

    const login = new LoginPage(page);
    await login.goto();
    await login.login(member.email, member.password);
    await page.waitForURL(/\/dashboard/);

    await page.goto(`/lessons/${slug}/quiz`);
    await page.getByRole('radiogroup', { name: 'ข้อ 1', exact: true }).getByRole('radio', { name: 'ถูก' }).check();

    // the answers cannot be sent before the chord has passed
    // while answering the chip counts the choice questions only; the practical part has its own chip
    await expect(page.getByTestId('quiz-points')).toHaveText('คะแนน: 0/1');
    // ส่งคำตอบ always works: with the practical part unfinished it is marked and nothing is sent (2026-12-21)
    const mark = page.getByText('ยังไม่ผ่านข้อปฏิบัติ');
    await expect(mark).toHaveCount(0);
    await page.getByRole('button', { name: 'ส่งคำตอบ' }).click();
    await expect(mark).toBeVisible();
    await expect(page.getByTestId('quiz-score')).toHaveCount(0);
    await expect(page.getByTestId('pc-count')).toHaveText('คะแนน: 0/1');

    // a wrong string shakes: count the shakes per string
    await page.evaluate(() => {
      const w = window as unknown as { shakes: string[] };
      w.shakes = [];
      document.addEventListener('animationstart', (e) => {
        if (e.animationName === 'pc-string-shake') w.shakes.push((e.target as Element).closest('li')?.getAttribute('data-testid') ?? '');
      });
    });
    await page.getByTestId('pc-start').click();
    await expect(mark).toHaveCount(0); // any click clears the red mark
    await expect(page.getByTestId('pc-live')).toBeVisible(); // green dot while listening
    await expect(page.getByTestId('pc-string-6')).toHaveAttribute('data-state', 'muted');
    // D#4 on string 2 is caught and named
    await expect(page.getByTestId('pc-string-2')).toHaveAttribute('data-state', 'bad', { timeout: 20_000 });
    await expect(page.getByTestId('pc-msg')).toContainText('สาย 2: ได้ยินเสียง D#4 แต่ควรเป็น D4');
    // the shake starts on the next frame after the string turns red
    await expect.poll(async () => new Set(await page.evaluate(() => (window as unknown as { shakes: string[] }).shakes))).toEqual(new Set(['pc-string-2']));
    // then D4 and F#4 complete the chord
    await expect(page.getByTestId('pc-msg')).toHaveText('ถูกต้อง! ผ่านครบทุกคอร์ดแล้ว', { timeout: 20_000 });
    for (const s of [4, 3, 2, 1]) await expect(page.getByTestId(`pc-string-${s}`)).toHaveAttribute('data-state', 'ok');
    // no "ผ่าน" button any more: the message itself is the finish
    await expect(page.getByRole('button', { name: 'ผ่าน', exact: true })).toHaveCount(0);
    await expect(page.getByTestId('pc-count')).toHaveText('คะแนน: 1/1');
    await expect(mark).toHaveCount(0);
    await expect(page.getByTestId('pc-live')).toHaveCount(0); // the microphone is released, the dot goes
    await expect(page.getByTestId('quiz-points')).toHaveText('คะแนน: 0/1');

    await page.getByRole('button', { name: 'ส่งคำตอบ' }).click();
    await expect(page.getByTestId('quiz-score')).toHaveText('100%');
    // the result counts every point: 1 choice + 1 chord (D) = 2/2, and shows the practical part
    await expect(page.getByTestId('quiz-points')).toHaveText('คะแนน: 2/2');
    await expect(page.getByTestId('practical-result')).toContainText('ให้ดีดคอร์ดทีละสาย D');
    await expect(page.getByTestId('practical-result')).toContainText('ผ่าน 1/1');
    const attempts = await db.from('quiz_attempts').select('id').eq('user_id', member.id).eq('lesson_id', lessonId);
    expect(attempts.data).toHaveLength(1);
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-QZ-31 "ปรับความไวอัตโนมัติ": 5 s countdown, 5 s of listening, then the sensitivity is set automatically @regression', async ({ page, member }) => {
  test.setTimeout(90_000);
  const db = adminClient();
  const courseId = await createCourse();
  try {
    const slug = `qa-${randomUUID().slice(0, 8)}`;
    const lessonId = await createCompleteLesson(courseId, slug, 'บทวัดเสียง', true);
    const pq = await db
      .from('quiz_questions')
      .insert({ lesson_id: lessonId, prompt: 'ดีดคอร์ด D', kind: 'practical', practical_chords: ['D'], sort_order: 2 })
      .select('id')
      .single();
    if (pq.error) throw new Error(pq.error.message);
    await db.from('enrollments').delete().eq('user_id', member.id);
    const en = await db.from('enrollments').insert({ user_id: member.id, course_id: courseId });
    if (en.error) throw new Error(en.error.message);
    const pr = await db.from('lesson_progress').upsert({ user_id: member.id, lesson_id: lessonId, status: 'unlocked' });
    if (pr.error) throw new Error(pr.error.message);

    const login = new LoginPage(page);
    await login.goto();
    await login.login(member.email, member.password);
    await page.waitForURL(/\/dashboard/);
    await page.goto(`/lessons/${slug}/quiz`);

    await expect(page.getByTestId('pc-measure')).toHaveText('ปรับความไวอัตโนมัติ');
    await page.getByTestId('pc-measure').click();
    const calib = page.getByTestId('pc-calib');
    await expect(calib).toContainText('กรุณางดส่งเสียงและอยู่ในที่เงียบ');
    await expect(page.getByRole('button', { name: /ยกเลิกการปรับความไวอัตโนมัติ/ })).toHaveText(/^\(\d\)$/);
    // the start button waits while the room is measured
    await expect(page.getByTestId('pc-start')).toBeDisabled();
    await expect(calib).toContainText('กำลังวัดเสียงรบกวน', { timeout: 8_000 });
    await expect(page.getByRole('button', { name: 'หยุด', exact: true })).toBeVisible();
    await expect(calib).toContainText('ปรับความไวให้อัตโนมัติแล้ว', { timeout: 10_000 });
    const gate = await page.locator('#pc-gate').inputValue();
    await expect(page.getByText(`ความไวไมค์ (เกณฑ์เสียง ${gate} dB)`)).toBeVisible();
    await expect(calib).toContainText(`เกณฑ์ ${gate} dB`);
    await expect(page.getByTestId('pc-start')).toBeEnabled();
    // the result message can be closed
    await page.getByRole('button', { name: 'ปิดข้อความ' }).click();
    await expect(calib).toHaveCount(0);
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-QZ-32 after a passed chord: no auto move; "ต่อไป" and "ลองอีกครั้ง" show, and retry keeps the pass counted @regression', async ({ page, member }) => {
  test.setTimeout(90_000);
  const db = adminClient();
  const courseId = await createCourse();
  try {
    const slug = `qa-${randomUUID().slice(0, 8)}`;
    const lessonId = await createCompleteLesson(courseId, slug, 'บทดีดคอร์ดสองรอบ', true);
    const pq = await db
      .from('quiz_questions')
      .insert({ lesson_id: lessonId, prompt: 'ดีดคอร์ด D สองครั้ง', kind: 'practical', practical_chords: ['D', 'D'], sort_order: 2 })
      .select('id')
      .single();
    if (pq.error) throw new Error(pq.error.message);
    await db.from('enrollments').delete().eq('user_id', member.id);
    const en = await db.from('enrollments').insert({ user_id: member.id, course_id: courseId });
    if (en.error) throw new Error(en.error.message);
    const pr = await db.from('lesson_progress').upsert({ user_id: member.id, lesson_id: lessonId, status: 'unlocked' });
    if (pr.error) throw new Error(pr.error.message);

    const login = new LoginPage(page);
    await login.goto();
    await login.login(member.email, member.password);
    await page.waitForURL(/\/dashboard/);
    await page.goto(`/lessons/${slug}/quiz`);

    await page.getByTestId('pc-start').click();
    // the first chord passes: no automatic move, two buttons instead
    await expect(page.getByTestId('pc-next')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('pc-retry')).toBeVisible();
    await expect(page.getByTestId('pc-count')).toHaveText('คะแนน: 1/2');
    await expect(page.getByTestId('pc-msg')).toHaveText('ถูกต้อง! คอร์ด D ผ่านแล้ว');

    // ลองอีกครั้ง: the same chord starts over, the pass still counts
    await page.getByTestId('pc-retry').click();
    await expect(page.getByTestId('pc-next')).toHaveCount(0);
    await expect(page.getByTestId('pc-string-1')).not.toHaveAttribute('data-state', 'ok');
    await expect(page.getByTestId('pc-count')).toHaveText('คะแนน: 1/2');
    await expect(page.getByTestId('pc-stop')).toBeVisible();
  } finally {
    await deleteCourse(courseId);
  }
});

test.describe('tools button', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('TC-PRC-20 the + button opens a metronome (BPM pill while it clicks) and a tuner that hears the guitar @regression', async ({ memberPage: page }) => {
    await page.goto('/path');
    const fab = page.getByTestId('tools-fab');
    // the + breathes and the bubbles fly out on springs: wait until a bubble is fully shown, then click it
    const pick = async (name: string) => {
      const bubble = page.getByRole('button', { name, exact: true });
      // in dev the button can be rebuilt once right after the page loads, so a very early click may land on the old one
      await expect(async () => {
        if ((await fab.getAttribute('aria-expanded')) !== 'true') await fab.click({ force: true });
        await expect(bubble).toHaveCSS('opacity', '1', { timeout: 1500 });
      }).toPass({ timeout: 10_000 });
      await page.waitForTimeout(300); // let it settle at its place
      await bubble.click({ force: true });
    };
    await pick('เมโทรนอม');
    const metro = page.getByTestId('tool-metronome');
    await expect(metro).toBeVisible();
    await metro.getByRole('button', { name: 'เพิ่ม 5 BPM' }).click();
    await expect(metro.getByTestId('tool-bpm')).toHaveText('85');
    await metro.getByRole('radio', { name: '3/4' }).click();
    await expect(metro.getByTestId('tool-beats')).toHaveAttribute('aria-label', '3 จังหวะต่อห้อง');
    await metro.getByRole('radio', { name: '6/8' }).click();
    await expect(metro.getByRole('radio', { name: '6/8' })).toHaveAttribute('aria-checked', 'true');
    await expect(metro.getByTestId('tool-beats').locator('i')).toHaveCount(6);
    await expect(metro.getByTestId('tool-beats').locator('i.acc')).toHaveCount(2);
    await metro.getByRole('button', { name: 'เริ่มเคาะ' }).click();
    await expect(metro.getByRole('button', { name: 'หยุด', exact: true })).toBeVisible();
    // the ⓘ opens "ข้อควรรู้ของเมโทรนอม"; Escape closes only the guide
    await metro.getByRole('button', { name: 'ข้อควรรู้ของเมโทรนอม' }).click();
    await expect(page.getByRole('dialog', { name: 'ข้อควรรู้ของเมโทรนอม' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'ข้อควรรู้ของเมโทรนอม' })).toHaveCount(0);
    await expect(metro).toBeVisible();
    await metro.getByRole('button', { name: 'ปิดเมโทรนอม' }).click();
    await expect(fab).toHaveClass(/has-pill/);
    await expect(fab).toContainText('85 BPM');

    // the tuner stops the metronome (its clicks would reach the microphone) and finds the D string of the fake guitar
    await pick('ตั้งสายกีตาร์');
    const tuner = page.getByTestId('tool-tuner');
    await expect(tuner).toBeVisible();
    await expect(fab).not.toHaveClass(/has-pill/); // back to the +: the metronome stopped
    await expect(tuner.getByRole('switch', { name: 'ฟังอัตโนมัติ' })).toHaveAttribute('aria-checked', 'true');
    await expect(tuner.getByTestId('tuner-status')).toHaveText('ตรงแล้ว!', { timeout: 20_000 });
    await expect(tuner.getByRole('button', { name: 'สาย 4 (D) ตรงแล้ว' })).toBeVisible();
    await expect(tuner.getByTestId('tuner-heard')).toHaveText(/^ได้ยิน [\d.]+ Hz$/); // no cents, no target while listening on its own
    // picking a string turns ฟังอัตโนมัติ off and measures against that string
    await tuner.getByRole('button', { name: 'สาย 1 (e)' }).click();
    await expect(tuner.getByRole('switch', { name: 'ฟังอัตโนมัติ' })).toHaveAttribute('aria-checked', 'false');
    await expect(tuner.getByRole('button', { name: 'สาย 1 (e)' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tuner.getByTestId('tuner-note')).toHaveText('E4');
    await expect(tuner.getByTestId('tuner-heard')).toHaveText(/(^ได้ยิน [\d.]+ Hz · )?เป้าหมาย 330 Hz$/);
    // the × on the + closes the panel
    await fab.click({ force: true });
    await expect(tuner).toHaveCount(0);
  });
});

test('TC-PRC-21 the + button is not on admin pages @regression', async ({ adminPage }) => {
  await adminPage.goto('/admin/lessons');
  await expect(adminPage.getByRole('heading', { name: 'จัดการบทเรียน' })).toBeVisible();
  await expect(adminPage.getByTestId('tools-fab')).toHaveCount(0);
  await adminPage.goto('/dashboard');
  await expect(adminPage.getByTestId('tools-fab')).toBeVisible();
});
