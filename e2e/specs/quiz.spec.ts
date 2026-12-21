import type { Request } from '@playwright/test';
import { test, expect } from '../fixtures';
import { QuizPage } from '../pages/QuizPage';
import { PathPage } from '../pages/PathPage';
import { buildAnswers, choiceTexts, lessonIdBySlug } from '../utils/quiz';
import { COURSE_SLUGS, SECOND_LESSON } from '../utils/course';

const L1 = 'guitar-anatomy-tuning';
const LESSON_SLUGS = COURSE_SLUGS;

test('TC-QZ-19 unanswered questions are highlighted and nothing is submitted @regression', async ({
  memberPage,
  member,
  adminDb,
}) => {
  const quiz = new QuizPage(memberPage);
  const answers = await buildAnswers(adminDb, await lessonIdBySlug(adminDb, L1), 5);
  const texts = await choiceTexts(adminDb, answers);
  await quiz.goto(L1);
  await quiz.answerByText([...texts.slice(0, 4), null]);
  await quiz.submit();
  await expect(memberPage.getByText('ยังไม่ได้ตอบ 1 ข้อ (ข้อที่ 5)')).toBeVisible();
  await expect(memberPage.getByRole('radiogroup', { name: 'ข้อ 5', exact: true })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  // any click clears the red marks, also outside the question; ส่งคำตอบ brings them back
  const marks = memberPage.getByText(/^ยังไม่ได้ตอบ/);
  await memberPage.getByRole('heading', { level: 1 }).click();
  await expect(marks).toHaveCount(0);
  await expect(memberPage.locator('.lv-q.missing')).toHaveCount(0);
  await quiz.submit();
  await expect(marks).toHaveCount(2);
  await quiz.submit();
  await expect(marks).toHaveCount(2);
  const { count } = await adminDb
    .from('quiz_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', member.id);
  expect(count).toBe(0);
  await memberPage.getByRole('radiogroup', { name: 'ข้อ 5', exact: true }).getByRole('radio').first().check();
  await expect(marks).toHaveCount(0);
});

test('TC-QZ-25 failing score shows review and retry, next lesson stays locked @smoke @regression', async ({
  memberPage,
  adminDb,
}) => {
  const quiz = new QuizPage(memberPage);
  const answers = await buildAnswers(adminDb, await lessonIdBySlug(adminDb, L1), 2);
  await quiz.goto(L1);
  await quiz.answerByText(await choiceTexts(adminDb, answers));
  await quiz.submit();
  await expect(memberPage.getByTestId('quiz-score')).toHaveText('40%');
  expect(await quiz.score()).toBe(40);
  await expect(memberPage.getByText('ไม่ผ่านแบบทดสอบ', { exact: true })).toBeVisible();
  await expect(memberPage.getByRole('link', { name: 'เรียนอีกครั้ง' })).toHaveAttribute('href', /\/lessons\/guitar-anatomy-tuning$/);
  await expect(memberPage.getByRole('button', { name: 'สอบใหม่' })).toBeVisible();
  const path = new PathPage(memberPage);
  await path.goto();
  expect(await path.lessonState(SECOND_LESSON)).toBe('locked');
});

test('TC-QZ-21 passing score marks each answer without revealing the key and unlocks next lesson @smoke @regression', async ({
  memberPage,
  adminDb,
}) => {
  const quiz = new QuizPage(memberPage);
  const answers = await buildAnswers(adminDb, await lessonIdBySlug(adminDb, L1), 3);
  await quiz.goto(L1);
  await quiz.answerByText(await choiceTexts(adminDb, answers));
  await quiz.submit();
  await expect(memberPage.getByTestId('quiz-score')).toHaveText('60%');
  await expect(memberPage.getByText('ผ่านแบบทดสอบ', { exact: true })).toBeVisible();
  const items = memberPage.getByRole('list', { name: 'ผลรายข้อ' }).getByRole('listitem');
  await expect(items).toHaveCount(5);
  // each answer is marked right or wrong; the key and explanations are not shown
  for (let i = 0; i < 5; i++) {
    await expect(items.nth(i).getByText(/^(ถูก|ผิด)$/)).toBeVisible();
    await expect(items.nth(i).getByText('คำอธิบาย')).toHaveCount(0);
  }
  // passed: เรียนอีกครั้ง goes back to this lesson, ออก to the learning path (no "ไปบทถัดไป" any more)
  await expect(memberPage.getByRole('link', { name: 'ไปบทถัดไป' })).toHaveCount(0);
  const again = memberPage.getByRole('link', { name: 'เรียนอีกครั้ง' });
  await expect(again).toHaveAttribute('href', new RegExp(`/lessons/${L1}$`));
  await memberPage.getByRole('link', { name: 'ออก', exact: true }).click();
  await expect(memberPage).toHaveURL(/\/path$/);
  // the next lesson is unlocked on the path
  expect(await new PathPage(memberPage).lessonState(SECOND_LESSON)).not.toBe('locked');
});

test('TC-QZ-26 retake keeps best score on the path @regression', async ({ memberPage, memberDb, adminDb }) => {
  const id = await lessonIdBySlug(adminDb, L1);
  const first = await memberDb.rpc('submit_quiz', {
    p_lesson_id: id,
    p_answers: await buildAnswers(adminDb, id, 5),
  });
  expect(first.error).toBeNull();
  const quiz = new QuizPage(memberPage);
  await quiz.goto(L1);
  await quiz.answerByText(await choiceTexts(adminDb, await buildAnswers(adminDb, id, 1)));
  await quiz.submit();
  await expect(memberPage.getByTestId('quiz-score')).toHaveText('20%');
  const path = new PathPage(memberPage);
  await path.goto();
  await expect(path.card(L1)).toContainText('100');
  expect(await path.lessonState(L1)).toBe('completed');
});

test('TC-QZ-27 last lesson shows course finished @regression', async ({ memberPage, memberDb, adminDb }) => {
  for (const slug of LESSON_SLUGS.slice(0, -1)) {
    const id = await lessonIdBySlug(adminDb, slug);
    const r = await memberDb.rpc('submit_quiz', {
      p_lesson_id: id,
      p_answers: await buildAnswers(adminDb, id, 5),
      // lessons with a practical part score its chords too (migration 030): report it as passed, as the page does
      p_practical_passed: true,
    });
    expect(r.error).toBeNull();
  }
  const last = LESSON_SLUGS[LESSON_SLUGS.length - 1];
  const quiz = new QuizPage(memberPage);
  const answers = await buildAnswers(adminDb, await lessonIdBySlug(adminDb, last), 5);
  await quiz.goto(last);
  await quiz.answerByText(await choiceTexts(adminDb, answers));
  await quiz.submit();
  await expect(memberPage.getByTestId('quiz-score')).toHaveText('100%');
  await expect(memberPage.getByText('จบคอร์สแล้ว')).toBeVisible();
  await expect(memberPage.getByRole('link', { name: 'ไปบทถัดไป' })).toHaveCount(0);
  await expect(memberPage.getByRole('link', { name: 'ออก', exact: true })).toBeVisible();
});

test('TC-QZ-23 network failure keeps answers and offers resend @smoke @regression', async ({ memberPage, adminDb }) => {
  const quiz = new QuizPage(memberPage);
  const answers = await buildAnswers(adminDb, await lessonIdBySlug(adminDb, L1), 5);
  const texts = await choiceTexts(adminDb, answers);
  await quiz.goto(L1);
  await quiz.answerByText(texts);
  let aborted = false;
  await memberPage.route('**/*', async (route) => {
    const req = route.request();
    if (!aborted && req.method() === 'POST' && req.headers()['next-action']) {
      aborted = true;
      await route.abort();
      return;
    }
    await route.continue();
  });
  await quiz.submit();
  await expect(memberPage.getByRole('button', { name: 'ส่งอีกครั้ง' })).toBeVisible();
  await expect(memberPage.getByText('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่')).toBeVisible();
  await expect(
    memberPage
      .getByRole('radiogroup', { name: 'ข้อ 1', exact: true })
      .getByRole('radio', { name: texts[0], exact: true }),
  ).toBeChecked();
  await memberPage.getByRole('button', { name: 'ส่งอีกครั้ง' }).click();
  await expect(memberPage.getByTestId('quiz-score')).toHaveText('100%');
});

test('TC-QZ-22 double click submits once @smoke @regression', async ({ memberPage, member, adminDb }) => {
  const quiz = new QuizPage(memberPage);
  const answers = await buildAnswers(adminDb, await lessonIdBySlug(adminDb, L1), 5);
  await quiz.goto(L1);
  await quiz.answerByText(await choiceTexts(adminDb, answers));

  // Count Server Action requests and track them until every one has finished.
  const actions = new Set<Request>();
  const done = new Set<Request>();
  memberPage.on('request', (r) => {
    if (r.headers()['next-action'] !== undefined) actions.add(r);
  });
  memberPage.on('requestfinished', (r) => done.add(r));
  memberPage.on('requestfailed', (r) => done.add(r));

  await memberPage.getByRole('button', { name: 'ส่งคำตอบ' }).dblclick();
  await expect(memberPage.getByTestId('quiz-score')).toBeVisible();
  await expect.poll(() => actions.size > 0 && [...actions].every((r) => done.has(r))).toBe(true);
  expect(actions.size, 'Server Action requests').toBe(1);

  const { count } = await adminDb
    .from('quiz_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', member.id);
  expect(count).toBe(1);
});

test('TC-QZ-28 locked quiz URL redirects to path @regression', async ({ memberPage }) => {
  await memberPage.goto(`/lessons/${SECOND_LESSON}/quiz`);
  await expect(memberPage).toHaveURL(new RegExp(`/path\\?locked=${SECOND_LESSON}$`));
});

test('TC-QZ-33 quiz inside the lesson: after passing, "เรียนอีกครั้ง" goes back to page 1 @regression', async ({ memberPage, adminDb }) => {
  const quiz = new QuizPage(memberPage);
  const answers = await buildAnswers(adminDb, await lessonIdBySlug(adminDb, L1), 3);
  await memberPage.goto(`/lessons/${L1}`);
  await memberPage.waitForLoadState('networkidle');
  // walk the pages to the quiz intro
  const start = memberPage.getByRole('button', { name: 'ทำแบบทดสอบ' });
  for (let n = 0; n < 10 && !(await start.isVisible()); n++) {
    await memberPage.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  }
  await start.click();
  await quiz.answerByText(await choiceTexts(adminDb, answers));
  await quiz.submit();
  await expect(memberPage.getByText('ผ่านแบบทดสอบ', { exact: true })).toBeVisible();
  await memberPage.getByRole('button', { name: 'เรียนอีกครั้ง' }).click();
  await expect(memberPage.getByText(/^หน้า 1\/\d+$/)).toBeVisible();
  await expect(memberPage).toHaveURL(new RegExp(`/lessons/${L1}$`));
});

test('TC-QZ-34 quiz questions and choices cannot be highlighted or copied, and can still be answered @regression', async ({
  memberPage,
  adminDb,
}) => {
  const quiz = new QuizPage(memberPage);
  const answers = await buildAnswers(adminDb, await lessonIdBySlug(adminDb, L1), 5);
  const texts = await choiceTexts(adminDb, answers);
  await quiz.goto(L1);
  const list = memberPage.locator('ol.lv-questions');
  await expect(list).toBeVisible();
  await expect(list).toHaveCSS('user-select', 'none');
  // drag across the first question: nothing gets highlighted
  const prompt = list.locator('.lv-q-prompt').first();
  await expect(prompt).toBeVisible(); // the page may still be rendering (seen on the mobile project)
  const box = (await prompt.boundingBox())!;
  await memberPage.mouse.move(box.x + 2, box.y + box.height / 2);
  await memberPage.mouse.down();
  await memberPage.mouse.move(box.x + box.width - 2, box.y + box.height / 2, { steps: 8 });
  await memberPage.mouse.up();
  expect(await memberPage.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
  // a copy event from the list is cancelled
  const cancelled = await list.evaluate((el) => !el.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true })));
  expect(cancelled).toBe(true);
  // choosing answers still works
  await quiz.answerByText(texts);
  await expect(memberPage.getByRole('radiogroup', { name: 'ข้อ 1', exact: true }).getByRole('radio', { checked: true })).toHaveCount(1);
});
