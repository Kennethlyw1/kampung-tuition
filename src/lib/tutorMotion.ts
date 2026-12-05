export type TutorPose = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'X';

export type TutorCue = readonly [startMs: number, pose: TutorPose];

const NEUTRAL_POSE: TutorPose = 'X';
const TARGET_TRANSITION_MS = 60;
const TARGET_HALF_TRANSITION_MS = TARGET_TRANSITION_MS / 2;
const MAX_INTERVAL_HALF_RATIO = 0.35;

function smoothstep(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

function transitionHalfWidth(prevDurationMs: number, nextDurationMs: number): number {
  const limitingDurationMs = Math.min(prevDurationMs, nextDurationMs);
  if (limitingDurationMs <= 0) return 0;
  return Math.min(TARGET_HALF_TRANSITION_MS, limitingDurationMs * MAX_INTERVAL_HALF_RATIO);
}

function blendPoses(
  from: TutorPose,
  to: TutorPose,
  positionMs: number,
  boundaryMs: number,
  halfWidthMs: number,
): { from: TutorPose; to: TutorPose; mix: number } {
  const mix = smoothstep((positionMs - (boundaryMs - halfWidthMs)) / (2 * halfWidthMs));
  if (mix <= 0) return { from, to: from, mix: 0 };
  if (mix >= 1) return { from: to, to, mix: 0 };
  return { from, to, mix };
}

function prevTimestampLastIndex(cues: readonly TutorCue[], index: number): number {
  const startMs = cues[index][0];
  let cursor = index - 1;
  while (cursor >= 0 && cues[cursor][0] === startMs) {
    cursor -= 1;
  }
  return cursor;
}

function nextTimestampLastIndex(cues: readonly TutorCue[], index: number): number {
  let cursor = index + 1;
  if (cursor >= cues.length) return -1;
  const nextMs = cues[cursor][0];
  while (cursor + 1 < cues.length && cues[cursor + 1][0] === nextMs) {
    cursor += 1;
  }
  return cursor;
}

function findRunStart(
  cues: readonly TutorCue[],
  endIndex: number,
  pose: TutorPose,
): { startMs: number; prevIndex: number } {
  let startMs = cues[endIndex][0];
  let prevIndex = prevTimestampLastIndex(cues, endIndex);
  while (prevIndex >= 0 && cues[prevIndex][1] === pose) {
    startMs = cues[prevIndex][0];
    prevIndex = prevTimestampLastIndex(cues, prevIndex);
  }
  if (prevIndex === -1 && pose === NEUTRAL_POSE && startMs > 0) {
    startMs = 0;
  }
  return { startMs, prevIndex };
}

function findRunEnd(
  cues: readonly TutorCue[],
  startIndex: number,
  pose: TutorPose,
): { endMs: number; nextIndex: number } {
  let nextIndex = nextTimestampLastIndex(cues, startIndex);
  while (nextIndex !== -1 && cues[nextIndex][1] === pose) {
    nextIndex = nextTimestampLastIndex(cues, nextIndex);
  }
  if (nextIndex === -1) {
    return { endMs: Infinity, nextIndex: -1 };
  }
  return { endMs: cues[nextIndex][0], nextIndex };
}

export function sampleTutorMotion(
  cues: readonly TutorCue[],
  positionMs: number,
): { from: TutorPose; to: TutorPose; mix: number } {
  if (cues.length === 0 || !Number.isFinite(positionMs) || positionMs < 0) {
    return { from: NEUTRAL_POSE, to: NEUTRAL_POSE, mix: 0 };
  }

  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cues[mid][0] <= positionMs) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const activeIndex = lo - 1;

  let curPose: TutorPose;
  let curStart: number;
  let curEnd: number;
  let hasPrev = false;
  let prevPose: TutorPose = NEUTRAL_POSE;
  let prevStart = 0;
  let hasNext = false;
  let nextPose: TutorPose = NEUTRAL_POSE;
  let nextEnd = Infinity;

  if (activeIndex === -1) {
    curPose = NEUTRAL_POSE;
    curStart = 0;
    const { endMs, nextIndex } = findRunEnd(cues, -1, NEUTRAL_POSE);
    curEnd = endMs;
    if (nextIndex !== -1) {
      hasNext = true;
      nextPose = cues[nextIndex][1];
      nextEnd = findRunEnd(cues, nextIndex, nextPose).endMs;
    }
  } else {
    curPose = cues[activeIndex][1];
    const startRun = findRunStart(cues, activeIndex, curPose);
    curStart = startRun.startMs;

    if (startRun.prevIndex >= 0) {
      hasPrev = true;
      prevPose = cues[startRun.prevIndex][1];
      prevStart = findRunStart(cues, startRun.prevIndex, prevPose).startMs;
    } else if (curStart > 0 && curPose !== NEUTRAL_POSE) {
      hasPrev = true;
      prevPose = NEUTRAL_POSE;
      prevStart = 0;
    }

    const endRun = findRunEnd(cues, activeIndex, curPose);
    curEnd = endRun.endMs;
    if (endRun.nextIndex !== -1) {
      hasNext = true;
      nextPose = cues[endRun.nextIndex][1];
      nextEnd = findRunEnd(cues, endRun.nextIndex, nextPose).endMs;
    }
  }

  const curDuration = curEnd - curStart;

  if (hasPrev) {
    const leftHalf = transitionHalfWidth(curStart - prevStart, curDuration);
    if (leftHalf > 0 && positionMs < curStart + leftHalf) {
      return blendPoses(prevPose, curPose, positionMs, curStart, leftHalf);
    }
  }

  if (hasNext) {
    const rightHalf = transitionHalfWidth(curDuration, nextEnd - curEnd);
    if (rightHalf > 0 && positionMs > curEnd - rightHalf) {
      return blendPoses(curPose, nextPose, positionMs, curEnd, rightHalf);
    }
  }

  return { from: curPose, to: curPose, mix: 0 };
}
