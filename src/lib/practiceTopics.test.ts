import { describe, expect, it } from 'vitest';
import { EN_MAIN_QUESTION, ZH_READING_LINES } from '../data/oralPractice';
import {
  PRACTICE_TOPICS,
  classifyTopicResponse,
  drawPracticeTopic,
  generateTopicFeedback,
  parsePracticeTopic,
} from '../data/practiceTopics';
import { classifyFirstResponse, generateCoachingFeedback } from './oralRules';

describe('practice topics', () => {
  it('provides three distinct choices and never immediately repeats a topic', () => {
    const ids = [0, 0.5, 0.99].map((value) => drawPracticeTopic(null, () => value));
    expect(ids).toEqual(['canteen-recess', 'food-waste', 'peer-support']);

    for (const id of ids) {
      expect(parsePracticeTopic(id)).toBe(id);
      expect([0, 0.99].map((value) => drawPracticeTopic(id, () => value)))
        .toEqual(ids.filter((candidate) => candidate !== id));
      expect(PRACTICE_TOPICS[id].video).toBe('/stimuli/' + id + '.mp4');
      expect(PRACTICE_TOPICS[id].poster).toBe('/stimuli/' + id + '.jpg');
    }
    expect(parsePracticeTopic(null)).toBeNull();
    expect(parsePracticeTopic('__proto__')).toBeNull();
  });

  it('delegates the existing canteen question, classifier and feedback', () => {
    const question = PRACTICE_TOPICS['canteen-recess'];
    expect(question.question.en).toBe(EN_MAIN_QUESTION);
    expect(question.readingLines).toBe(ZH_READING_LINES);

    const first = 'I sometimes need to contact my parents.';
    const second = 'We could ask a teacher to let us call home if we are worried.';
    const oldRoute = classifyFirstResponse(first, 'en');
    expect(classifyTopicResponse('canteen-recess', first, 'en')).toEqual(oldRoute);
    expect(generateTopicFeedback('canteen-recess', oldRoute.route, first, second, 'en'))
      .toEqual(generateCoachingFeedback(oldRoute.route, first, second, 'en'));
  });

  it('recognizes both main ideas in both languages for each new topic', () => {
    expect(classifyTopicResponse('food-waste', 'Students could ask for less rice.', 'en').route)
      .toBe('portion_size');
    expect(classifyTopicResponse('food-waste', '我会请摊主盛小份。', 'zh').route)
      .toBe('portion_size');
    expect(classifyTopicResponse('food-waste', 'The school could track leftovers.', 'en').route)
      .toBe('school_policy');
    expect(classifyTopicResponse('food-waste', '学校可以在食堂贴海报，提醒大家不要浪费。', 'zh').route)
      .toBe('school_policy');

    expect(classifyTopicResponse('peer-support', 'I would show her where the books are.', 'en').route)
      .toBe('practical_help');
    expect(classifyTopicResponse('peer-support', '我可以帮她找到图书馆的书架。', 'zh').route)
      .toBe('practical_help');
    expect(classifyTopicResponse('peer-support', 'I would invite them to join us for lunch.', 'en').route)
      .toBe('social_invitation');
    expect(classifyTopicResponse('peer-support', '我会邀请他一起吃饭。', 'zh').route)
      .toBe('social_invitation');
  });

  it('clarifies mixed or unrecognized answers and does not affirm negated ideas', () => {
    const negated = classifyTopicResponse(
      'food-waste',
      'I would not order smaller portions, but the canteen could track leftovers.',
      'en',
    );
    expect(negated.route).toBe('school_policy');
    expect(negated.negatedSignals).toContain('portion_size');
    expect(classifyTopicResponse(
      'food-waste',
      'I would order smaller portions, and the canteen could track leftovers.',
      'en',
    ).route).toBe('mixed');
    expect(classifyTopicResponse(
      'peer-support',
      '我不想邀请他们一起玩，不过可以帮他找书。',
      'zh',
    ).route).toBe('practical_help');
    expect(classifyTopicResponse('food-waste', 'Taking the train would take less time.', 'en').route)
      .toBe('unclear');
    expect(classifyTopicResponse('peer-support', 'I know where London is.', 'en').route)
      .toBe('unclear');
  });

  it('gives conditional suggestions without giving an irrelevant reply credit', () => {
    const english = generateTopicFeedback(
      'food-waste',
      'portion_size',
      'I would order a smaller serving.',
      'My uncle went swimming.',
      'en',
    );
    expect(english.acknowledgement).toBe('Thanks for completing this practice turn.');
    expect(english.suggestion).toMatch(/^If you want to build on portion sizes/);

    const mandarin = generateTopicFeedback(
      'peer-support',
      'social_invitation',
      '我会邀请他一起吃饭。',
      '我星期天在家睡觉。',
      'zh',
    );
    expect(mandarin.acknowledgement).toBe('谢谢你完成这轮练习。');
    expect(mandarin.suggestion).toMatch(/^如果你想发出邀请/);
  });
});
