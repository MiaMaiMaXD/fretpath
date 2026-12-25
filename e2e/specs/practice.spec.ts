import { test, expect } from '../fixtures';
import { PracticePage } from '../pages/PracticePage';
import { bangkokDate } from '../utils/quiz';

const MINUTES_ERROR = 'จำนวนนาทีต้องเป็นจำนวนเต็ม 1–600';

test('TC-PRC-02 save a practice log and see it in the list @smoke @regression', async ({ memberPage, member, memberDb }) => {
  const seed = await memberDb
    .from('practice_logs')
    .insert({ user_id: member.id, practiced_on: bangkokDate(0), minutes: 10, activity: 'tuning' });
  expect(seed.error).toBeNull();

  const practice = new PracticePage(memberPage);
  await practice.goto();
  await expect(practice.rows()).toHaveCount(1);

  await practice.fill({ minutes: 30, activity: 'chords', note: 'ฝึกคอร์ด C และ G' });
  await practice.save();

  await expect(practice.rows()).toHaveCount(2);
  const first = practice.rows().first();
  await expect(first).toContainText('30 นาที');
  await expect(first).toContainText('คอร์ด');

  // the note is shown in the full history
  await practice.gotoHistory();
  await expect(practice.historyRows()).toHaveCount(2);
  await expect(practice.historyRows().first()).toContainText('ฝึกคอร์ด C และ G');
});

test('TC-PRC-03 minutes boundaries 0/1/600/601 @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();

  for (const bad of [0, 601]) {
    await practice.goto(); // fresh page so the previous attempt's error cannot satisfy the assertion
    await practice.fill({ minutes: bad, activity: 'song' });
    await practice.save();
    await expect(memberPage.getByText(MINUTES_ERROR)).toBeVisible();
    await expect(memberPage.getByLabel('ซ้อมไปกี่นาที')).toHaveValue(String(bad));
  }
  for (const [i, good] of [1, 600].entries()) {
    await practice.fill({ minutes: good, activity: 'song' });
    await practice.save();
    await expect(practice.rows()).toHaveCount(i + 1);
    await expect(memberPage.getByText(MINUTES_ERROR)).toHaveCount(0);
  }
});

test.describe('another browser timezone', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('TC-PRC-04 date defaults to Bangkok today in another browser timezone @smoke @regression', async ({ memberPage }) => {
    const practice = new PracticePage(memberPage);
    await practice.goto();
    const date = memberPage.getByLabel('วันที่ซ้อม');
    await expect(date).toHaveValue(bangkokDate(0));
    await expect(date).toHaveAttribute('max', bangkokDate(0));
  });
});

test('TC-PRC-05 future date rejected even if the max attribute is bypassed @regression @security', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();
  await memberPage.getByLabel('วันที่ซ้อม').evaluate((el) => el.removeAttribute('max'));
  await practice.fill({ date: bangkokDate(1), minutes: 20, activity: 'other' });
  await practice.save();
  await expect(memberPage.getByText('วันที่ต้องไม่เป็นวันในอนาคต')).toBeVisible();
  await expect(practice.rows()).toHaveCount(0);
});

test('TC-PRC-06 note longer than 500 characters is rejected @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();
  await practice.fill({ minutes: 20, activity: 'other', note: 'ก'.repeat(501) });
  await expect(memberPage.getByText('501/500')).toBeVisible();
  await practice.save();
  await expect(memberPage.getByText('บันทึกช่วยจำต้องไม่เกิน 500 ตัวอักษร')).toBeVisible();
  await expect(practice.rows()).toHaveCount(0);

  await practice.fill({ minutes: 20, activity: 'other', note: 'ก'.repeat(500) });
  await practice.save();
  await expect(practice.rows()).toHaveCount(1);
  await expect(memberPage.getByText('0/500')).toBeVisible();
});

test('TC-PRC-07 timer fills minutes with "จบรอบและบันทึก" @smoke @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await memberPage.clock.install();
  await practice.goto();

  await memberPage.getByRole('button', { name: 'เริ่มจับเวลา' }).click();
  await memberPage.clock.fastForward('05:20');
  await memberPage.getByRole('button', { name: 'พักเวลา' }).click();
  await expect(memberPage.getByTestId('timer-display')).toHaveText('05:20');
  await memberPage.getByRole('button', { name: 'จบรอบและบันทึก' }).click();
  await expect(practice.minutesInput()).toHaveValue('5');
  await expect(practice.form().getByLabel('วันนี้ฝึกอะไร')).toBeFocused();
});

test('TC-PRC-08 edit and delete own log @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();
  await practice.fill({ minutes: 30, activity: 'strumming' });
  await practice.save();
  await expect(practice.rows()).toHaveCount(1);

  await practice.gotoHistory();
  const row = practice.historyRows().first();
  await row.getByRole('button', { name: 'แก้ไข', exact: true }).click();
  await row.getByLabel('ซ้อมไปกี่นาที').fill('45');
  await row.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(practice.historyRows().first()).toContainText('45 นาที');

  await practice.historyRows().first().getByRole('button', { name: 'ลบ', exact: true }).click();
  const dialog = memberPage.getByRole('dialog', { name: 'คุณต้องการจะลบหรือไม่?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'ยกเลิก', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'ยกเลิก', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(practice.historyRows()).toHaveCount(1);

  const deleteBtn = practice.historyRows().first().getByRole('button', { name: 'ลบ', exact: true });
  await expect(deleteBtn).toBeFocused();
  await deleteBtn.click();
  await expect(dialog).toBeVisible();
  await memberPage.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(deleteBtn).toBeFocused();

  await practice.historyRows().first().getByRole('button', { name: 'ลบ', exact: true }).click();
  await memberPage.getByRole('dialog').getByRole('button', { name: 'ลบ', exact: true }).click();
  await expect(practice.historyRows()).toHaveCount(0);
});

test('TC-PRC-11 topic, category and feeling show in recent; totals and search on the history page @regression', async ({ memberPage, member, memberDb }) => {
  const seed = await memberDb.from('practice_logs').insert([
    { user_id: member.id, practiced_on: bangkokDate(-2), minutes: 20, activity: 'tuning', topic: 'ตั้งสายกีตาร์', note: 'จำชื่อสาย E-A-D-G-B-E ได้แล้ว' },
    { user_id: member.id, practiced_on: bangkokDate(-1), minutes: 35, activity: 'chords', feeling: 'sore' },
  ]);
  expect(seed.error).toBeNull();

  const practice = new PracticePage(memberPage);
  await practice.goto();
  // a log without a topic falls back to the category name
  await expect(practice.rows().filter({ hasText: 'ฝึกคอร์ด' })).toContainText('เจ็บนิ้ว ต้องซ้อมอีก');

  await practice.fill({ minutes: 30, activity: 'chords', topic: 'เปลี่ยนคอร์ด G - Em - C - D', feeling: 'great', note: 'ใช้ Anchor Finger' });
  await practice.save();
  await expect(practice.rows()).toHaveCount(3);
  const first = practice.rows().first();
  await expect(first).toContainText('เปลี่ยนคอร์ด G - Em - C - D');
  await expect(first).toContainText('คอร์ด');
  await expect(first).toContainText('คล่องขึ้นมาก');
  await expect(first).toContainText(bangkokDate(0));
  await expect(practice.form().getByLabel('วันนี้ฝึกอะไร')).toHaveValue('');

  await memberPage.getByRole('link', { name: 'ดูทั้งหมด' }).click();
  await expect(memberPage).toHaveURL(/\/practice\/history$/);
  await expect(memberPage.getByTestId('practice-totals')).toHaveText('เวลาฝึกซ้อมทั้งหมด 85 นาที · 3 ครั้ง');
  await expect(practice.historyRows().first()).toContainText('ใช้ Anchor Finger');

  const search = practice.history().getByRole('searchbox', { name: 'ค้นหาบันทึกการซ้อม' });
  await search.fill('สาย');
  // typing alone does not filter; Enter runs the search
  await expect(practice.historyRows()).toHaveCount(3);
  await search.press('Enter');
  await expect(practice.historyRows()).toHaveCount(1);
  await expect(practice.historyRows().first()).toContainText('ตั้งสายกีตาร์');
  await expect(practice.history().getByRole('status')).toHaveText('พบ 1 รายการ');
  // only the session name counts: "คอร์ด" finds the named session and the unnamed one shown as "ฝึกคอร์ด"
  await search.fill('คอร์ด');
  await search.press('Enter');
  await expect(practice.historyRows()).toHaveCount(2);
  // words that are only in a note ("Anchor") or the feeling ("เจ็บนิ้ว") are not searched
  for (const word of ['Anchor', 'เจ็บนิ้ว']) {
    await search.fill(word);
    await search.press('Enter');
    await expect(practice.historyRows()).toHaveCount(0);
  }
  await search.fill('ไม่มีคำนี้แน่นอน');
  await search.press('Enter');
  await expect(practice.historyRows()).toHaveCount(0);
  await expect(practice.history().getByRole('status')).toContainText('ไม่พบบันทึก');
  await search.fill('');
  await expect(practice.historyRows()).toHaveCount(3);
});

test('TC-PRC-12 empty state on both pages, no history link and no search box @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();
  await expect(memberPage.getByTestId('practice-empty')).toBeVisible();
  await expect(memberPage.getByRole('link', { name: 'ดูทั้งหมด' })).toHaveCount(0);
  await practice.gotoHistory();
  await expect(memberPage.getByTestId('practice-empty')).toBeVisible();
  await expect(memberPage.getByTestId('practice-totals')).toHaveText('เวลาฝึกซ้อมทั้งหมด 0 นาที · 0 ครั้ง');
  await expect(memberPage.getByRole('searchbox')).toHaveCount(0);
});

test('TC-PRC-13 leaving /practice pauses the timer and shows the time it was left at; no floating player @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await memberPage.clock.install();
  await practice.goto();
  // the installed clock still moves with real time too, so a second or two of test work can show up
  await memberPage.getByRole('button', { name: 'เริ่มจับเวลา' }).click();
  await memberPage.clock.fastForward('02:00');
  await expect(memberPage.getByTestId('timer-display')).toHaveText(/^02:0[0-2]$/);
  const metro = memberPage.getByRole('region', { name: 'เมโทรนอม' });
  await metro.getByRole('button', { name: 'เปิดเสียงเคาะ' }).click();
  await expect(metro).toHaveClass(/is-running/);

  // another page (through the site's own links): no floating timer, the time does not go on while the learner is
  // away, and the metronome keeps clicking — the + button shows it as a BPM pill
  await memberPage.getByRole('link', { name: 'FretPath ภาพรวมการเรียน' }).click();
  await expect(memberPage).toHaveURL(/\/dashboard$/);
  await expect(memberPage.getByRole('region', { name: 'ตัวจับเวลาระหว่างซ้อม' })).toHaveCount(0);
  await expect(memberPage.getByTestId('tools-fab')).toContainText('80 BPM');
  await memberPage.clock.fastForward('05:00');
  await memberPage.locator('a[href="/practice"]:visible').first().click();
  await expect(memberPage).toHaveURL(/\/practice$/);
  await expect(memberPage.getByTestId('timer-display')).toHaveText(/^02:0[0-2]$/);
  await expect(memberPage.getByRole('button', { name: 'จับเวลาต่อ' })).toBeVisible();
  await expect(metro).toHaveClass(/is-running/);
  await metro.getByRole('button', { name: 'หยุดเสียงเคาะ' }).click();

  // a refresh while running pauses it too
  await memberPage.getByRole('button', { name: 'จับเวลาต่อ' }).click();
  await memberPage.clock.fastForward('00:30');
  await memberPage.reload();
  await memberPage.clock.fastForward('05:00');
  await expect(memberPage.getByTestId('timer-display')).toHaveText(/^02:3[0-2]$/);
  await expect(memberPage.getByRole('button', { name: 'จับเวลาต่อ' })).toBeVisible();

  // saving a session clears the paused timer
  await memberPage.getByRole('button', { name: 'จบรอบและบันทึก' }).click();
  await practice.form().locator('input[name="activity"][value="chords"]').check();
  await practice.save();
  await expect(practice.rows()).toHaveCount(1);
  await expect(memberPage.getByTestId('timer-display')).toHaveText('00:00');
});

test('TC-PRC-14 practice stage goes full screen and back (button, Escape, finishing a round) @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await memberPage.clock.install();
  await practice.goto();
  const stage = memberPage.getByRole('group', { name: 'เครื่องมือระหว่างซ้อม' });
  const enter = stage.getByRole('button', { name: 'ขยายเต็มจอ' });
  const exit = stage.getByRole('button', { name: 'ออกจากเต็มจอ' });

  await enter.click();
  await expect(exit).toBeVisible();
  // the stage covers the viewport and the log sheet behind it is out of reach
  // (with real full screen the box is the screen size, so compare with at least the viewport)
  await expect(stage).toHaveClass(/is-full/);
  const box = await stage.boundingBox();
  const vp = memberPage.viewportSize()!;
  expect(box!.width).toBeGreaterThanOrEqual(vp.width - 1);
  expect(box!.height).toBeGreaterThanOrEqual(vp.height - 1);
  // inert elements leave the accessibility tree, so find the sheet by its CSS class here
  const sheet = memberPage.locator('section.sheet');
  await expect(sheet).toHaveAttribute('inert', '');
  await exit.click();
  await expect(enter).toBeVisible();
  await expect(sheet).not.toHaveAttribute('inert');

  // Escape right after entering, before the browser finishes going full screen, must still exit
  await enter.click();
  await memberPage.keyboard.press('Escape');
  await expect(enter).toBeVisible();

  // finishing a round leaves full screen and fills the minutes in the sheet
  await enter.click();
  await stage.getByRole('button', { name: 'เริ่มจับเวลา' }).click();
  await memberPage.clock.fastForward('03:10');
  await stage.getByRole('button', { name: /จบรอบ/ }).click();
  await expect(enter).toBeVisible();
  await expect(practice.minutesInput()).toHaveValue('3');
});

test('TC-PRC-15 save asks for confirmation; "ยกเลิก" keeps the form and saves nothing @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();
  const save = memberPage.getByRole('button', { name: 'บันทึกการซ้อม', exact: true });
  await expect(save).toBeDisabled(); // grey until something is entered

  await practice.fill({ minutes: 25, activity: 'chords', topic: 'ซ้อมเปลี่ยนคอร์ด' });
  await save.click();
  const dialog = memberPage.getByRole('dialog', { name: 'ต้องการบันทึกการซ้อมนี้หรือไม่?' });
  await expect(dialog).toContainText('ข้อมูลการซ้อมนี้จะบันทึกลงในประวัติการซ้อมของคุณ');

  await dialog.getByRole('button', { name: 'ยกเลิก' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(practice.form().getByLabel('วันนี้ฝึกอะไร')).toHaveValue('ซ้อมเปลี่ยนคอร์ด');
  await expect(memberPage.getByTestId('practice-empty')).toBeVisible();

  await practice.save();
  await expect(practice.rows()).toHaveCount(1);
});

test('TC-PRC-16 metronome "i" opens the guide and closes back to the button @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();
  const metro = memberPage.getByRole('region', { name: 'เมโทรนอม' });
  const info = metro.getByRole('button', { name: 'วิธีใช้เมโทรนอม' });
  // a yellow hint points at the i on every visit; it goes once the guide is opened (2026-12-25)
  const hint = metro.getByRole('note');
  await expect(hint).toHaveText('กดดูวิธีใช้เมโทรนอมตรงนี้');
  await expect(info).toHaveAttribute('aria-describedby', 'metro-info-hint');

  await info.click();
  const dialog = memberPage.getByRole('dialog', { name: 'คู่มือการใช้เมโทรนอม' });
  await expect(dialog).toContainText('เมโทรนอม (Metronome)');
  for (const row of ['60 BPM – ช้า', '80 BPM – ปานกลาง', '100 BPM – ค่อนข้างเร็ว', '120 BPM – เร็ว']) {
    await expect(dialog).toContainText(row);
  }
  await memberPage.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(info).toBeFocused();

  await info.click();
  await dialog.getByRole('button', { name: 'ปิด' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(metro.getByRole('button', { name: '100 BPM ค่อนข้างเร็ว' })).toBeVisible();
  await expect(hint).toHaveCount(0);
  // its ✕ closes it without opening the guide
  await memberPage.reload();
  await metro.getByRole('button', { name: 'ปิดคำแนะนำ' }).click({ force: true }); // the hint bobs up and down, so it never stands still
  await expect(hint).toHaveCount(0);
  await expect(memberPage.getByRole('dialog')).toHaveCount(0);
});

test('TC-PRC-17 minutes takes digits only; required fields are marked @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();
  const minutes = practice.minutesInput();
  await minutes.pressSequentially('1a.-2ก5');
  await expect(minutes).toHaveValue('125');
  await expect(minutes).toHaveAttribute('maxlength', '3');
  for (const name of ['ซ้อมไปกี่นาที', 'วันที่ซ้อม']) {
    await expect(practice.form().getByLabel(name)).toHaveAttribute('required', '');
  }
  await expect(practice.form().getByLabel('วันนี้ฝึกอะไร')).not.toHaveAttribute('required', '');
});

test('TC-PRC-18 empty required fields show red messages and nothing is saved @regression', async ({ memberPage }) => {
  const practice = new PracticePage(memberPage);
  await practice.goto();
  const save = memberPage.getByRole('button', { name: 'บันทึกการซ้อม', exact: true });
  const dialog = memberPage.getByRole('dialog', { name: 'ต้องการบันทึกการซ้อมนี้หรือไม่?' });
  const form = practice.form();

  // Case 1: no minutes
  await form.getByLabel('วันนี้ฝึกอะไร').fill('ฝึกเล่นเพลงแรก');
  await form.locator('input[name="activity"][value="song"]').check();
  await save.click();
  await expect(form.getByText('กรุณากรอกเวลาซ้อม')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(practice.minutesInput()).toBeFocused();
  await practice.minutesInput().fill('20');
  await expect(form.getByText('กรุณากรอกเวลาซ้อม')).toHaveCount(0);

  // Case 2: no date
  await form.getByLabel('วันที่ซ้อม').fill('');
  await save.click();
  await expect(form.getByText('กรุณาเลือกวันที่ซ้อม')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await form.getByLabel('วันที่ซ้อม').fill(bangkokDate(0));

  // Case 3: no category
  await practice.goto();
  await practice.minutesInput().fill('20');
  await save.click();
  await expect(form.getByText('กรุณาเลือกหมวดหมู่')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await form.locator('input[name="activity"][value="song"]').check();
  await expect(form.getByText('กรุณาเลือกหมวดหมู่')).toHaveCount(0);
  await save.click();
  await expect(dialog).toBeVisible();
});

test('TC-PRC-19 history edit form shows the same red messages for empty required fields @regression', async ({ memberPage, member, memberDb }) => {
  const seed = await memberDb.from('practice_logs').insert({ user_id: member.id, practiced_on: bangkokDate(-1), minutes: 30, activity: 'chords' });
  expect(seed.error).toBeNull();
  const practice = new PracticePage(memberPage);
  await practice.gotoHistory();
  const row = practice.historyRows().first();
  await row.getByRole('button', { name: 'แก้ไข', exact: true }).click();

  await row.getByLabel('ซ้อมไปกี่นาที').fill('');
  await row.getByLabel('วันที่ซ้อม').fill('');
  await row.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(row.getByText('กรุณากรอกเวลาซ้อม')).toBeVisible();
  await expect(row.getByText('กรุณาเลือกวันที่ซ้อม')).toBeVisible();
  await expect(row.getByLabel('ซ้อมไปกี่นาที')).toBeFocused();

  await row.getByLabel('ซ้อมไปกี่นาที').fill('40');
  await expect(row.getByText('กรุณากรอกเวลาซ้อม')).toHaveCount(0);
  await row.getByLabel('วันที่ซ้อม').fill(bangkokDate(-1));
  await row.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(practice.historyRows().first()).toContainText('40 นาที');
});
