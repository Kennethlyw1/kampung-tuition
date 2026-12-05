import { describe, expect, it } from 'vitest';
import { buildTrainingWeek, defaultTrainingSettings, getTrainingDate } from './oralTraining';

const monday = '2026-12-07';
const english = defaultTrainingSettings('en');
const mandarin = defaultTrainingSettings('zh');

describe('oral training weeks', () => {
  it('starts with a rolling plan and spreads the prescribed four sessions across a week', () => {
    expect(english).toEqual({ language: 'en', examDate: '', focus: 'balanced' });
    const week = buildTrainingWeek(english, monday);
    expect(week).toMatchObject({ examInDays: null, phase: 'open', minutesPerDay: 15, daysPerWeek: 4, totalMinutes: 60 });
    expect(week.sessions.map(({ date }) => date)).toEqual([
      '2026-12-07', '2026-12-09', '2026-12-11', '2026-12-13',
    ]);
    expect(week.sessions.map(({ topicId }) => topicId)).toEqual([
      'canteen-recess', 'food-waste', 'peer-support', 'canteen-recess',
    ]);
    expect(week.sessions.every((session) => session.minutes === 15)).toBe(true);
  });

  it('uses the local calendar date, pads it, and rejects an invalid Date', () => {
    expect(getTrainingDate(new Date(2028, 1, 9, 23, 58))).toBe('2028-02-09');
    expect(getTrainingDate(new Date(2028, 1, 29, 0, 1))).toBe('2028-02-29');
    expect(getTrainingDate(new Date(Number.NaN))).toBe('');
  });

  it('moves across leap days and year boundaries without drifting calendar dates', () => {
    expect(buildTrainingWeek(english, '2028-02-27').sessions.map(({ date }) => date)).toEqual([
      '2028-02-27', '2028-02-29', '2028-03-02', '2028-03-04',
    ]);
    const lastWeek = buildTrainingWeek(english, '2026-12-28');
    const nextWeek = buildTrainingWeek(english, '2026-12-28', 1);
    expect(lastWeek.sessions.at(-1)?.date).toBe('2027-01-03');
    expect(nextWeek.sessions[0]?.date).toBe('2027-01-04');
    expect(nextWeek.sessions[0]?.topicId).not.toBe(lastWeek.sessions.at(-1)?.topicId);
  });

  it('truncates the final week and leaves room for a mock and a review', () => {
    const week = buildTrainingWeek({ ...mandarin, examDate: '2026-12-10' }, monday);
    expect(week).toMatchObject({ examInDays: 3, phase: 'final-week', minutesPerDay: 15, daysPerWeek: 3, totalMinutes: 45 });
    expect(week.sessions.map(({ date, activity }) => [date, activity])).toEqual([
      ['2026-12-07', 'reading'], ['2026-12-08', 'mock'], ['2026-12-09', 'review'],
    ]);
    const oneDay = buildTrainingWeek({ ...english, examDate: '2026-12-08' }, monday);
    expect(oneDay).toMatchObject({ minutesPerDay: 15, daysPerWeek: 1, totalMinutes: 15 });
    expect(oneDay.sessions).toHaveLength(1);
  });

  it.each([
    ['2026-12-07', 0, 'exam-today'],
    ['2026-12-06', -1, 'past'],
  ])('schedules no practice on or after the exam date %s', (examDate, examInDays, phase) => {
    expect(buildTrainingWeek({ ...english, examDate }, monday)).toEqual({
      examInDays, phase, sessions: [], totalMinutes: 0, minutesPerDay: 0, daysPerWeek: 0,
    });
  });

  it('truncates a future week at the exam while keeping the countdown relative to today', () => {
    const settings = { ...english, examDate: '2026-12-15' };
    const week = buildTrainingWeek(settings, monday, 1);
    expect(week).toMatchObject({ examInDays: 8, phase: 'building', minutesPerDay: 15, daysPerWeek: 1 });
    expect(week.sessions.map(({ date }) => date)).toEqual(['2026-12-14']);
    expect(buildTrainingWeek(settings, monday, 2).sessions).toEqual([]);
  });

  it.each(['2026-02-29', '2026-04-31', '2026-2-03', '2026-12-07T12:00:00Z', 'malformed'])(
    'treats malformed exam date %s as a rolling plan', (examDate) => {
      expect(buildTrainingWeek({ ...english, examDate }, monday)).toEqual(buildTrainingWeek(english, monday));
    },
  );

  it('fails safely without a valid starting date and never browses to past weeks', () => {
    expect(buildTrainingWeek(english, '2026-13-05')).toEqual({
      examInDays: null, phase: 'open', sessions: [], totalMinutes: 0, minutesPerDay: 0, daysPerWeek: 0,
    });
    expect(buildTrainingWeek(english, monday, -1)).toEqual(buildTrainingWeek(english, monday));
    expect(buildTrainingWeek(english, monday, Number.NaN)).toEqual(buildTrainingWeek(english, monday));
  });

  it('prioritizes the selected focus without assigning English read-aloud practice', () => {
    const ideas = buildTrainingWeek({ ...english, focus: 'ideas' }, monday);
    const delivery = buildTrainingWeek({ ...english, focus: 'delivery' }, monday);
    const followUp = buildTrainingWeek({ ...english, focus: 'follow-up' }, monday);
    expect([ideas.sessions[0]?.activity, delivery.sessions[0]?.activity, followUp.sessions[0]?.activity])
      .toEqual(['structure', 'delivery', 'conversation']);
    expect([...ideas.sessions, ...delivery.sessions, ...followUp.sessions].some(({ activity }) => activity === 'reading'))
      .toBe(false);
    expect(buildTrainingWeek(mandarin, monday).sessions[0]?.activity).toBe('reading');
  });

  it.each([
    ['2027-01-05', 29, 15, 4],
    ['2027-01-04', 28, 20, 5],
    ['2026-12-15', 8, 20, 5],
    ['2026-12-14', 7, 15, 3],
    ['2026-12-09', 2, 15, 2],
  ])('prescribes the correct cadence for exam date %s', (examDate, examInDays, minutesPerDay, daysPerWeek) => {
    const week = buildTrainingWeek({ ...english, examDate }, monday);
    expect(week).toMatchObject({ examInDays, minutesPerDay, daysPerWeek, totalMinutes: minutesPerDay * daysPerWeek });
    expect(week.sessions.every(({ date, minutes }) => date < examDate && minutes === minutesPerDay)).toBe(true);
  });

  it('keeps day IDs and rotation stable while the cadence or focus changes', () => {
    const rolling = buildTrainingWeek(english, monday);
    const changed = buildTrainingWeek({ ...english, examDate: '2027-01-04', focus: 'follow-up' }, monday);
    expect(changed.sessions[0]?.id).toBe(rolling.sessions[0]?.id);
    expect(buildTrainingWeek(mandarin, monday).sessions[0]?.id).not.toBe(rolling.sessions[0]?.id);

    const settings = { ...english, examDate: '2027-01-05' };
    const early = buildTrainingWeek(settings, monday);
    const intensive = buildTrainingWeek(settings, monday, 1);
    expect(early.daysPerWeek).toBe(4);
    expect(intensive.daysPerWeek).toBe(5);
    expect(intensive.sessions[0]?.topicId).not.toBe(early.sessions.at(-1)?.topicId);
  });
});
