import { useEffect, useRef } from 'react';
import { sampleTutorMotion, type TutorCue, type TutorPose } from '../lib/tutorMotion';

// Source coordinates in the 960 × 540 examiner portrait. The mask stops above the chin.
const PORTRAIT_WIDTH = 960;
const PORTRAIT_HEIGHT = 540;
const MOUTH = { x: 428, y: 244, width: 128, height: 72 };
const EYES = [
  { x: 400, y: 151, width: 66, height: 52 },
  { x: 496, y: 145, width: 66, height: 52 },
] as const;

const POSE_ART = {
  A: null,
  B: { shape: 'parted', strength: 0.78 },
  C: { shape: 'open', strength: 0.65 },
  D: { shape: 'open', strength: 1 },
  E: { shape: 'rounded', strength: 0.7 },
  F: { shape: 'rounded', strength: 1 },
  G: { shape: 'parted', strength: 0.55 },
  H: { shape: 'open', strength: 0.48 },
  X: null,
} as const satisfies Record<TutorPose, { shape: string; strength: number } | null>;

interface MouthAssets {
  cues: Record<string, readonly TutorCue[]>;
  patches: Record<'parted' | 'open' | 'rounded', HTMLCanvasElement | null>;
  eyelids: readonly (HTMLCanvasElement | null)[];
}

let assetsPromise: Promise<MouthAssets> | undefined;

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function createFeatheredPatch(image: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const patch = document.createElement('canvas');
  patch.width = width;
  patch.height = height;
  const context = patch.getContext('2d');
  if (!context) return null;

  context.drawImage(image, x, y, width, height, 0, 0, width, height);
  context.globalCompositeOperation = 'destination-in';
  context.translate(width / 2, height / 2);
  context.scale(width / 2, height / 2);
  const feather = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  feather.addColorStop(0, '#000');
  feather.addColorStop(0.74, '#000');
  feather.addColorStop(1, '#0000');
  context.fillStyle = feather;
  context.fillRect(-1, -1, 2, 2);
  return patch;
}

function loadMouthPatch(url: string, x = 0, y = 0) {
  return loadImage(url).then((image) => createFeatheredPatch(image, x, y, MOUTH.width, MOUTH.height)).catch(() => null);
}

function loadMouthAssets(): Promise<MouthAssets> {
  assetsPromise ??= Promise.all([
    fetch('/oral-animation/tutor-cues.json').then(async (response) => {
      if (!response.ok) throw new Error('Tutor cue table unavailable');
      return await response.json() as MouthAssets['cues'];
    }),
    loadMouthPatch('/images/tutor-examiner-speaking.jpg', MOUTH.x, MOUTH.y),
    loadMouthPatch('/images/tutor-mouth-open.png'),
    loadMouthPatch('/images/tutor-mouth-rounded.png'),
    loadImage('/images/tutor-eyelids.png').then((image) => EYES.map(({ width, height }, index) =>
      createFeatheredPatch(image, index * width, 0, width, height),
    )).catch(() => []),
  ]).then(([cues, parted, open, rounded, eyelids]) => ({
    cues,
    patches: { parted, open: open ?? parted, rounded: rounded ?? parted },
    eyelids,
  })).catch((error: unknown) => {
    assetsPromise = undefined;
    throw error;
  });
  return assetsPromise;
}

function blinkOpacity(positionMs: number, offsetMs: number) {
  const phase = (positionMs + offsetMs) % 7430;
  const blinkMs = phase - (phase < 3800 ? 1640 : 4970);
  if (blinkMs < 0 || blinkMs >= 144) return 0;
  if (blinkMs < 45) return blinkMs / 45;
  if (blinkMs < 67) return 1;
  return (144 - blinkMs) / 77;
}

function drawPose(
  context: CanvasRenderingContext2D,
  patches: MouthAssets['patches'],
  pose: TutorPose,
  weight: number,
) {
  const art = POSE_ART[pose];
  if (!art || weight <= 0) return;
  const patch = patches[art.shape];
  if (!patch) return;
  context.globalAlpha = weight * art.strength;
  context.drawImage(patch, MOUTH.x, MOUTH.y);
}

export function TutorMouth({ audio }: { audio: HTMLAudioElement | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void loadMouthAssets().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context || !audio) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const file = new URL(audio.src).pathname.split('/').pop();
    if (!file) return;

    let stopped = false;
    let animationFrame = 0;
    const clearMotion = () => {
      context.clearRect(MOUTH.x, MOUTH.y, MOUTH.width, MOUTH.height);
      for (const eye of EYES) context.clearRect(eye.x, eye.y, eye.width, eye.height);
    };
    const blinkOffsetMs = file.length * 11 % 230;
    void loadMouthAssets().then(({ cues, patches, eyelids }) => {
      const track = cues[file];
      if (stopped || !track?.length) return;

      const frame = () => {
        clearMotion();
        if (!audio.paused && !audio.ended && !audio.seeking && !reducedMotion.matches) {
          const positionMs = audio.currentTime * 1000;
          const { from, to, mix } = sampleTutorMotion(track, positionMs);
          // The source patches share a feather. Adding their weighted premultiplied
          // pixels keeps the same feather through a blend instead of dimming the lips.
          context.globalCompositeOperation = 'lighter';
          drawPose(context, patches, from, from === to ? 1 : 1 - mix);
          if (from !== to) drawPose(context, patches, to, mix);

          const blink = blinkOpacity(positionMs, blinkOffsetMs);
          if (blink > 0) {
            context.globalCompositeOperation = 'source-over';
            context.globalAlpha = blink;
            eyelids.forEach((patch, index) => {
              if (patch) context.drawImage(patch, EYES[index].x, EYES[index].y);
            });
          }
        }
        animationFrame = requestAnimationFrame(frame);
      };
      animationFrame = requestAnimationFrame(frame);
    }).catch(() => {});

    return () => {
      stopped = true;
      cancelAnimationFrame(animationFrame);
      clearMotion();
    };
  }, [audio]);

  return (
    <canvas
      ref={canvasRef}
      className="oral-examiner-lips"
      width={PORTRAIT_WIDTH}
      height={PORTRAIT_HEIGHT}
      aria-hidden="true"
    />
  );
}
