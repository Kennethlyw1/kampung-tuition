import type { ReasoningRoute } from '../data/lesson';

export interface ClassificationResult {
  route: ReasoningRoute;
  reasonSummary: string;
  evidence: string[];
}

const UNCERTAINTY_PATTERNS = [
  /\bnot\s+sure\b/i,
  /\bunsure\b/i,
  /\bdon'?t\s+know\b/i,
  /\bno\s+idea\b/i,
  /\bjust\s+knew\b/i,
  /\bcan'?t\s+remember\b/i,
  /\beither\b/i,
];

const GUESS_PATTERNS = [
  /\bguess(?:ed|ing)?\b/i,
  /\btook\s+a\s+guess\b/i,
  /\brandom(?:ly)?\b/i,
];

const NEGATED_SQUARING_PATTERNS = [
  /\b(?:didn'?t|did\s+not|wasn'?t|was\s+not|never|not)\s+(?:square|squared)\b/i,
  /\b(?:didn'?t|did\s+not|not)\s+multiply\s+(?:it|x|two|2)\s+by\s+itself\b/i,
  /\b(?:didn'?t|did\s+not|not)\s+(?:do|use)\s+(?:two|2|x)\s+times\s+itself\b/i,
];

const NEGATED_DOUBLING_PATTERNS = [
  /\b(?:didn'?t|did\s+not|wasn'?t|was\s+not|never|not)\s+(?:double|doubled)\b/i,
  /\b(?:didn'?t|did\s+not|not)\s+add\s+(?:it|x|two|2)\s+to\s+itself\b/i,
  /\b(?:didn'?t|did\s+not|not)\s+add\s+(?:it\s+)?twice\b/i,
];

const DOUBLING_PATTERNS = [
  /\bdoubl(?:e|ed|ing)\b/i,
  /\badd(?:ed|ing)?\s+(?:two|2|x|it)\s+to\s+(?:itself|two|2|x)\b/i,
  /\badd(?:ed|ing)?\s+(?:it\s+)?twice\b/i,
  /\b(?:two|2)\s+(?:lots|copies|groups)\s+of\s+(?:x|two|2)\b/i,
  /\btwice\b/i,
  /\brepeated\s+addition\b/i,
  /\b(?:2|two)\s*(?:\+|plus)\s*(?:2|two)\b/i,
  /\bx\s*(?:\+|plus)\s*x\b/i,
];

const SQUARING_PATTERNS = [
  /\bsquar(?:e|ed|ing)\b/i,
  /\b(?:two|2|x|it)\s+times\s+itself\b/i,
  /\bmultipl(?:y|ied|ying)\s+(?:two|2|x|it)\s+by\s+itself\b/i,
  /\bx\s*(?:×|\*|times)\s*x\b/i,
  /\b(?:2|two)\s*(?:×|\*|times)\s*(?:2|two)\b/i,
  /\bpower\s+of\s+(?:2|two)\b/i,
];

function stripMatched(text: string, patterns: RegExp[]): { cleaned: string; matched: boolean } {
  let cleaned = text;
  let matched = false;
  for (const p of patterns) {
    if (p.test(cleaned)) {
      matched = true;
      cleaned = cleaned.replace(new RegExp(p.source, 'gi'), ' ');
    }
  }
  return { cleaned, matched };
}

/**
 * Deterministic, auditable local classifier for the 4 lesson routes.
 * Handles negation, conflicting statements, guesses, and silence/ambiguity.
 */
export function classifyExplanation(rawInput: string): ClassificationResult {
  const text = rawInput.trim();

  if (!text || /^[\s.?…,!]+$/.test(text) || /^(?:um+|uh+|er+|hmm+)$/i.test(text)) {
    return {
      route: 'unclear',
      reasonSummary:
        'No clear method was stated yet, so we ask how you worked it out before choosing a practice path.',
      evidence: ['empty or non-verbal response'],
    };
  }

  // Strip negated clauses first so "I didn't square it, I doubled it" doesn't trigger squaring.
  const negSq = stripMatched(text, NEGATED_SQUARING_PATTERNS);
  const negDbl = stripMatched(negSq.cleaned, NEGATED_DOUBLING_PATTERNS);
  const remaining = negDbl.cleaned;

  const hasDoubling = DOUBLING_PATTERNS.some((p) => p.test(remaining));
  const hasSquaring = SQUARING_PATTERNS.some((p) => p.test(remaining));
  const hasGuess = GUESS_PATTERNS.some((p) => p.test(remaining));
  const hasUncertainty = UNCERTAINTY_PATTERNS.some((p) => p.test(remaining));

  // Conflicting signals (e.g. "double or square, I'm not sure") -> unclear
  if ((hasDoubling && hasSquaring) || (hasUncertainty && !hasGuess)) {
    return {
      route: 'unclear',
      reasonSummary:
        'Your explanation mentioned more than one idea or uncertainty, so we check which method you meant first.',
      evidence: [
        hasDoubling ? 'doubling phrasing' : '',
        hasSquaring ? 'squaring phrasing' : '',
        hasUncertainty ? 'uncertainty phrasing' : '',
      ].filter(Boolean),
    };
  }

  // Bare "times" or "multiply" without "itself" or numbers is ambiguous
  if (!hasDoubling && !hasSquaring && !hasGuess && /\b(?:times|multipl(?:y|ied))\b/i.test(remaining)) {
    return {
      route: 'unclear',
      reasonSummary:
        'Saying "times" alone could mean 2 × x or x × x, so we ask which one you meant.',
      evidence: ['ambiguous multiplication word'],
    };
  }

  if (hasGuess && !hasDoubling && !hasSquaring) {
    return {
      route: 'guess',
      reasonSummary:
        'You mentioned guessing, so we start with two x slots where you can place pieces and combine them.',
      evidence: ['explicit guess'],
    };
  }

  if (hasDoubling) {
    return {
      route: 'doubling',
      reasonSummary:
        'You explained adding x to itself (doubling), so we move to a transfer question comparing 3y and y³.',
      evidence: [
        'repeated addition / doubling',
        negSq.matched ? 'negated squaring' : '',
      ].filter(Boolean),
    };
  }

  if (hasSquaring) {
    return {
      route: 'squaring',
      reasonSummary:
        'You explained squaring or multiplying by itself, so we compare x + x and x × x side by side at x = 3.',
      evidence: [
        'squaring / multiplying by itself',
        negDbl.matched ? 'negated doubling' : '',
      ].filter(Boolean),
    };
  }

  return {
    route: 'unclear',
    reasonSummary:
      'We could not tell whether you added x to itself or multiplied x by itself, so we ask you to clarify.',
    evidence: ['no specific method matched'],
  };
}
