import { randomUUID } from 'node:crypto';
import { test, expect } from '../fixtures';
import { AdminLessonsPage } from '../pages/admin/AdminLessonsPage';
import { LessonEditorPage } from '../pages/admin/LessonEditorPage';
import { buildAnswers } from '../utils/quiz';
import { createCompleteLesson, createCourse, deleteCourse } from '../utils/adminCourse';
import { adminClient } from '../utils/supabaseAdmin';

test('TC-ADM-04 create lesson starts as draft and members cannot see it @smoke', async ({
  adminPage,
  member,
  memberDb,
}) => {
  const courseId = await createCourse();
  try {
    // The member IS enrolled and can see a published control lesson, so an empty result for the
    // draft proves the draft is hidden (not merely that the member has no access to the course).
    const enrol = await adminClient()
      .from('enrollments')
      .insert({ user_id: member.id, course_id: courseId, source: 'purchase' });
    expect(enrol.error).toBeNull();
    const controlSlug = `control-${randomUUID().slice(0, 8)}`;
    await createCompleteLesson(courseId, controlSlug, 'บทควบคุม', true);

    // "+ เพิ่มบทเรียน" in the section adds a draft "บทเรียนใหม่!" there
    const list = new AdminLessonsPage(adminPage);
    await list.goto(courseId);
    await list.sections().first().getByRole('button', { name: 'เพิ่มบทเรียน' }).click();
    const row = list.row('บทเรียนใหม่!');
    await expect(row).toBeVisible();
    await expect(row.locator('.dot.draft')).toBeVisible();
    await expect(row).toContainText('แบบร่าง');

    const created = await adminClient().from('lessons').select('slug, status').eq('course_id', courseId).eq('title', 'บทเรียนใหม่!').single();
    expect(created.data?.status).toBe('draft');

    const control = await memberDb.from('lessons').select('slug').eq('course_id', courseId).eq('slug', controlSlug);
    expect(control.error).toBeNull();
    expect(control.data).toEqual([{ slug: controlSlug }]);
    const seen = await memberDb.from('lessons').select('id').eq('course_id', courseId).eq('slug', created.data!.slug);
    expect(seen.error).toBeNull();
    expect(seen.data).toEqual([]);
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-ADM-05 publishing an incomplete lesson lists what is missing @regression', async ({ adminPage }) => {
  const courseId = await createCourse();
  try {
    const l = await adminClient()
      .from('lessons')
      .insert({ course_id: courseId, slug: `qa-${randomUUID().slice(0, 8)}`, title: 'บทว่าง', sort_order: 1 })
      .select('id')
      .single();
    expect(l.error).toBeNull();
    const c = await adminClient().from('lesson_contents').insert({ lesson_id: l.data!.id, content_md: 'x' });
    expect(c.error).toBeNull();

    const edit = new LessonEditorPage(adminPage);
    await edit.goto(l.data!.id);
    await expect(edit.status()).toHaveText('แบบร่าง');
    await edit.status().click();
    await edit.dialog().getByRole('button', { name: 'ตกลง' }).click();
    await expect(edit.message()).toContainText('เผยแพร่ไม่ได้');
    await expect(edit.message()).toContainText('ยังไม่มีคำถามปรนัย');
    await expect(edit.status()).toHaveText('แบบร่าง');
    const row = await adminClient().from('lessons').select('status').eq('id', l.data!.id).single();
    expect(row.data?.status).toBe('draft');
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-ADM-06 lesson with learners cannot be deleted @regression', async ({ adminPage, member, memberDb, adminDb }) => {
  const courseId = await createCourse();
  try {
    const db = adminClient();
    const enrol = await db.from('enrollments').insert({ user_id: member.id, course_id: courseId, source: 'purchase' });
    expect(enrol.error).toBeNull();
    const lessonId = await createCompleteLesson(courseId, 'has-learners', 'บทที่มีผู้เรียน', true);
    const res = await memberDb.rpc('submit_quiz', { p_lesson_id: lessonId, p_answers: await buildAnswers(adminDb, lessonId, 1) });
    expect(res.error).toBeNull();

    const list = new AdminLessonsPage(adminPage);
    await list.goto(courseId);
    await list.lessonMenu('บทที่มีผู้เรียน', 'ลบ');
    await expect(list.dialog().getByRole('button', { name: 'ยกเลิก' })).toBeFocused();
    await list.dialog().getByRole('button', { name: 'ลบ', exact: true }).click();
    await expect(list.status()).toContainText('ลบบทนี้ไม่ได้เพราะมีผู้เรียนแล้ว');
    await expect(list.row('บทที่มีผู้เรียน')).toBeVisible();
    const row = await db.from('lessons').select('id').eq('id', lessonId);
    expect(row.data).toHaveLength(1);
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-ADM-07 untouched draft can be deleted @regression', async ({ adminPage }) => {
  const courseId = await createCourse();
  try {
    const title = `บทลบได้ ${randomUUID().slice(0, 8)}`;
    await createCompleteLesson(courseId, `qa-${randomUUID().slice(0, 8)}`, title, false);
    const list = new AdminLessonsPage(adminPage);
    await list.goto(courseId);
    await list.lessonMenu(title, 'ลบ');
    await expect(list.dialog()).toContainText(title);
    await list.dialog().getByRole('button', { name: 'ลบ', exact: true }).click();
    await expect(list.row(title)).toHaveCount(0);
    const rows = await adminClient().from('lessons').select('id').eq('course_id', courseId);
    expect(rows.data).toEqual([]);
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-ADM-08 lesson editor validation keeps values and saves nothing @regression', async ({ adminPage }) => {
  const courseId = await createCourse();
  try {
    const lessonId = await createCompleteLesson(courseId, `qa-${randomUUID().slice(0, 8)}`, 'ชื่อเดิม', false);
    const edit = new LessonEditorPage(adminPage);
    await edit.goto(lessonId);
    await adminPage.getByLabel('ชื่อบทเรียน').fill('');
    await adminPage.getByLabel('คำอธิบาย').fill('สรุปที่พิมพ์ไว้');
    await edit.saveButton().click();

    await expect(edit.message()).toContainText('กรุณากรอกชื่อบทเรียน');
    // the field itself turns red with the message under it, and gets the cursor (design 2026-12-20)
    const title = adminPage.getByLabel('ชื่อบทเรียน', { exact: true });
    await expect(title).toHaveAttribute('aria-invalid', 'true');
    await expect(title).toBeFocused();
    await expect(adminPage.locator('#le-title-err')).toHaveText('กรุณากรอกชื่อบทเรียน');
    await expect(adminPage.getByLabel('คำอธิบาย')).toHaveValue('สรุปที่พิมพ์ไว้');
    await expect(edit.saveButton()).toBeEnabled();
    const row = await adminClient().from('lessons').select('title, summary').eq('id', lessonId).single();
    expect(row.data).toEqual({ title: 'ชื่อเดิม', summary: null });
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-ADM-21 the breadcrumb asks to save the draft: Escape stays, ไม่บันทึก leaves unsaved, บันทึกแบบร่าง saves @regression', async ({ adminPage }) => {
  const courseId = await createCourse();
  try {
    const lessonId = await createCompleteLesson(courseId, `qa-${randomUUID().slice(0, 8)}`, 'บทเดิม', false);
    const edit = new LessonEditorPage(adminPage);
    // the breadcrumb replaced "‹ กลับ" (2026-12-25); its first link goes back to the lesson list
    const crumb = adminPage.getByRole('navigation', { name: 'ตำแหน่งในหน้าจัดการ' });
    const back = crumb.getByRole('link', { name: 'จัดการบทเรียน' });
    const title = adminPage.getByLabel('ชื่อบทเรียน', { exact: true });

    // nothing changed: straight back to the list
    await edit.goto(lessonId);
    await expect(crumb.locator('[aria-current="page"]')).toHaveText(/^บทที่ \d+: บทเดิม$/);
    await expect(adminPage.getByRole('button', { name: /กลับ/ })).toHaveCount(0);
    await back.click();
    await expect(adminPage).toHaveURL(new RegExp(`/admin/lessons\\?course=${courseId}$`));

    // changed: the popup asks; Escape just closes it
    await edit.goto(lessonId);
    await title.fill('บทแก้ไม่บันทึก');
    await back.click();
    const dialog = adminPage.getByRole('dialog', { name: 'ต้องการบันทึกแบบร่างหรือไม่?' });
    await expect(dialog).toBeVisible();
    await adminPage.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(adminPage).toHaveURL(new RegExp(`/admin/lessons/${lessonId}$`));

    // ไม่บันทึก: back to the list, nothing saved
    await back.click();
    await dialog.getByRole('button', { name: 'ไม่บันทึก' }).click();
    await expect(adminPage).toHaveURL(new RegExp(`/admin/lessons\\?course=${courseId}$`));
    const unsaved = await adminClient().from('lessons').select('title').eq('id', lessonId).single();
    expect(unsaved.error).toBeNull();
    expect(unsaved.data?.title).toBe('บทเดิม');

    // บันทึกแบบร่าง: saved as a draft, then back to the list
    await edit.goto(lessonId);
    await title.fill('บทแก้บันทึกแล้ว');
    await back.click();
    await dialog.getByRole('button', { name: 'บันทึกแบบร่าง' }).click();
    await expect(adminPage).toHaveURL(new RegExp(`/admin/lessons\\?course=${courseId}$`));
    await edit.goto(lessonId);
    await expect(title).toHaveValue('บทแก้บันทึกแล้ว');
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-ADM-22 an empty page name is marked under the field and nothing is saved @regression', async ({ adminPage }) => {
  const courseId = await createCourse();
  try {
    const lessonId = await createCompleteLesson(courseId, `qa-${randomUUID().slice(0, 8)}`, 'บทชื่อหน้า', false);
    const edit = new LessonEditorPage(adminPage);
    await edit.goto(lessonId);
    const pageTitle = adminPage.getByLabel('ชื่อหน้าเนื้อหา', { exact: true });
    const before = await pageTitle.inputValue();
    // leaving the field empty marks it straight away
    await pageTitle.fill('');
    await adminPage.getByLabel('คำอธิบาย').click();
    await expect(pageTitle).toHaveAttribute('aria-invalid', 'true');
    await expect(adminPage.locator('#le-page-title-err')).toHaveText('กรุณากรอกชื่อหน้าเนื้อหา');
    // saving does not go through and puts the cursor back in the field
    await edit.saveButton().click();
    await expect(edit.message()).toContainText('กรุณากรอกชื่อหน้า');
    await expect(pageTitle).toBeFocused();
    const row = await adminClient().from('lesson_pages').select('title').eq('lesson_id', lessonId).eq('kind', 'text').single();
    expect(row.data?.title).toBe(before);
    // typing a name clears the mark
    await pageTitle.fill('หน้าใหม่');
    await expect(pageTitle).not.toHaveAttribute('aria-invalid', 'true');
    await expect(adminPage.locator('#le-page-title-err')).toHaveCount(0);
  } finally {
    await deleteCourse(courseId);
  }
});

test('TC-ADM-23 the editor breadcrumb names the section and leads back to it on the lesson list @regression', async ({ adminPage }) => {
  const courseId = await createCourse();
  try {
    const lessonId = await createCompleteLesson(courseId, `qa-${randomUUID().slice(0, 8)}`, 'บทมีช่วง', false);
    const db = adminClient();
    const sec = await db.from('course_sections').insert({ course_id: courseId, title: 'จับกีตาร์ครั้งแรก', sort_order: 99 }).select('id').single();
    expect(sec.error).toBeNull();
    await db.from('lessons').update({ section_id: sec.data!.id }).eq('id', lessonId);
    // a new course may already have a section, so the number is its place in the course
    const all = await db.from('course_sections').select('id').eq('course_id', courseId).order('sort_order');
    const n = all.data!.findIndex((x) => x.id === sec.data!.id) + 1;

    await new LessonEditorPage(adminPage).goto(lessonId);
    const crumb = adminPage.getByRole('navigation', { name: 'ตำแหน่งในหน้าจัดการ' });
    await expect(crumb.getByRole('listitem')).toHaveText(['จัดการบทเรียน', `ช่วงที่ ${n}: จับกีตาร์ครั้งแรก`, /^บทที่ \d+: บทมีช่วง$/]);
    await crumb.getByRole('link', { name: `ช่วงที่ ${n}: จับกีตาร์ครั้งแรก` }).click();
    await expect(adminPage).toHaveURL(new RegExp(`/admin/lessons\\?course=${courseId}#section-${sec.data!.id}$`));
    await expect(adminPage.locator(`#section-${sec.data!.id}`)).toBeInViewport();
  } finally {
    await deleteCourse(courseId);
  }
});
