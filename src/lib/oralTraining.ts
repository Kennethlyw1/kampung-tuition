import type { OralLanguage } from '../data/oralPractice';
import { PRACTICE_TOPICS, type PracticeTopicId } from '../data/practiceTopics';

export type TrainingFocus = 'balanced' | 'ideas' | 'delivery' | 'follow-up';
export type TrainingActivity = 'structure' | 'delivery' | 'reading' | 'conversation' | 'mock' | 'review';

export interface TrainingSettings {
  language: OralLanguage;
  examDate: string;
  focus?: TrainingFocus;
}

interface TrainingSession {
  id: string;
  date: string;
  minutes: number;
  activity: TrainingActivity;
  topicId: PracticeTopicId;
}

interface TrainingWeek {
  examInDays: number | null;
  phase: 'open' | 'building' | 'final-week' | 'exam-today' | 'past';
  sessions: TrainingSession[];
  totalMinutes: number;
  minutesPerDay: number;
  daysPerWeek: number;
}

const DAYS_PER_WEEK = 7;
const MILLISECONDS_PER_DAY = 86_400_000;
const LAST_CALENDAR_DAY = Date.parse('9999-12-31T00:00:00.000Z') / MILLISECONDS_PER_DAY;
const EARLY_CADENCE = { minutesPerDay: 15, daysPerWeek: 4 };
const INTENSIVE_CADENCE = { minutesPerDay: 20, daysPerWeek: 5 };
const FINAL_CADENCE = { minutesPerDay: 15, daysPerWeek: 3 };
const INTENSIVE_THRESHOLD_DAYS = 28;
const topicIds = Object.keys(PRACTICE_TOPICS) as PracticeTopicId[];

const activityCycles: Record<OralLanguage, Record<TrainingFocus, readonly TrainingActivity[]>> = {
  en: {
    balanced: ['structure', 'delivery', 'conversation', 'mock', 'review'],
    ideas: ['structure', 'structure', 'conversation', 'mock', 'review'],
    delivery: ['delivery', 'delivery', 'conversation', 'mock', 'review'],
    'follow-up': ['conversation', 'conversation', 'structure', 'mock', 'review'],
  },
  zh: {
    balanced: ['reading', 'conversation', 'structure', 'delivery', 'mock', 'review'],
    ideas: ['structure', 'conversation', 'structure', 'reading', 'mock', 'review'],
    delivery: ['delivery', 'reading', 'delivery', 'conversation', 'mock', 'review'],
    'follow-up': ['conversation', 'structure', 'conversation', 'reading', 'mock', 'review'],
  },
};

export function defaultTrainingSettings(language: OralLanguage): TrainingSettings {
  return { language, examDate: '', focus: 'balanced' };
}

export function getTrainingDate(date = new Date()): string {
  const year = date.getFullYear();
  if (!Number.isFinite(year) || year < 0 || year > 9999) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(year).padStart(4, '0')}-${month}-${day}`;
}

function parseCalendarDay(value: string): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null;
  // The input is a calendar date. UTC arithmetic keeps it independent of DST and clock changes.
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date.getTime() / MILLISECONDS_PER_DAY;
}

function phaseFor(examInDays: number | null): TrainingWeek['phase'] {
  if (examInDays === null) return 'open';
  if (examInDays < 0) return 'past';
  if (examInDays === 0) return 'exam-today';
  return examInDays <= DAYS_PER_WEEK ? 'final-week' : 'building';
}

function emptyWeek(examInDays: number | null, phase: TrainingWeek['phase']): TrainingWeek {
  return { examInDays, phase, sessions: [], totalMinutes: 0, minutesPerDay: 0, daysPerWeek: 0 };
}

export function buildTrainingWeek(settings: TrainingSettings, today: string, weekOffset = 0): TrainingWeek {
  const todayDay = parseCalendarDay(today);
  if (todayDay === null) return emptyWeek(null, 'open');

  const examDay = parseCalendarDay(settings.examDate);
  const examInDays = examDay === null ? null : examDay - todayDay;
  const phase = phaseFor(examInDays);
  const offset = Number.isSafeInteger(weekOffset) && weekOffset >= 0 ? weekOffset : 0;
  const weekStart = todayDay + DAYS_PER_WEEK * offset;
  const daysUntilExam = examDay === null ? Number.POSITIVE_INFINITY : examDay - weekStart;
  const availableDays = Math.min(DAYS_PER_WEEK, daysUntilExam, LAST_CALENDAR_DAY - weekStart + 1);
  if (availableDays <= 0) return emptyWeek(examInDays, phase);

  const language = settings.language === 'zh' ? 'zh' : 'en';
  const finalWeek = daysUntilExam <= DAYS_PER_WEEK;
  const cadence = finalWeek ? FINAL_CADENCE
    : daysUntilExam <= INTENSIVE_THRESHOLD_DAYS ? INTENSIVE_CADENCE
    : EARLY_CADENCE;
  const sessionCount = Math.min(cadence.daysPerWeek, availableDays);
  const languageCycles = activityCycles[language];
  const focus = settings.focus ?? 'balanced';
  const cycle = Object.hasOwn(languageCycles, focus) ? languageCycles[focus] : languageCycles.balanced;

  // Every prior week of an eligible plan had a full cadence. Keep the topic rotation continuous.
  const earlyWeeks = examInDays === null ? offset
    : Math.min(offset, Math.max(0, Math.ceil((examInDays - INTENSIVE_THRESHOLD_DAYS) / DAYS_PER_WEEK)));
  const previousSessions = earlyWeeks * EARLY_CADENCE.daysPerWeek
    + (offset - earlyWeeks) * INTENSIVE_CADENCE.daysPerWeek;

  const sessions = Array.from({ length: sessionCount }, (_, index): TrainingSession => {
    const offsetInWeek = sessionCount === 1 ? 0 : Math.round((availableDays - 1) * index / (sessionCount - 1));
    const date = new Date((weekStart + offsetInWeek) * MILLISECONDS_PER_DAY).toISOString().slice(0, 10);
    let activity = cycle[index % cycle.length];
    if (finalWeek && sessionCount > 1 && index === sessionCount - 1) activity = 'review';
    if (finalWeek && sessionCount > 2 && index === sessionCount - 2) activity = 'mock';

    return {
      id: `${language}:${date}`,
      date,
      minutes: cadence.minutesPerDay,
      activity,
      topicId: topicIds[(previousSessions + index) % topicIds.length],
    };
  });

  return {
    examInDays,
    phase,
    sessions,
    totalMinutes: sessions.length * cadence.minutesPerDay,
    minutesPerDay: cadence.minutesPerDay,
    daysPerWeek: sessionCount,
  };
}
