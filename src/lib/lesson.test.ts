import { describe, expect, it } from 'vitest';
import {
  DOUBLING_QUESTIONS,
  OPENING_QUESTION,
  SQUARING_QUESTIONS,
  computeTrayCount,
  computeTripleComparison,
  validateAnswer,
} from '../data/lesson';
import { classifyExplanation } from './classifier';
import {
  decryptProgressPayload,
  encryptProgressPayload,
  generateRecoveryCode,
  type SavedProgressRecord,
} from './encryptedProgress';
import {
  buildDefaultNotes,
  confirmExplanation,
  createInitialState,
  getVisibleCue,
  isPredictionRevealed,
} from './lessonState';

describe('Lesson arithmetic and answer validation', () => {
  it('validates opening and follow-up answers safely with whitespace/word equivalents', () => {
    expect(validateAnswer(' 4 ', OPENING_QUESTION)).toBe(true);
    expect(validateAnswer('four', OPENING_QUESTION)).toBe(true);
    expect(validateAnswer('5', OPENING_QUESTION)).toBe(false);

    expect(validateAnswer('6', SQUARING_QUESTIONS.predictAddAt3)).toBe(true);
    expect(validateAnswer('9', SQUARING_QUESTIONS.predictMulAt3)).toBe(true);
    expect(validateAnswer('8', SQUARING_QUESTIONS.applyAddAt4)).toBe(true);
    expect(validateAnswer('3 y', DOUBLING_QUESTIONS.identityChoice)).toBe(true);
    expect(validateAnswer('12', DOUBLING_QUESTIONS.applyTripleA4)).toBe(true);
  });

  it('computes exact tray piece counts and triple comparison values', () => {
    expect(computeTrayCount('x_plus_x', 2).total).toBe(4);
    expect(computeTrayCount('x_times_x', 2).total).toBe(4);
    expect(computeTrayCount('x_plus_x', 3)).toEqual({ rows: 2, cols: 3, total: 6 });
    expect(computeTrayCount('x_times_x', 3)).toEqual({ rows: 3, cols: 3, total: 9 });
    expect(computeTripleComparison(2)).toEqual({ threeY: 6, yCubed: 8 });
  });
});

describe('Four-route explanation classifier', () => {
  it('routes doubling and squaring explanations to distinct routes', () => {
    expect(classifyExplanation('I doubled it').route).toBe('doubling');
    expect(classifyExplanation('I added two to itself').route).toBe('doubling');
    expect(classifyExplanation('two lots of x').route).toBe('doubling');

    expect(classifyExplanation('I squared it').route).toBe('squaring');
    expect(classifyExplanation('I did two times itself').route).toBe('squaring');
  });

  it('handles negation, explicit guess, silence, and conflicting statements', () => {
    expect(classifyExplanation("I didn't square it, I added it twice").route).toBe('doubling');
    expect(classifyExplanation("I doubled it, I didn't square it.").route).toBe('doubling');
    expect(classifyExplanation('I guessed').route).toBe('guess');

    expect(classifyExplanation('').route).toBe('unclear');
    expect(classifyExplanation('I just knew').route).toBe('unclear');
    expect(classifyExplanation('times').route).toBe('unclear');
    expect(classifyExplanation("double or square, I'm not sure").route).toBe('unclear');
  });
});

describe('Prediction gating and explanation revision invalidation', () => {
  it('keeps hidden answers out of captions and unrevealed states before prediction', () => {
    const initial = createInitialState();
    const sq = confirmExplanation(initial, 'I squared it');
    expect(sq.route).toBe('squaring');
    expect(sq.squaringStep).toBe('start');
    expect(isPredictionRevealed(sq, 'sq-add-3')).toBe(false);
    expect(isPredictionRevealed(sq, 'sq-mul-3')).toBe(false);

    const predictAddState = { ...sq, squaringStep: 'predict-add' as const };
    const cue = getVisibleCue(predictAddState);
    expect(cue?.caption).not.toContain('6');
    expect(cue?.caption).not.toContain('9');
    expect(isPredictionRevealed(predictAddState, 'sq-add-3')).toBe(false);

    const revealAddState = { ...sq, squaringStep: 'reveal-add' as const };
    expect(isPredictionRevealed(revealAddState, 'sq-add-3')).toBe(true);
    expect(isPredictionRevealed(revealAddState, 'sq-mul-3')).toBe(false);
  });

  it('increments revision and clears old hints/notes when explanation changes', () => {
    const s1 = confirmExplanation(createInitialState(), 'I squared it');
    const modified = { ...s1, hintUsed: true, squaringStep: 'compare' as const };
    const s2 = confirmExplanation(modified, 'I added x to itself');

    expect(s2.revision).toBeGreaterThan(s1.revision);
    expect(s2.route).toBe('doubling');
    expect(s2.hintUsed).toBe(false);
    expect(s2.nextQuestionPrompt).toContain('a + a + a');

    const notes = buildDefaultNotes(s2);
    expect(notes.whatITried).toContain('adding x to itself');
    expect(notes.whatITried).not.toContain('squaring');
  });
});

describe('Encrypted same-device progress storage', () => {
  it('encrypts with a high-entropy code, rejects wrong codes, and round-trips on right code', async () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}(-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}){3}$/);

    const record: SavedProgressRecord = {
      lessonVersion: '1.0.0',
      savedAt: '2026-12-05T11:00:00.000Z',
      route: 'doubling',
      hintUsed: false,
      notes: {
        whatITried: 'Tested y = 2',
        whatHelped: 'Saw 6 vs 8',
        nextTime: 'Try a = 4',
      },
      nextQuestionPrompt: 'If a = 4, what is a + a + a?',
      nextQuestionAnswer: 12,
    };

    const envelope1 = await encryptProgressPayload(record, code);
    const envelope2 = await encryptProgressPayload(record, code);
    expect(envelope1).not.toBe(envelope2); // fresh salt and IV per write
    expect(envelope1).not.toContain(code);
    expect(envelope1).not.toContain('Tested y = 2');

    await expect(decryptProgressPayload(envelope1, 'WRONG-CODE-1234-5678')).rejects.toThrow();

    const unlocked = await decryptProgressPayload(envelope1, code);
    expect(unlocked.notes.whatITried).toBe('Tested y = 2');
    expect(unlocked.nextQuestionAnswer).toBe(12);
  });
});
