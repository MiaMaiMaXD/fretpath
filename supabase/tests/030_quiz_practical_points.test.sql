begin;
\ir helpers/auth.psql
select plan(10);

-- one point per choice question + one per chord of the practical question (2026-12-14)
with c as (insert into courses (slug, title, status, is_free) values ('t30-c', 'T30', 'published', true) returning id)
  select id as crs from c \gset
select tests.make_lesson(:'crs', 1) as l1 \gset
select tests.make_lesson(:'crs', 2) as l2 \gset
insert into quiz_questions (lesson_id, prompt, kind, practical_chords, sort_order)
  values (:'l1', 'ดีดคอร์ด', 'practical', array['Em', 'Am', 'C', 'D'], 99);
select tests.create_user('t30a@test.local') as a \gset

select tests.authenticate_as(:'a');

-- all five choices right and the chords passed: 9/9 = 100%
select submit_quiz(:'l1', tests.answers(:'l1', 5), true) as r1 \gset
select is((:'r1'::jsonb ->> 'points')::int, 9, 'test_points_include_chords');
select is((:'r1'::jsonb ->> 'max_points')::int, 9, 'test_max_points_choices_plus_chords');
select is((:'r1'::jsonb ->> 'score_pct')::int, 100, 'test_full_score');
select is((:'r1'::jsonb ->> 'practical_points')::int, 4, 'test_practical_points');

-- two choices right + chords: 6/9 = 67% (pass mark 60)
select submit_quiz(:'l1', tests.answers(:'l1', 2), true) as r2 \gset
select is((:'r2'::jsonb ->> 'score_pct')::int, 67, 'test_score_from_all_points');
select ok((:'r2'::jsonb ->> 'passed')::boolean, 'test_chords_count_toward_passing');

-- not reported as passed: the chords score nothing
select submit_quiz(:'l1', tests.answers(:'l1', 5), false) as r3 \gset
select is((:'r3'::jsonb ->> 'points')::int, 5, 'test_no_chord_points_without_pass');
select is((:'r3'::jsonb ->> 'score_pct')::int, 56, 'test_score_out_of_nine');

-- the old two-argument call still works (practical not passed)
select is((submit_quiz(:'l2', tests.answers(:'l2', 5)) ->> 'max_points')::int, 5, 'test_no_practical_max_is_choices');
select is((submit_quiz(:'l2', tests.answers(:'l2', 3)) ->> 'score_pct')::int, 60, 'test_no_practical_score_unchanged');

select * from finish();
rollback;
