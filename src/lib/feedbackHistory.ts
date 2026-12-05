import type { OralLanguage } from '../data/oralPractice';
import { parsePracticeTopic, type PracticeTopicId } from '../data/practiceTopics';

const PROFILE_KEY = 'kampung-tuition.demo-profile.v1';
const HISTORY_KEY = 'kampung-tuition.feedback-history.v1';
export const DEMO_PROFILES = ['a', 'b'] as const;
export type DemoProfile = typeof DEMO_PROFILES[number];
export type FeedbackFocus = 'ideas' | 'follow-up';

export interface FeedbackSummary {
  id: string;
  completedAt: string;
  language: OralLanguage;
  topicId: PracticeTopicId;
  focus: FeedbackFocus;
}

function localStorageOrNull(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readDemoProfile(storage = localStorageOrNull()): DemoProfile | null {
  try {
    const profile = storage?.getItem(PROFILE_KEY);
    return profile === 'a' || profile === 'b' ? profile : null;
  } catch {
    return null;
  }
}

export function selectDemoProfile(profile: DemoProfile | null, storage = localStorageOrNull()): boolean {
  if (!storage) return false;
  try {
    if (profile) storage.setItem(PROFILE_KEY, profile);
    else storage.removeItem(PROFILE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function getCoachingFocus(route: string): FeedbackFocus {
  return route === 'unclear' || route === 'mixed' ? 'ideas' : 'follow-up';
}

function parseSummary(value: unknown): FeedbackSummary | null {
  if (value === null || typeof value !== 'object') return null;
  const { id, completedAt, language, topicId: storedTopic, focus } = value as Record<string, unknown>;
  const topicId = typeof storedTopic === 'string' ? parsePracticeTopic(storedTopic) : null;
  if (
    typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) ||
    typeof completedAt !== 'string' || !Number.isFinite(Date.parse(completedAt)) ||
    (language !== 'en' && language !== 'zh') ||
    !topicId ||
    (focus !== 'ideas' && focus !== 'follow-up')
  ) return null;
  return { id, completedAt: new Date(completedAt).toISOString(), language, topicId, focus };
}

export function readFeedbackHistory(profile: DemoProfile, storage = localStorageOrNull()): FeedbackSummary[] {
  if (!storage) return [];
  const prefix = `${HISTORY_KEY}.${profile}.`;
  const history: FeedbackSummary[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key?.startsWith(prefix)) continue;
      try {
        const raw: unknown = JSON.parse(storage.getItem(key) ?? 'null');
        const entry = parseSummary(raw);
        if (entry && key === prefix + entry.id) history.push(entry);
      } catch {
        continue;
      }
    }
  } catch {
    return [];
  }
  return history.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

export function saveFeedbackSummary(
  profile: DemoProfile,
  summary: FeedbackSummary,
  storage = localStorageOrNull(),
): boolean {
  const entry = parseSummary(summary);
  if (!storage || !entry) return false;
  try {
    storage.setItem(`${HISTORY_KEY}.${profile}.${entry.id}`, JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}
