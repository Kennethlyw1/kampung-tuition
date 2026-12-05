import { describe, expect, it } from 'vitest';
import { getSpokenRepeatTarget, isSpokenRepeatRequest } from './oralRepeat';

describe('spoken repeat requests', () => {
  it.each([
    'Could you repeat the question?',
    'Please say that again.',
    'Please, repeat the question.',
    'What did you say?',
    'I didn’t catch that!',
    'Sorry, I didnt catch that.',
    'Excuse me, could you say that one more time, please?',
    'Pardon, can you say that again please?',
    'Could you ask the question again?',
    'WHAT WAS THE QUESTION AGAIN？',
    '  Pardon?  ',
  ])('recognizes the English request %s', (utterance) => {
    expect(getSpokenRepeatTarget(utterance, 'en')).toBe('current');
    expect(isSpokenRepeatRequest(utterance, 'en')).toBe(true);
  });

  it.each([
    '请再说一遍。',
    '请您再说一遍。',
    '可以重复一下问题吗？',
    '你刚才说什么？',
    '对不起我没听清楚',
    '能再问一次吗',
    '老師，可以把剛才的問題再說一遍嗎？',
    '不好意思，我 沒 聽 清楚。',
    '麻烦再说一次。',
  ])('recognizes the Mandarin request %s', (utterance) => {
    expect(getSpokenRepeatTarget(utterance, 'zh')).toBe('current');
    expect(isSpokenRepeatRequest(utterance, 'zh')).toBe(true);
  });

  it.each([
    'Could you repeat the first question?',
    'Please repeat the previous question.',
    'Sorry, could you ask your earlier question again, please?',
    'Can you repeat question number one?',
  ])('recognizes the earlier English question in %s', (utterance) => {
    expect(getSpokenRepeatTarget(utterance, 'en')).toBe('earlier');
    expect(isSpokenRepeatRequest(utterance, 'en')).toBe(true);
  });

  it.each([
    '可以重复第一个问题吗？',
    '请再问一遍上一道题。',
    '請您再問一遍上一道題。',
    '老師，可以把第一個問題再說一遍嗎？',
    '可以重複第１個問題嗎？',
    '能重复一下之前的问题吗？',
  ])('recognizes the earlier Mandarin question in %s', (utterance) => {
    expect(getSpokenRepeatTarget(utterance, 'zh')).toBe('earlier');
    expect(isSpokenRepeatRequest(utterance, 'zh')).toBe(true);
  });

  it.each([
    ['en', 'I think the first question asks about using a phone.'],
    ['en', 'Could you repeat the first question? I think we should allow phones.'],
    ['en', 'My friend asked the teacher to repeat the previous question.'],
    ['en', 'The previous question.'],
    ['zh', '我想第一个问题是关于课间使用手机的。'],
    ['zh', '请再问一遍上一道题，因为我觉得学生应该少拿一点。'],
    ['zh', '我会请老师再问一遍上一道题。'],
    ['zh', '第一道题。'],
  ] as const)('does not divert a regular %s response beginning with %s', (lang, utterance) => {
    expect(getSpokenRepeatTarget(utterance, lang)).toBeNull();
    expect(isSpokenRepeatRequest(utterance, lang)).toBe(false);
  });

  it.each([
    'My friend asked me to repeat the question during recess.',
    'I think students should repeat the instructions so everyone hears them.',
    'Please say that again, but I think the school should allow phones.',
    'What did you say to the student who wasted food?',
    'I didn’t catch that the serving was too large until I sat down.',
    'I do not want you to repeat the question.',
    'Pardon, I think we should be able to use phones at recess.',
    'Again!',
    'Sorry.',
    '  …  ',
    '',
  ])('preserves English answers and ambiguous fragments such as %s', (utterance) => {
    expect(isSpokenRepeatRequest(utterance, 'en')).toBe(false);
  });

  it.each([
    '我会请同学再说一遍他为什么需要帮助。',
    '我在食堂没听清楚同学说的话。',
    '能再问一次吗？因为我觉得学生应该少拿一点。',
    '我想重复一下刚才的回答。',
    '为什么你没听清楚？',
    '再一次。',
    '对不起。',
  ])('preserves Mandarin answers and ambiguous fragments such as %s', (utterance) => {
    expect(isSpokenRepeatRequest(utterance, 'zh')).toBe(false);
  });

  it('only uses the patterns for the active exam language', () => {
    expect(isSpokenRepeatRequest('Please repeat the question.', 'zh')).toBe(false);
    expect(isSpokenRepeatRequest('请再说一遍。', 'en')).toBe(false);
    expect(getSpokenRepeatTarget('Please repeat the first question.', 'zh')).toBeNull();
    expect(getSpokenRepeatTarget('请再问一遍第一道题。', 'en')).toBeNull();
  });
});
