export const LESSON_VERSION = '1.0.0';

export type ReasoningRoute = 'doubling' | 'squaring' | 'guess' | 'unclear';

export interface NarrationCue {
  id: string;
  spokenText: string;
  caption: string;
  audioFile: string;
  animationState: string;
}

export interface TeachingPoint {
  id: string;
  whatAppears: string;
  voiceLine: string;
  studentAction: string;
}

export interface QuestionSpec {
  id: string;
  prompt: string;
  expression: string;
  expectedNumber?: number;
  acceptedText?: string[];
  hintText: string;
}

export const OPENING_QUESTION: QuestionSpec = {
  id: 'q-opening-x-plus-x',
  prompt: 'If x = 2, what is x + x?',
  expression: 'x + x',
  expectedNumber: 2 + 2,
  acceptedText: ['4', 'four'],
  hintText: 'Put 2 into each x box: 2 + 2.',
};

export const SQUARING_QUESTIONS = {
  predictAddAt3: {
    id: 'q-sq-predict-add-3',
    prompt: 'If x becomes 3, how many pieces will x + x have?',
    expression: 'x + x (at x = 3)',
    expectedNumber: 3 + 3,
    acceptedText: ['6', 'six'],
    hintText: 'Two rows of 3 pieces: 3 + 3.',
  },
  predictMulAt3: {
    id: 'q-sq-predict-mul-3',
    prompt: 'Now predict the second tray: how many pieces are in x × x when x = 3?',
    expression: 'x × x (at x = 3)',
    expectedNumber: 3 * 3,
    acceptedText: ['9', 'nine'],
    hintText: 'Three rows of 3 pieces: 3 × 3.',
  },
  applyAddAt4: {
    id: 'q-sq-apply-add-4',
    prompt: 'Try one on your own. If x = 4, what is x + x?',
    expression: 'x + x (at x = 4)',
    expectedNumber: 4 + 4,
    acceptedText: ['8', 'eight'],
    hintText: 'Think of 2 rows with 4 pieces in each row.',
  },
} satisfies Record<string, QuestionSpec>;

export const DOUBLING_QUESTIONS = {
  identityChoice: {
    id: 'q-dbl-identity-choice',
    prompt: 'For every y, is y + y + y equal to 3y or y³? Test y = 2 first.',
    expression: 'y + y + y',
    acceptedText: ['3y', '3*y', '3 y'],
    hintText: 'At y = 2: 2 + 2 + 2 = 6, while 2³ = 2 × 2 × 2 = 8.',
  },
  testYAt2: {
    id: 'q-dbl-test-y-2',
    prompt: 'What is y + y + y when y = 2?',
    expression: 'y + y + y (at y = 2)',
    expectedNumber: 2 + 2 + 2,
    acceptedText: ['6', 'six'],
    hintText: 'Three copies of 2 added together: 2 + 2 + 2.',
  },
  applyTripleA4: {
    id: 'q-dbl-apply-a-4',
    prompt: 'Next try: if a = 4, what is a + a + a?',
    expression: 'a + a + a (at a = 4)',
    expectedNumber: 4 + 4 + 4,
    acceptedText: ['12', 'twelve'],
    hintText: 'Three copies of 4: 4 + 4 + 4.',
  },
} satisfies Record<string, QuestionSpec>;

export const GUESS_QUESTIONS = {
  combineAt2: {
    id: 'q-guess-combine-2',
    prompt: 'Put 2 pieces into each x slot. How many pieces altogether?',
    expression: 'x + x (at x = 2)',
    expectedNumber: 2 + 2,
    acceptedText: ['4', 'four'],
    hintText: 'Count 2 pieces in the first x and 2 pieces in the second x.',
  },
  tryAt3: {
    id: 'q-guess-try-3',
    prompt: 'Now try the same idea when x = 3. What is x + x?',
    expression: 'x + x (at x = 3)',
    expectedNumber: 3 + 3,
    acceptedText: ['6', 'six'],
    hintText: 'Two slots with 3 pieces each: 3 + 3.',
  },
} satisfies Record<string, QuestionSpec>;

export const NARRATION_CUES: Record<string, NarrationCue> = {
  'cue-sq-start': {
    id: 'cue-sq-start',
    spokenText:
      'Both trays have four pieces when x is two. Let us see what happens when x changes.',
    caption:
      'Both trays have 4 pieces when x = 2. Let’s see what happens when x changes.',
    audioFile: '/audio/cue-sq-start.wav',
    animationState: 'both-trays-at-2',
  },
  'cue-sq-predict-add': {
    id: 'cue-sq-predict-add',
    spokenText: 'If x becomes three, how many pieces will x plus x have?',
    caption: 'If x becomes 3, how many pieces will x + x have?',
    audioFile: '/audio/cue-sq-predict-add.wav',
    animationState: 'freeze-at-2-predict-add',
  },
  'cue-sq-reveal-add': {
    id: 'cue-sq-reveal-add',
    spokenText: 'Two rows, three in each. Three plus three makes six.',
    caption: 'Two rows, 3 in each. 3 + 3 = 6.',
    audioFile: '/audio/cue-sq-reveal-add.wav',
    animationState: 'reveal-left-3x2',
  },
  'cue-sq-predict-mul': {
    id: 'cue-sq-predict-mul',
    spokenText:
      'Now predict the second tray. How many pieces are in three rows of three?',
    caption:
      'Now predict the second tray. How many pieces are in 3 rows of 3?',
    audioFile: '/audio/cue-sq-predict-mul.wav',
    animationState: 'hold-right-predict-mul',
  },
  'cue-sq-compare': {
    id: 'cue-sq-compare',
    spokenText:
      'The first tray has six. The second has nine. What changed was the number of rows.',
    caption:
      'The first tray has 6. The second has 9. What changed was the number of rows.',
    audioFile: '/audio/cue-sq-compare.wav',
    animationState: 'compare-6-vs-9',
  },
  'cue-sq-apply': {
    id: 'cue-sq-apply',
    spokenText: 'Try one on your own. If x is four, what is x plus x?',
    caption: 'Try one on your own. If x = 4, what is x + x?',
    audioFile: '/audio/cue-sq-apply.wav',
    animationState: 'apply-x-4',
  },
  'cue-dbl-start': {
    id: 'cue-dbl-start',
    spokenText:
      'You added x to itself. Now test whether y plus y plus y equals three y or y cubed when y is two.',
    caption:
      'You added x to itself. Test whether y + y + y equals 3y or y³ when y = 2.',
    audioFile: '/audio/cue-dbl-start.wav',
    animationState: 'doubling-prompt',
  },
  'cue-dbl-reveal': {
    id: 'cue-dbl-reveal',
    spokenText:
      'Three groups of two make six, while two cubed is eight. Three y means three copies of y added together.',
    caption:
      '3 groups of 2 make 6, while 2³ = 8. 3y means three copies of y added together.',
    audioFile: '/audio/cue-dbl-reveal.wav',
    animationState: 'doubling-reveal',
  },
  'cue-dbl-apply': {
    id: 'cue-dbl-apply',
    spokenText: 'Try one more. If a is four, what is a plus a plus a?',
    caption: 'Try one more. If a = 4, what is a + a + a?',
    audioFile: '/audio/cue-dbl-apply.wav',
    animationState: 'doubling-apply',
  },
  'cue-guess-start': {
    id: 'cue-guess-start',
    spokenText:
      'Here are two slots marked x and x. Put two pieces in each slot and combine them.',
    caption:
      'Here are two slots marked x and x. Put 2 pieces in each slot and combine them.',
    audioFile: '/audio/cue-guess-start.wav',
    animationState: 'guess-slots-2',
  },
  'cue-guess-apply': {
    id: 'cue-guess-apply',
    spokenText: 'Now try the same idea when x is three.',
    caption: 'Now try the same idea when x = 3.',
    audioFile: '/audio/cue-guess-apply.wav',
    animationState: 'guess-slots-3',
  },
  'cue-unclear-prompt': {
    id: 'cue-unclear-prompt',
    spokenText:
      'Did you add x to itself, multiply x by itself, or try something else?',
    caption:
      'Did you add x to itself, multiply x by itself, or try something else?',
    audioFile: '/audio/cue-unclear-prompt.wav',
    animationState: 'clarify-route',
  },
};

export const TEACHING_POINTS: Record<'squaring' | 'doubling', TeachingPoint[]> = {
  squaring: [
    {
      id: 'tp-sq-1',
      whatAppears: 'Two trays at x = 2, each showing 4 pandan kueh pieces (2 + 2 and 2 × 2).',
      voiceLine: NARRATION_CUES['cue-sq-start'].spokenText,
      studentAction: 'Notice both expressions give 4 when x = 2, so the number 4 alone cannot tell them apart.',
    },
    {
      id: 'tp-sq-2',
      whatAppears: 'Left tray updates to 2 rows of 3 (3 + 3 = 6) while right tray stays waiting.',
      voiceLine: NARRATION_CUES['cue-sq-reveal-add'].spokenText,
      studentAction: 'Predict x + x at x = 3 first, then see 2 rows of 3.',
    },
    {
      id: 'tp-sq-3',
      whatAppears: 'Right tray reveals 3 rows of 3 (3 × 3 = 9) beside 2 rows of 3 (6).',
      voiceLine: NARRATION_CUES['cue-sq-compare'].spokenText,
      studentAction: 'Compare the number of rows, then apply x + x at x = 4.',
    },
  ],
  doubling: [
    {
      id: 'tp-dbl-1',
      whatAppears: 'Transfer question comparing y + y + y with 3y and y³.',
      voiceLine: NARRATION_CUES['cue-dbl-start'].spokenText,
      studentAction: 'Test y = 2 and choose between 3y and y³.',
    },
    {
      id: 'tp-dbl-2',
      whatAppears: 'Three groups of 2 pandan kueh (2 + 2 + 2 = 6) contrasted with 2³ = 8.',
      voiceLine: NARRATION_CUES['cue-dbl-reveal'].spokenText,
      studentAction: 'See why one counterexample disproves y³ and why 3y means 3 copies of y added.',
    },
    {
      id: 'tp-dbl-3',
      whatAppears: 'Fresh independent question: If a = 4, what is a + a + a?',
      voiceLine: NARRATION_CUES['cue-dbl-apply'].spokenText,
      studentAction: 'Compute 12 independently without trays.',
    },
  ],
};

const WORD_NUMBERS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

/**
 * Safely parse a numeric or word-number student response without using eval.
 */
export function parseNumericAnswer(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned in WORD_NUMBERS) {
    return WORD_NUMBERS[cleaned];
  }
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Validate a student answer against a QuestionSpec using exact arithmetic
 * and accepted representations (ignoring surrounding/internal spaces for algebra).
 */
export function validateAnswer(raw: string, spec: QuestionSpec): boolean {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return false;

  if (spec.expectedNumber !== undefined) {
    const parsed = parseNumericAnswer(trimmed);
    if (parsed !== null && parsed === spec.expectedNumber) {
      return true;
    }
  }

  if (spec.acceptedText) {
    const compact = trimmed.replace(/\s+/g, '');
    return spec.acceptedText.some(
      (acc) => acc.toLowerCase().replace(/\s+/g, '') === compact,
    );
  }

  return false;
}

/**
 * Explicit arithmetic verification helpers for tray counts and transfer checks.
 */
export function computeTrayCount(
  kind: 'x_plus_x' | 'x_times_x',
  x: number,
): { rows: number; cols: number; total: number } {
  if (kind === 'x_plus_x') {
    return { rows: 2, cols: x, total: x + x };
  }
  return { rows: x, cols: x, total: x * x };
}

export function computeTripleComparison(y: number): {
  threeY: number;
  yCubed: number;
} {
  return {
    threeY: y + y + y,
    yCubed: y * y * y,
  };
}
