import type { ChordName } from '@/lib/audio/chords';

/** A practical question: play these chords string by string into the microphone. */
export type PracticalQuestion = { id: string; prompt: string; chords: ChordName[] };

export type QuizQuestion = {
  id: string;
  prompt: string;
  imageUrl: string | null;
  choices: { id: string; text: string }[];
};

/** Per-question result as learners see it: their own choice and whether it was right. The answer key and
    explanation are not sent to the browser (the quiz is not revealed). */
export type QuizQuestionResult = {
  question_id: string;
  choice_id: string;
  is_correct: boolean;
};

export type QuizResult = {
  attempt_id: string;
  score_pct: number;
  passed: boolean;
  pass_score: number;
  next_lesson_slug: string | null;
  /** attempts left today after this one; null = unlimited */
  attempts_left?: number | null;
  /** points scored: right choice answers + the practical question's chords once it has passed (2026-12-14) */
  points?: number;
  /** choice questions + the practical question's chords */
  max_points?: number;
  /** how many of max_points are the practical question's chords (0 = no practical part) */
  practical_points?: number;
  practical_passed?: boolean;
  results: QuizQuestionResult[];
};

/** Ids of questions without a chosen answer, in question order. */
export function unansweredIds(questions: QuizQuestion[], answers: Record<string, string>): string[] {
  return questions.filter((q) => !answers[q.id]).map((q) => q.id);
}
