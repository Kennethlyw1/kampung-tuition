import { describe, expect, it } from 'vitest';
import {
  readDemoProfile,
  readFeedbackHistory,
  saveFeedbackSummary,
  selectDemoProfile,
  type FeedbackSummary,
} from './feedbackHistory';

function makeStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

const first: FeedbackSummary = {
  id: '10000000-2000-4000-8000-500000000001',
  completedAt: '2026-12-05T06:15:00.000Z',
  language: 'en',
  topicId: 'canteen-recess',
  focus: 'ideas',
};

describe('demo feedback history', () => {
  it('persists the optional selection and keeps histories separate when it changes', () => {
    const storage = makeStorage();
    expect(readDemoProfile(storage)).toBeNull();
    expect(selectDemoProfile('a', storage)).toBe(true);
    expect(readDemoProfile(storage)).toBe('a');
    expect(saveFeedbackSummary('a', first, storage)).toBe(true);

    expect(selectDemoProfile('b', storage)).toBe(true);
    expect(readDemoProfile(storage)).toBe('b');
    expect(readFeedbackHistory('b', storage)).toEqual([]);
    expect(readFeedbackHistory('a', storage)).toEqual([first]);
    expect(selectDemoProfile(null, storage)).toBe(true);
    expect(readDemoProfile(storage)).toBeNull();
    expect(readFeedbackHistory('a', storage)).toEqual([first]);
  });

  it('keeps one structured entry per practice and returns newer attempts first', () => {
    const storage = makeStorage();
    const revised = { ...first, focus: 'follow-up' as const, answer: 'fictional-sentinel' };
    const second: FeedbackSummary = {
      ...first,
      id: '10000000-2000-4000-8000-500000000002',
      language: 'zh',
      completedAt: '2026-12-05T06:20:00.000Z',
    };
    expect(saveFeedbackSummary('a', second, storage)).toBe(true);
    expect(saveFeedbackSummary('a', first, storage)).toBe(true);
    expect(saveFeedbackSummary('a', revised, storage)).toBe(true);
    expect(storage.length).toBe(2);
    expect(readFeedbackHistory('a', storage)).toEqual([second, { ...first, focus: 'follow-up' }]);
    for (let index = 0; index < storage.length; index += 1) {
      expect(storage.getItem(storage.key(index) ?? '')).not.toContain('fictional-sentinel');
    }
  });

  it('skips corrupted entries and accommodates denied storage', () => {
    const storage = makeStorage();
    storage.setItem('kampung-tuition.feedback-history.v1.a.corrupt', '{');
    expect(saveFeedbackSummary('a', first, storage)).toBe(true);
    expect(readFeedbackHistory('a', storage)).toEqual([first]);
    expect(selectDemoProfile('a', null)).toBe(false);
    expect(saveFeedbackSummary('a', first, null)).toBe(false);
    expect(readFeedbackHistory('a', null)).toEqual([]);
  });
});
