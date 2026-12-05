import { describe, expect, it } from 'vitest';
import { sampleTutorMotion, type TutorCue, type TutorPose } from './tutorMotion';

const STANDARD_CUES: readonly TutorCue[] = [
  [0, 'X'],
  [120, 'D'],
  [280, 'B'],
  [440, 'X'],
];

describe('sampleTutorMotion', () => {
  it('returns neutral X for empty cues and negative or nonfinite positions', () => {
    const neutral = { from: 'X', to: 'X', mix: 0 };
    expect(sampleTutorMotion([], 0)).toEqual(neutral);
    expect(sampleTutorMotion([], 150)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, -1)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, -0.001)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, Number.NaN)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, Number.POSITIVE_INFINITY)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, Number.NEGATIVE_INFINITY)).toEqual(neutral);
  });

  it('keeps leading and trailing silence visually neutral X', () => {
    const neutral = { from: 'X', to: 'X', mix: 0 };
    expect(sampleTutorMotion(STANDARD_CUES, 0)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, 50)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, 90)).toEqual(neutral);

    expect(sampleTutorMotion(STANDARD_CUES, 470)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, 600)).toEqual(neutral);
    expect(sampleTutorMotion(STANDARD_CUES, 10_000)).toEqual(neutral);

    expect(sampleTutorMotion([[0, 'X']], 0)).toEqual(neutral);
    expect(sampleTutorMotion([[0, 'X']], 500)).toEqual(neutral);
  });

  it('uses smoothstep centered around each pose change within 50-75ms total duration', () => {
    // Boundary at 280ms between two 160ms cues -> full 60ms centered transition [250, 310]
    expect(sampleTutorMotion(STANDARD_CUES, 250)).toEqual({ from: 'D', to: 'D', mix: 0 });
    expect(sampleTutorMotion(STANDARD_CUES, 310)).toEqual({ from: 'B', to: 'B', mix: 0 });

    const atQuarter = sampleTutorMotion(STANDARD_CUES, 265);
    const atCenter = sampleTutorMotion(STANDARD_CUES, 280);
    const atThreeQuarter = sampleTutorMotion(STANDARD_CUES, 295);

    expect(atQuarter.from).toBe('D');
    expect(atQuarter.to).toBe('B');
    expect(atQuarter.mix).toBeCloseTo(0.15625, 6);

    expect(atCenter).toEqual({ from: 'D', to: 'B', mix: 0.5 });

    expect(atThreeQuarter.from).toBe('D');
    expect(atThreeQuarter.to).toBe('B');
    expect(atThreeQuarter.mix).toBeCloseTo(0.84375, 6);

    // Smoothstep symmetry around center
    for (const delta of [5, 12, 20, 27]) {
      const before = sampleTutorMotion(STANDARD_CUES, 280 - delta);
      const after = sampleTutorMotion(STANDARD_CUES, 280 + delta);
      expect(before.from).toBe('D');
      expect(before.to).toBe('B');
      expect(after.from).toBe('D');
      expect(after.to).toBe('B');
      expect(before.mix + after.mix).toBeCloseTo(1, 10);
    }
  });

  it('smoothly co-articulates across leading and trailing silence boundaries', () => {
    // Entering speech at 120ms: [90, 150]
    const entering = sampleTutorMotion(STANDARD_CUES, 120);
    expect(entering).toEqual({ from: 'X', to: 'D', mix: 0.5 });
    expect(sampleTutorMotion(STANDARD_CUES, 105).mix).toBeCloseTo(0.15625, 6);
    expect(sampleTutorMotion(STANDARD_CUES, 135).mix).toBeCloseTo(0.84375, 6);
    expect(sampleTutorMotion(STANDARD_CUES, 150)).toEqual({ from: 'D', to: 'D', mix: 0 });

    // Exiting speech at 440ms: [410, 470]
    const exiting = sampleTutorMotion(STANDARD_CUES, 440);
    expect(exiting).toEqual({ from: 'B', to: 'X', mix: 0.5 });
    expect(sampleTutorMotion(STANDARD_CUES, 425).mix).toBeCloseTo(0.15625, 6);
    expect(sampleTutorMotion(STANDARD_CUES, 455).mix).toBeCloseTo(0.84375, 6);
    expect(sampleTutorMotion(STANDARD_CUES, 470)).toEqual({ from: 'X', to: 'X', mix: 0 });
  });

  it('bounds transition windows by adjacent intervals so fast consonants remain clearly visible', () => {
    // 40ms fast consonant 'F' flanked by 160ms vowels 'D' and 'C'
    const cues: readonly TutorCue[] = [
      [0, 'X'],
      [100, 'D'],
      [260, 'F'],
      [300, 'C'],
      [460, 'X'],
    ];

    // Centered transition around 260ms and 300ms is bounded so 'F' holds cleanly around its 280ms midpoint
    expect(sampleTutorMotion(cues, 260)).toEqual({ from: 'D', to: 'F', mix: 0.5 });
    expect(sampleTutorMotion(cues, 275)).toEqual({ from: 'F', to: 'F', mix: 0 });
    expect(sampleTutorMotion(cues, 280)).toEqual({ from: 'F', to: 'F', mix: 0 });
    expect(sampleTutorMotion(cues, 285)).toEqual({ from: 'F', to: 'F', mix: 0 });
    expect(sampleTutorMotion(cues, 300)).toEqual({ from: 'F', to: 'C', mix: 0.5 });

    // Back-to-back fast consonants (30ms 'A' and 35ms 'G') both reach full pure pose without overlapping blends
    const rapidCues: readonly TutorCue[] = [
      [0, 'X'],
      [100, 'E'],
      [250, 'A'],
      [280, 'G'],
      [315, 'H'],
      [450, 'X'],
    ];
    expect(sampleTutorMotion(rapidCues, 265)).toEqual({ from: 'A', to: 'A', mix: 0 });
    expect(sampleTutorMotion(rapidCues, 280)).toEqual({ from: 'A', to: 'G', mix: 0.5 });
    expect(sampleTutorMotion(rapidCues, 297.5)).toEqual({ from: 'G', to: 'G', mix: 0 });
  });

  it('never leaks co-articulation before 0ms on very short leading silence', () => {
    const shortLead: readonly TutorCue[] = [
      [0, 'X'],
      [12, 'C'],
      [200, 'X'],
    ];
    expect(sampleTutorMotion(shortLead, 0)).toEqual({ from: 'X', to: 'X', mix: 0 });
    expect(sampleTutorMotion(shortLead, 5)).toEqual({ from: 'X', to: 'X', mix: 0 });
    expect(sampleTutorMotion(shortLead, 12)).toEqual({ from: 'X', to: 'C', mix: 0.5 });
  });

  it('collapses repeated identical poses and duplicate timestamps consistently', () => {
    const redundant: readonly TutorCue[] = [
      [0, 'X'],
      [60, 'X'],
      [150, 'B'],
      [150, 'E'],
      [210, 'E'],
      [350, 'X'],
    ];
    const simplified: readonly TutorCue[] = [
      [0, 'X'],
      [150, 'E'],
      [350, 'X'],
    ];

    for (let t = 0; t <= 420; t += 7) {
      expect(sampleTutorMotion(redundant, t)).toEqual(sampleTutorMotion(simplified, t));
    }
  });

  it('handles non-zero first cue gracefully with implicit leading silence', () => {
    const delayed: readonly TutorCue[] = [
      [100, 'C'],
      [260, 'X'],
    ];
    const explicit: readonly TutorCue[] = [
      [0, 'X'],
      [100, 'C'],
      [260, 'X'],
    ];
    for (let t = 0; t <= 320; t += 10) {
      expect(sampleTutorMotion(delayed, t)).toEqual(sampleTutorMotion(explicit, t));
    }
  });

  it('is stateless and deterministic across replay and arbitrary seeking', () => {
    const probes = [0, 95, 120, 145, 200, 265, 280, 295, 380, 440, 469, 470, 900];
    const firstPass = probes.map((t) => sampleTutorMotion(STANDARD_CUES, t));

    // Seek backwards, jump randomly, and replay from start
    const scrambled = [440, 120, 900, 0, 295, 265, 145, 280];
    for (const t of scrambled) {
      const idx = probes.indexOf(t);
      expect(sampleTutorMotion(STANDARD_CUES, t)).toEqual(firstPass[idx]);
    }

    const replayPass = probes.map((t) => sampleTutorMotion(STANDARD_CUES, t));
    expect(replayPass).toEqual(firstPass);
  });

  it('maintains mix invariants and continuity across all poses A-H and X', () => {
    const allPoses: readonly TutorPose[] = ['X', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X'];
    const cues: TutorCue[] = allPoses.map((pose, index) => [index * 100, pose] as const);

    for (let t = 0; t <= 1050; t += 1) {
      const sample = sampleTutorMotion(cues, t);
      expect(Number.isFinite(sample.mix)).toBe(true);
      expect(sample.mix).toBeGreaterThanOrEqual(0);
      expect(sample.mix).toBeLessThanOrEqual(1);
      if (sample.from === sample.to) {
        expect(sample.mix).toBe(0);
      } else {
        expect(sample.mix).toBeGreaterThan(0);
        expect(sample.mix).toBeLessThan(1);
      }
    }
  });
});
