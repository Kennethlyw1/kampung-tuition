import {
  NARRATION_CUES,
  type NarrationCue,
  type ReasoningRoute,
} from '../data/lesson';
import { classifyExplanation } from './classifier';

export type Screen = 'opening' | 'explanation' | 'teaching' | 'checkpoint' | 'resume';

export type SquaringStep =
  | 'start'
  | 'predict-add'
  | 'reveal-add'
  | 'predict-mul'
  | 'compare'
  | 'apply';

export type DoublingStep = 'predict' | 'reveal' | 'apply';

export type GuessStep = 'slots-2' | 'apply-3';

export interface CheckpointNotes {
  whatITried: string;
  whatHelped: string;
  nextTime: string;
}

export interface LessonState {
  screen: Screen;
  revision: number;
  openingAnswer: string;
  openingSupportUsed: boolean;
  openingWorkedShown: boolean;
  explanationText: string;
  route: ReasoningRoute | null;
  routeReasonSummary: string;
  routeEvidence: string[];
  squaringStep: SquaringStep;
  doublingStep: DoublingStep;
  doublingChoice: '3y' | 'y3' | null;
  guessStep: GuessStep;
  guessSlotA: number;
  guessSlotB: number;
  hintUsed: boolean;
  activeCueId: string | null;
  checkpointNotes: CheckpointNotes;
  nextQuestionPrompt: string;
  nextQuestionAnswer: number;
}

export function createInitialState(): LessonState {
  return {
    screen: 'opening',
    revision: 1,
    openingAnswer: '',
    openingSupportUsed: false,
    openingWorkedShown: false,
    explanationText: '',
    route: null,
    routeReasonSummary: '',
    routeEvidence: [],
    squaringStep: 'start',
    doublingStep: 'predict',
    doublingChoice: null,
    guessStep: 'slots-2',
    guessSlotA: 0,
    guessSlotB: 0,
    hintUsed: false,
    activeCueId: null,
    checkpointNotes: {
      whatITried: '',
      whatHelped: '',
      nextTime: '',
    },
    nextQuestionPrompt: 'If x = 4, what is x + x?',
    nextQuestionAnswer: 8,
  };
}

export function getCueIdForState(state: LessonState): string | null {
  if (state.screen !== 'teaching' || !state.route) return null;

  switch (state.route) {
    case 'squaring': {
      const map: Record<SquaringStep, string> = {
        start: 'cue-sq-start',
        'predict-add': 'cue-sq-predict-add',
        'reveal-add': 'cue-sq-reveal-add',
        'predict-mul': 'cue-sq-predict-mul',
        compare: 'cue-sq-compare',
        apply: 'cue-sq-apply',
      };
      return map[state.squaringStep];
    }
    case 'doubling': {
      const map: Record<DoublingStep, string> = {
        predict: 'cue-dbl-start',
        reveal: 'cue-dbl-reveal',
        apply: 'cue-dbl-apply',
      };
      return map[state.doublingStep];
    }
    case 'guess': {
      return state.guessStep === 'slots-2' ? 'cue-guess-start' : 'cue-guess-apply';
    }
    case 'unclear':
      return 'cue-unclear-prompt';
  }
}

export function getVisibleCue(state: LessonState): NarrationCue | null {
  const cueId = getCueIdForState(state);
  if (!cueId) return null;
  return NARRATION_CUES[cueId] ?? null;
}

/**
 * Confirm or re-confirm an explanation. Increments revision so any stale
 * timers, audio, or animations from an earlier route are invalidated, and
 * resets derived hints/notes/steps cleanly.
 */
export function confirmExplanation(
  state: LessonState,
  explanationText: string,
): LessonState {
  const result = classifyExplanation(explanationText);
  const nextRevision = state.revision + 1;

  const nextState: LessonState = {
    ...state,
    screen: 'teaching',
    revision: nextRevision,
    explanationText: explanationText.trim(),
    route: result.route,
    routeReasonSummary: result.reasonSummary,
    routeEvidence: result.evidence,
    squaringStep: 'start',
    doublingStep: 'predict',
    doublingChoice: null,
    guessStep: 'slots-2',
    guessSlotA: 0,
    guessSlotB: 0,
    hintUsed: false,
    checkpointNotes: {
      whatITried: '',
      whatHelped: '',
      nextTime: '',
    },
    nextQuestionPrompt:
      result.route === 'doubling'
        ? 'If a = 4, what is a + a + a?'
        : 'If x = 4, what is x + x?',
    nextQuestionAnswer: result.route === 'doubling' ? 12 : 8,
  };

  nextState.activeCueId = getCueIdForState(nextState);
  return nextState;
}

/**
 * Build honest, non-judgmental default notes for the Checkpoint screen
 * based strictly on the route and hint usage of the current revision.
 */
export function buildDefaultNotes(state: LessonState): CheckpointNotes {
  const hintNote = state.hintUsed
    ? 'Used a visual grouping hint when checking the answer.'
    : 'Worked through the check without requesting a hint.';

  switch (state.route) {
    case 'squaring':
      return {
        whatITried:
          'Started with x + x = 4 at x = 2 and noticed my first explanation sounded like squaring.',
        whatHelped:
          'At x = 3 I compared two groups of three (6) with three groups of three (9).',
        nextTime: `Next time I want to try a new value without the trays. (${hintNote})`,
      };
    case 'doubling':
      return {
        whatITried:
          'Explained x + x as adding x to itself, then tested y + y + y against 3y and y³ at y = 2.',
        whatHelped:
          'Three groups of 2 make 6 while 2³ = 8, so one counterexample rules out y³.',
        nextTime: `Next time I want to try a = 4 in a + a + a without hints. (${hintNote})`,
      };
    case 'guess':
      return {
        whatITried: 'Guessed 4 at x = 2 and then built two equal x slots.',
        whatHelped:
          'Putting 2 pieces into each x slot and then 3 into each slot showed x + x is two copies of x.',
        nextTime: `Next time I want to try x + x at x = 4 on my own. (${hintNote})`,
      };
    default:
      return {
        whatITried: 'Checked x + x = 4 at x = 2.',
        whatHelped: 'Explained my steps aloud and in writing.',
        nextTime: `Next time I want to try another value of x. (${hintNote})`,
      };
  }
}

/**
 * Prediction-gating check: returns true only when the hidden result for the
 * given stage is allowed to be shown in UI, captions, or alt text.
 */
export function isPredictionRevealed(
  state: LessonState,
  target: 'sq-add-3' | 'sq-mul-3' | 'dbl-compare',
): boolean {
  if (target === 'sq-add-3') {
    return (
      state.route === 'squaring' &&
      (state.squaringStep === 'reveal-add' ||
        state.squaringStep === 'predict-mul' ||
        state.squaringStep === 'compare' ||
        state.squaringStep === 'apply')
    );
  }
  if (target === 'sq-mul-3') {
    return (
      state.route === 'squaring' &&
      (state.squaringStep === 'compare' || state.squaringStep === 'apply')
    );
  }
  if (target === 'dbl-compare') {
    return (
      state.route === 'doubling' &&
      (state.doublingStep === 'reveal' || state.doublingStep === 'apply')
    );
  }
  return false;
}
