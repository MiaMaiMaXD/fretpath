import { test, expect, MEMBER_STATE } from '../fixtures';
import { buildAnswers, lessonIdBySlug } from '../utils/quiz';
import { LessonPage } from '../pages/LessonPage';

const STRING_NAMES = ['สาย 6 (E)', 'สาย 5 (A)', 'สาย 4 (D)', 'สาย 3 (G)', 'สาย 2 (B)', 'สาย 1 (E)'];

test.describe('shared member', () => {
  test.use({ storageState: MEMBER_STATE });

  test('TC-LSN-04 a lesson without example chords shows no open-string player (removed 2026-12-20) @regression', async ({ page }) => {
    await new LessonPage(page).goto('guitar-anatomy-tuning');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('ฟังเสียงสายเปล่า')).toHaveCount(0);
    for (const name of STRING_NAMES) await expect(page.getByRole('button', { name })).toHaveCount(0);
  });

  test('TC-LSN-05 a browser without Web Audio still opens the lesson without crashing @regression', async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as any).AudioContext; // eslint-disable-line @typescript-eslint/no-explicit-any
      delete (window as any).webkitAudioContext; // eslint-disable-line @typescript-eslint/no-explicit-any
    });
    await new LessonPage(page).goto('guitar-anatomy-tuning');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'ถัดไป' })).toBeEnabled();
  });
});

test('TC-LSN-06 chord lab shows fingering diagram for chosen chord @regression', async ({
  memberPage,
  memberDb,
  adminDb,
}) => {
  // first-chords is lesson 3: pass the two lessons before it
  for (const slug of ['guitar-anatomy-tuning', 'read-tab-chord-charts']) {
    const id = await lessonIdBySlug(adminDb, slug);
    const res = await memberDb.rpc('submit_quiz', { p_lesson_id: id, p_answers: await buildAnswers(adminDb, id, 5) });
    expect(res.error).toBeNull();
  }
  await new LessonPage(memberPage).goto('first-chords');
  await memberPage.getByRole('button', { name: 'Am', exact: true }).click();
  await expect(memberPage.getByRole('img', { name: 'คอร์ด Am' })).toBeVisible();
  await expect(memberPage.getByRole('button', { name: 'ฟังเสียง' })).toBeVisible();
});
