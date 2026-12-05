import type { OralLanguage } from '../data/oralPractice';

type RepeatTarget = 'current' | 'earlier' | null;

const englishEarlierQuestion = /\b(?:the |your )?(?:(?:first|previous|earlier) question|question (?:number )?(?:one|1))\b/u;
const mandarinEarlierQuestion = /(?:(?:第[一1]|上[一1]?|前[一1]?)(?:个|道)?(?:问题|题目|题)|(?:先前|之前)的(?:问题|题目))/u;

const englishRequests = [
  /^(?:(?:can|could|would|will) you )?(?:please,? )?repeat(?: (?:it|that|yourself|the question|your question|what you (?:just )?said))?(?: (?:again|once more|one more time))?(?:,? please)?$/u,
  /^(?:(?:can|could|would|will) you )?(?:please,? )?(?:say|ask) (?:it|that|the question|your question|that question) (?:again|once more|one more time)(?:,? please)?$/u,
  /^(?:what (?:did you (?:just )?say|was (?:that|the question|your question)(?: again)?)|come again|pardon|pardon me)$/u,
  /^(?:i (?:didn'?t|did not|couldn'?t|could not) (?:hear|catch) (?:it|that|you|the question|what you (?:just )?said)|i missed (?:that|the question))$/u,
];

const mandarinRequests = [
  /^(?:你|您)?(?:可以|可不可以|能|能不能)?请?(?:把(?:这个|刚才的)?(?:问题|题目))?再(?:说|问|讲)(?:一下|一遍|一次)(?:(?:这个|刚才的)?(?:问题|题目))?(?:吗|好吗|可以吗|行吗|呢)?$/u,
  /^(?:你|您)?(?:可以|可不可以|能|能不能)?请?再?(?:重复|重说|重问|重讲)(?:一下|一遍|一次)?(?:(?:这个|刚才的)?(?:问题|题目)|刚才的话)?(?:一下|一遍|一次)?(?:吗|好吗|可以吗|行吗|呢)?$/u,
  /^(?:(?:你|您)(?:刚才)?|刚才)(?:说|问|讲)(?:了)?什么(?:啊|呀|呢)?$/u,
  /^(?:我)?(?:刚才)?没(?:有)?(?:听清楚|听清|听见|听到)(?:你说的|刚才的话|这个问题|问题|题目)?(?:啊|呀|呢)?$/u,
];

const traditionalToSimplified: Record<string, string> = {
  請: '请', 復: '复', 複: '复', 剛: '刚', 問: '问', 題: '题', 說: '说', 聽: '听',
  對: '对', 嗎: '吗', 講: '讲', 這: '这', 個: '个', 麼: '么', 沒: '没', 話: '话', 見: '见',
};

function repeatTarget(text: string, earlierQuestion: RegExp, question: string, requests: readonly RegExp[]): RepeatTarget {
  const withCurrentQuestion = text.replace(earlierQuestion, question);
  // Normalize only the requested question; the complete utterance must still match a repeat command.
  if (!requests.some((request) => request.test(withCurrentQuestion))) return null;
  return withCurrentQuestion === text ? 'current' : 'earlier';
}

export function getSpokenRepeatTarget(text: string, lang: OralLanguage): RepeatTarget {
  const utterance = text.normalize('NFKC').replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '');

  if (lang === 'zh') {
    const normalized = utterance
      .replace(/[請復複剛問題說聽對嗎講這個麼沒話見]/gu, (character) => traditionalToSimplified[character])
      .replace(/\s+/gu, '')
      .replace(/^(?:(?:对不起|不好意思|抱歉|老师|老師|麻烦|麻煩)[,、。]?)+/u, '')
      .replace(/^请(?:你|您)/u, '');
    return repeatTarget(normalized, mandarinEarlierQuestion, '问题', mandarinRequests);
  }

  const normalized = utterance
    .toLowerCase()
    .replace(/[‘’ʼ]/gu, "'")
    .replace(/\s+/gu, ' ')
    .replace(/^(?:sorry|excuse me|pardon(?: me)?)(?:[,.—–-]\s*| )/u, '');
  return repeatTarget(normalized, englishEarlierQuestion, 'the question', englishRequests);
}

export function isSpokenRepeatRequest(text: string, lang: OralLanguage): boolean {
  return getSpokenRepeatTarget(text, lang) !== null;
}
