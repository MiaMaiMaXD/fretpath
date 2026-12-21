import { randomUUID } from 'node:crypto';
import { test, expect, MEMBER_STATE } from '../fixtures';
import { LessonPage } from '../pages/LessonPage';
import { createCompleteLesson, createCourse, deleteCourse } from '../utils/adminCourse';
import { SECOND_LESSON } from '../utils/course';
import { adminClient } from '../utils/supabaseAdmin';

test.use({ storageState: MEMBER_STATE });

test('TC-LSN-01 unlocked lesson renders markdown headings without HTML comments @regression', async ({ page }) => {
  const lesson = new LessonPage(page);
  await lesson.goto('guitar-anatomy-tuning');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.lv-html').getByRole('heading', { level: 2 }).first()).toBeVisible();
  await expect(page.getByText('TODO')).toHaveCount(0);
  // the lesson ends with its quiz: ถัดไป leads to the quiz intro
  await lesson.toQuizIntro();
  await expect(page.getByTestId('quiz-start')).toBeEnabled();
});

test('TC-LSN-02 lesson without video shows no broken frame @regression', async ({ page }) => {
  const lesson = new LessonPage(page);
  await lesson.goto('guitar-anatomy-tuning');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('TC-PATH-16 opening a locked lesson redirects with Thai notice @smoke @regression', async ({ page }) => {
  await page.goto(`/lessons/${SECOND_LESSON}`);
  await expect(page).toHaveURL(new RegExp(`/path\\?locked=${SECOND_LESSON}$`));
  await expect(page.getByRole('alert').and(page.locator(':not(#__next-route-announcer__)'))).toHaveText(
    'ต้องผ่านแบบทดสอบบท รู้จักส่วนประกอบของกีตาร์และการตั้งสาย ก่อน',
  );
});

test('TC-LSN-03 unknown slug shows Thai not-found page @regression', async ({ page }) => {
  await page.goto('/lessons/nope');
  await expect(page.getByText('ไม่พบหน้าที่คุณต้องการ')).toBeVisible();
});

test('TC-LSN-07 breadcrumb and ออก lead back, and the lesson reopens where it was left @regression', async ({ page }) => {
  const lesson = new LessonPage(page);
  const crumb = page.getByRole('navigation', { name: 'ตำแหน่งในเว็บ' });
  await lesson.goto('guitar-anatomy-tuning');
  await expect(crumb.locator('[aria-current="page"]')).toHaveText(/^บทที่ 1: /);
  // the first page ends with ออก instead of กลับ (later pages: TC-LSN-08)
  await expect(page.getByRole('button', { name: 'กลับ', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'ออก', exact: true }).click();
  await expect(page).toHaveURL(/\/path$/);
  // on the quiz step the lesson's name goes back to its first page
  await lesson.goto('guitar-anatomy-tuning');
  await lesson.toQuizIntro();
  await expect(crumb.locator('[aria-current="page"]')).toHaveText('แบบทดสอบ');
  await crumb.getByRole('button', { name: /^บทที่ 1: / }).click();
  await expect(page.getByText(/^หน้า 1\/\d+$/)).toBeVisible();
  // leaving through the breadcrumb remembers the page too
  await lesson.toQuizIntro();
  await crumb.getByRole('link', { name: 'เส้นทางการเรียน' }).click();
  await expect(page).toHaveURL(/\/path$/);
  await lesson.goto('guitar-anatomy-tuning');
  await expect(page.getByTestId('quiz-start')).toBeVisible();
});

test.describe('own member', () => {
  // memberPage signs in by itself, so it must not start with the shared member's session
  test.use({ storageState: { cookies: [], origins: [] } });

  test('TC-LSN-08 only the first page has ออก; later pages have กลับ to the page before @regression', async ({ memberPage, member }) => {
    const db = adminClient();
    const courseId = await createCourse();
    try {
      const slug = `qa-${randomUUID().slice(0, 8)}`;
      const lessonId = await createCompleteLesson(courseId, slug, 'บทหลายหน้า', true);
      // text, quiz (from the helper) and one more text page after them
      const extra = await db
        .from('lesson_pages')
        .insert({ lesson_id: lessonId, kind: 'text', title: 'หน้าท้าย', body_html: '<p>ท้ายบท</p>', sort_order: 9 });
      expect(extra.error).toBeNull();
      await db.from('enrollments').delete().eq('user_id', member.id);
      await db.from('enrollments').insert({ user_id: member.id, course_id: courseId });
      await db.from('lesson_progress').upsert({ user_id: member.id, lesson_id: lessonId, status: 'unlocked' });
      await memberPage.goto(`/lessons/${slug}`);
      const exit = memberPage.getByRole('button', { name: 'ออก', exact: true });
      const back = memberPage.getByRole('button', { name: 'กลับ', exact: true });
      await expect(memberPage.getByText('หน้า 1/3')).toBeVisible();
      await expect(exit).toBeVisible();
      await expect(back).toHaveCount(0);
      await memberPage.getByRole('button', { name: /หน้าท้าย/ }).click();
      await expect(memberPage.getByText('หน้า 3/3')).toBeVisible();
      await expect(exit).toHaveCount(0);
      await back.click();
      await expect(memberPage.getByText('หน้า 2/3')).toBeVisible();
    } finally {
      await deleteCourse(courseId);
    }
  });
});
