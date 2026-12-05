import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

// Usage: node scripts/generate-tutor-cues.mjs /path/to/rhubarb [--phonetic-only]
// Requires local Rhubarb Lip Sync 1.14 and ffmpeg. Audio processing stays on this machine.
const [rhubarbArgument, option, ...extras] = process.argv.slice(2);
if (!rhubarbArgument || (option && option !== '--phonetic-only') || extras.length) {
  process.stderr.write('Usage: node scripts/generate-tutor-cues.mjs <rhubarb-executable> [--phonetic-only]\n');
  process.exit(1);
}

const run = promisify(execFile);
const rhubarb = resolve(rhubarbArgument);
const phoneticOnly = option === '--phonetic-only';
const projectPath = fileURLToPath(new URL('../', import.meta.url));
const audioPath = join(projectPath, 'public', 'oral-audio');
const outputPath = join(projectPath, 'public', 'oral-animation', 'tutor-cues.json');
const supportedPoses = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X']);
const silenceFilter = 'silencedetect=noise=-60dB:d=0.075';
const silencePaddingMs = 20;
const audioNames = (await readdir(audioPath)).filter((name) => name.endsWith('.mp3')).sort();
if (audioNames.length === 0) throw new Error('No bundled oral audio was found.');

const followUps = JSON.parse(await readFile(join(projectPath, 'src', 'data', 'bundledFollowUpAudio.json'), 'utf8'));
const englishDialog = new Map(followUps.filter(({ lang }) => lang === 'en').map(({ file, text }) => [file, text]));
const temporaryRoot = await realpath(tmpdir());
const temporaryPath = await realpath(await mkdtemp(join(temporaryRoot, 'kampung-oral-cues-')));
const stagedOutput = `${outputPath}.${process.pid}.tmp`;
const results = new Map();

function cuesFromRhubarb(filename, result) {
  const duration = Math.round(result.metadata.duration * 1000);
  let previousEnd = 0;
  const cues = result.mouthCues.map(({ start, end, value }) => {
    const startMilliseconds = Math.round(start * 1000);
    const endMilliseconds = Math.round(end * 1000);
    if (startMilliseconds !== previousEnd || endMilliseconds <= startMilliseconds || !supportedPoses.has(value)) {
      throw new Error(`Invalid Rhubarb cue sequence for ${filename}.`);
    }
    previousEnd = endMilliseconds;
    return [startMilliseconds, value];
  });

  if (previousEnd !== duration || !cues.some(([, pose]) => pose !== 'X')) {
    throw new Error(`Rhubarb did not return speech cues covering ${filename}.`);
  }
  // A player sampling exactly at the file's end should show a relaxed mouth.
  cues.push([duration, 'X']);
  return cues;
}

function quietRanges(audioLog, duration) {
  const silence = /\bsilence_(start|end):\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/giu;
  const quiet = [];
  let start;
  for (const [, edge, seconds] of audioLog.matchAll(silence)) {
    const milliseconds = Number(seconds) * 1000;
    if (edge === 'start') {
      start = Math.max(0, Math.floor(milliseconds));
    } else if (start !== undefined) {
      const end = Math.min(duration, Math.ceil(milliseconds));
      if (end > start) quiet.push({ start, end });
      start = undefined;
    }
  }
  if (start !== undefined && start < duration) quiet.push({ start, end: duration });

  return quiet.map(({ start, end }, index) => {
    // Leave room for the renderer to blend to neutral. Two nearby pauses must not erase
    // the whole sound between them, so each can borrow at most a third of that gap.
    const precedingEnd = quiet[index - 1]?.end ?? 0;
    const followingStart = quiet[index + 1]?.start ?? duration;
    const preRoll = Math.min(silencePaddingMs, Math.floor((start - precedingEnd) / 3));
    const postRoll = Math.min(silencePaddingMs, Math.floor((followingStart - end) / 3));
    return { start: start - preRoll, end: end + postRoll };
  });
}

function closeMouthInSilence(cues, audioLog) {
  const duration = cues.at(-1)[0];
  const quiet = quietRanges(audioLog, duration);
  if (quiet.length === 0) return cues;

  const marks = new Set(cues.map(([start]) => start));
  for (const { start, end } of quiet) {
    marks.add(start);
    marks.add(end);
  }
  const calibrated = [];
  let cueIndex = 0;
  let quietIndex = 0;
  for (const point of [...marks].sort((a, b) => a - b)) {
    while (cueIndex + 1 < cues.length && cues[cueIndex + 1][0] <= point) cueIndex += 1;
    while (quietIndex < quiet.length && quiet[quietIndex].end <= point) quietIndex += 1;
    const range = quiet[quietIndex];
    const pose = range && range.start <= point ? 'X' : cues[cueIndex][1];
    if (calibrated.at(-1)?.[1] !== pose || point === duration) calibrated.push([point, pose]);
  }
  return calibrated;
}

async function makeCues(filename) {
  const wav = join(temporaryPath, `${filename}.wav`);
  const resultPath = join(temporaryPath, `${filename}.json`);
  const { stderr: audioLog } = await run('ffmpeg', [
    '-hide_banner', '-loglevel', 'info', '-nostats', '-nostdin', '-i', join(audioPath, filename),
    '-map', '0:a:0', '-af', silenceFilter, '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav,
  ], { timeout: 30_000, windowsHide: true });

  const english = filename.endsWith('-en.mp3');
  const recognizer = english && !phoneticOnly ? 'pocketSphinx' : 'phonetic';
  const args = ['--quiet', '--threads', '1', '-r', recognizer, '-f', 'json', '--extendedShapes', 'GHX', '-o', resultPath];
  const dialog = recognizer === 'pocketSphinx' ? englishDialog.get(filename) : undefined;
  if (dialog) {
    const dialogPath = join(temporaryPath, `${filename}.txt`);
    await writeFile(dialogPath, dialog, 'utf8');
    args.push('-d', dialogPath);
  }
  await run(rhubarb, [...args, wav], { timeout: 60_000, windowsHide: true });
  const cues = cuesFromRhubarb(filename, JSON.parse(await readFile(resultPath, 'utf8')));
  return closeMouthInSilence(cues, audioLog);
}

try {
  const queue = audioNames.values();
  const workers = Array.from({ length: Math.min(4, audioNames.length) }, async () => {
    for (const filename of queue) {
      const cues = await makeCues(filename);
      results.set(filename, cues);
      if (filename === 'canteen-recess-en.mp3' || filename === 'canteen-recess-zh.mp3') {
        process.stdout.write(`${filename}: ${JSON.stringify(cues.slice(0, 8))} (${cues.length} cues)\n`);
      }
    }
  });
  const outcomes = await Promise.allSettled(workers);
  const errors = outcomes.filter(({ status }) => status === 'rejected');
  if (errors.length) throw new AggregateError(errors.map(({ reason }) => reason), 'Could not generate all tutor cues.');

  const entries = audioNames.map((name) => `  ${JSON.stringify(name)}: ${JSON.stringify(results.get(name))}`);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(stagedOutput, `{\n${entries.join(',\n')}\n}\n`, 'utf8');
  await rename(stagedOutput, outputPath);
  process.stdout.write(`Generated ${results.size} local cue tracks.\n`);
} finally {
  await rm(stagedOutput, { force: true });
  if (dirname(temporaryPath) === temporaryRoot) {
    await rm(temporaryPath, { recursive: true, force: true });
  }
}
