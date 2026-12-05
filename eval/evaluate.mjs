/**
 * Developer-only Gemini Decisions API evaluation script.
 * Never bundled into the student client or Cloud Run image.
 *
 * Usage:
 *   GEMINI_API_KEY=... node eval/evaluate.mjs [fixtureId]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesPath = path.join(__dirname, 'fixtures.json');
const fixtures = JSON.parse(fs.readFileSync(fixturesPath, 'utf8'));

const targetId = process.argv[2];
const selected = targetId
  ? fixtures.filter((f) => f.id === targetId)
  : fixtures;

if (selected.length === 0) {
  console.error(`No fixture found matching "${targetId}".`);
  process.exit(1);
}

const CATEGORIES = [
  {
    id: 'doubling',
    description:
      'Doubling or repeated addition (e.g., adding x to itself, two lots of x, doubling).',
  },
  {
    id: 'squaring',
    description:
      'Squaring or multiplying x by itself (e.g., x squared, 2 times itself).',
  },
  {
    id: 'guess',
    description: 'Explicitly states that the answer was a guess.',
  },
  {
    id: 'unclear',
    description:
      'Unclear, silent, ambiguous, or conflicting methods (e.g., "I just knew", "double or square, not sure").',
  },
];

async function evaluateWithGeminiDecisions(fixture, apiKey) {
  // Use @google/genai if installed in eval/node_modules, otherwise direct v1beta REST call
  const promptText = [
    `Math question: ${fixture.question}`,
    `Student explanation: "${fixture.explanation}"`,
    '',
    'Allowed categories:',
    ...CATEGORIES.map((c) => `- ${c.id}: ${c.description}`),
  ].join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-decision-1:decide?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: promptText }] }],
          questions: [
            {
              id: 'method',
              prompt: 'Which of these methods does the explanation explicitly support?',
              choice: {
                options: CATEGORIES.map((c) => c.id),
              },
            },
          ],
        }),
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      return {
        status: 'unavailable',
        reason: `HTTP ${res.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = await res.json();
    const answer = data?.answers?.[0] ?? data?.decisions?.[0] ?? null;
    const chosen = answer?.choice?.selectedOption ?? answer?.selectedOption ?? 'unknown';
    const distribution = answer?.choice?.probabilities ?? answer?.probabilities ?? null;
    const confidence =
      distribution && typeof distribution === 'object' ? distribution[chosen] ?? null : null;

    const validLabels = new Set(CATEGORIES.map((c) => c.id));
    if (!validLabels.has(chosen)) {
      return {
        status: 'unknown',
        returnedChoice: String(chosen),
        confidence,
        distribution,
      };
    }

    return {
      status: 'ok',
      returnedChoice: chosen,
      confidence,
      distribution,
    };
  } catch (err) {
    return {
      status: 'unavailable',
      reason: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    console.log('Status: live evaluation unavailable (GEMINI_API_KEY is not set).');
    console.log('Sample expectations (not live model output):');
    for (const f of selected) {
      console.log(`- [${f.id}] "${f.explanation}" -> expected: ${f.expectedRoute}`);
    }
    return;
  }

  let matches = 0;
  let completed = 0;

  for (const f of selected) {
    const result = await evaluateWithGeminiDecisions(f, apiKey);
    if (result.status !== 'ok') {
      console.log(
        `[${f.id}] status=${result.status} expected=${f.expectedRoute} reason=${result.reason ?? result.returnedChoice}`,
      );
      continue;
    }

    completed += 1;
    const agreed = result.returnedChoice === f.expectedRoute;
    if (agreed) matches += 1;

    console.log(
      `[${f.id}] expected=${f.expectedRoute} returned=${result.returnedChoice} confidence=${
        result.confidence !== null ? result.confidence.toFixed(3) : 'n/a'
      } agreement=${agreed ? 'MATCH' : 'DISCREPANCY'}`,
    );
    if (result.distribution) {
      console.log(`   distribution: ${JSON.stringify(result.distribution)}`);
    }
  }

  console.log(`\nCompleted live calls: ${completed}/${selected.length}, agreements: ${matches}/${completed}`);
}

main();
