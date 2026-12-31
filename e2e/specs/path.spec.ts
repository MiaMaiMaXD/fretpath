import { test, expect, MEMBER_STATE } from '../fixtures';
import { PathPage } from '../pages/PathPage';
import { COURSE_SLUGS, LESSON_COUNT, SECOND_LESSON } from '../utils/course';
import { buildAnswers, lessonIdBySlug } from '../utils/quiz';

test.use({ storageState: MEMBER_STATE });

const SLUGS = COURSE_SLUGS;

test('TC-PATH-14 new learner sees lesson 1 unlocked and others locked @smoke @regression', async ({ page }) => {
  const path = new PathPage(page);
  await path.goto();
  await expect(page.getByTestId(/^lesson-card-/)).toHaveCount(LESSON_COUNT);
  expect(await path.lessonState(SLUGS[0])).toBe('unlocked');
  for (const s of SLUGS.slice(1)) expect(await path.lessonState(s)).toBe('locked');
  await expect(path.card(SLUGS[0]).getByText('พร้อมเข้าเรียน', { exact: true })).toBeVisible();
  await expect(path.card(SLUGS[1]).getByText('ไม่พร้อมเข้าเรียน')).toBeVisible();
  await expect(path.card(SLUGS[0]).getByRole('link')).toHaveAttribute('href', `/lessons/${SLUGS[0]}`);
});

test('TC-PATH-15 locked card has no link to content @regression', async ({ page }) => {
  const path = new PathPage(page);
  await path.goto();
  await expect(path.card(SLUGS[1]).getByRole('link')).toHaveCount(0);
});

test('TC-PATH-18 locked redirect shows notice and no horizontal overflow @regression', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const path = new PathPage(page);
  await page.goto(`/path?locked=${SECOND_LESSON}`);
  await expect(path.notice()).toHaveText('ต้องผ่านแบบทดสอบบท รู้จักส่วนประกอบของกีตาร์และการตั้งสาย ก่อน');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await page.goto('/path?locked=nope');
  await expect(path.notice()).toHaveCount(0);
});

test('TC-PATH-19 neck shows 22 frets with planned lessons as coming soon, and a fret jumps to its row @regression', async ({ page }) => {
  const path = new PathPage(page);
  await path.goto();
  const neck = page.getByTestId('fret-neck');
  await expect(neck.locator('.fret')).toHaveCount(22);
  await expect(page.getByTestId('lesson-soon')).toHaveCount(22 - LESSON_COUNT);
  await expect(page.getByRole('heading', { name: 'ช่วงที่ 4 : ทั่วคอกีตาร์' })).toBeVisible();
  // Once every planned lesson is written there are no "coming soon" slots left to inspect.
  if (LESSON_COUNT < 22) {
    await expect(page.getByTestId('lesson-soon').first()).not.toContainText('ไม่พร้อมเข้าเรียน');
    await expect(page.getByTestId('lesson-soon').getByRole('link')).toHaveCount(0);
  }
  await expect(path.card(COURSE_SLUGS[LESSON_COUNT - 1])).toHaveAttribute('id', `fret-${LESSON_COUNT - 1}`);
  await expect(path.card('f-chord-first-song')).toHaveAttribute('id', 'fret-7');
  await neck.getByRole('link', { name: /^บทที่ 8:/ }).click();
  await expect(path.card('f-chord-first-song')).toBeInViewport();
  // the address stays /path (no #fret-7)
  expect(new URL(page.url()).hash).toBe('');
  expect(new URL(page.url()).pathname).toBe('/path');
});

test.describe('own member', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('TC-PATH-20 a lesson finished since the last visit gets the check motion once, the next lesson pops ready @regression', async ({ memberPage, memberDb, adminDb }) => {
    // first visit on this device: only takes note
    await memberPage.goto('/path');
    await expect(memberPage.locator('.just-done')).toHaveCount(0);
    const id = await lessonIdBySlug(adminDb, 'guitar-anatomy-tuning');
    const res = await memberDb.rpc('submit_quiz', { p_lesson_id: id, p_answers: await buildAnswers(adminDb, id, 5) });
    expect(res.error).toBeNull();
    // coming back to /path (any way, not only with ออก) plays it
    await memberPage.goto('/path');
    const row = memberPage.getByTestId('lesson-card-guitar-anatomy-tuning');
    await expect(row).toHaveClass(/just-done/);
    await expect(memberPage.getByTestId('lesson-card-read-tab-chord-charts')).toHaveClass(/just-ready/);
    await expect(row.locator('.no-check')).toHaveCount(1);
    await expect(row).not.toHaveClass(/just-done/, { timeout: 5000 });
    // and only once
    await memberPage.reload();
    await expect(memberPage.getByTestId('lesson-card-guitar-anatomy-tuning')).toBeVisible();
    await memberPage.waitForTimeout(500);
    await expect(memberPage.locator('.just-done')).toHaveCount(0);
  });
});
