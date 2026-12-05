import { describe, expect, it } from 'vitest';
import { classifyFirstResponse, generateCoachingFeedback } from './oralRules';

describe('oralRules — English', () => {
  it('routes "We would talk more" to social_connection follow-up', () => {
    const res = classifyFirstResponse('Yes, because we would talk more during recess.', 'en');
    expect(res.route).toBe('social_connection');
    expect(res.followUpQuestion).toBe(
      'What could you and your classmates do together during recess?',
    );
  });

  it('routes "I need to contact my parents" to family_contact follow-up', () => {
    const res = classifyFirstResponse(
      'No, sometimes I need to contact my parents about after-school plans.',
      'en',
    );
    expect(res.route).toBe('family_contact');
    expect(res.followUpQuestion).toBe(
      'What rule would let students contact home when they need to?',
    );
  });

  it('handles negation so negated themes do not trigger mixed', () => {
    const res = classifyFirstResponse(
      "It is not because I need to contact my parents, it's because we would talk more with classmates.",
      'en',
    );
    expect(res.route).toBe('social_connection');
  });

  it('routes mixed positive themes to neutral clarification', () => {
    const res = classifyFirstResponse(
      'We would talk more with friends, and I also need to contact my parents.',
      'en',
    );
    expect(res.route).toBe('mixed');
    expect(res.followUpQuestion).toContain('Which reason');
  });

  it('routes brief or unclear replies to neutral clarification', () => {
    const brief = classifyFirstResponse('Yes.', 'en');
    expect(brief.route).toBe('unclear');
    expect(brief.followUpQuestion).toContain('example');

    const unrecognised = classifyFirstResponse('Phones are small rectangles.', 'en');
    expect(unrecognised.route).toBe('unclear');
  });
});

describe('oralRules — Mandarin (华语)', () => {
  it('routes "我们可以多和同学聊天" to social_connection follow-up', () => {
    const res = classifyFirstResponse('应该收起来，因为我们可以多和同学聊天。', 'zh');
    expect(res.route).toBe('social_connection');
    expect(res.followUpQuestion).toBe('你和同学们可以在课间一起做些什么？');
  });

  it('routes "我有时需要联系家长" to family_contact follow-up', () => {
    const res = classifyFirstResponse('不应该完全禁止，我有时需要联系家长。', 'zh');
    expect(res.route).toBe('family_contact');
    expect(res.followUpQuestion).toBe('学校可以定什么规则，让有需要的学生联系家长？');
  });

  it('handles Chinese negation accurately', () => {
    const res = classifyFirstResponse(
      '不是为了联系家长，主要是我们可以多和同学聊天。',
      'zh',
    );
    expect(res.route).toBe('social_connection');
  });

  it('routes unclear Chinese replies to clarification', () => {
    const res = classifyFirstResponse('应该', 'zh');
    expect(res.route).toBe('unclear');
    expect(res.followUpQuestion).toContain('食堂练习图片');
  });
});

describe('generateCoachingFeedback', () => {
  it('returns constructive coaching without numeric scores', () => {
    const enFeedback = generateCoachingFeedback(
      'social_connection',
      'We would talk more',
      'We can eat together and walk around the field.',
      'en',
    );
    expect(enFeedback.suggestion.length).toBeGreaterThan(20);
    expect(enFeedback.exampleSentence).toContain('For example:');
    expect(enFeedback.suggestion).not.toMatch(/\b\d+\s*\/\s*\d+|\bscore\b|%/i);

    const zhFeedback = generateCoachingFeedback(
      'family_contact',
      '我有时需要联系家长',
      '可以在办公室旁边发信息。',
      'zh',
    );
    expect(zhFeedback.suggestion.length).toBeGreaterThan(10);
    expect(zhFeedback.exampleSentence).toContain('参考说法');
    expect(zhFeedback.suggestion).not.toMatch(/分|评分|准确度/);
  });

  it('acknowledges mixed social + focus accurately without mentioning phone/parent needs', () => {
    const res = classifyFirstResponse(
      'We would talk more with friends and rest our eyes for the next lesson.',
      'en',
    );
    expect(res.route).toBe('mixed');
    expect(res.acknowledgement).toContain('talking with friends');
    expect(res.acknowledgement).toContain('resting and focusing');
    expect(res.acknowledgement).not.toMatch(/parent|phone needs/i);

    const zhRes = classifyFirstResponse(
      '我们可以多和同学聊天，也可以让眼睛休息一下。',
      'zh',
    );
    expect(zhRes.route).toBe('mixed');
    expect(zhRes.acknowledgement).toContain('和同学聊天交流');
    expect(zhRes.acknowledgement).toContain('让眼睛休息');
    expect(zhRes.acknowledgement).not.toContain('联系家长');
  });

  it('does not praise long unrelated English or Mandarin answers as focused on recess/classmates', () => {
    const unrelatedEn = 'I like eating ice cream and visiting my cousins on Sundays.';
    const enClassified = classifyFirstResponse(unrelatedEn, 'en');
    expect(enClassified.route).toBe('unclear');

    const enFeedback = generateCoachingFeedback(
      enClassified.route,
      unrelatedEn,
      'Chocolate flavour is my favourite.',
      'en',
    );
    expect(enFeedback.acknowledgement).not.toMatch(/focused on the canteen|classmates|friends/i);
    expect(enFeedback.suggestion).toMatch(/did not clearly connect/i);

    const unrelatedZh = '我每个星期天都喜欢吃冰淇淋，然后去表姐家玩。';
    const zhClassified = classifyFirstResponse(unrelatedZh, 'zh');
    expect(zhClassified.route).toBe('unclear');

    const zhFeedback = generateCoachingFeedback(
      zhClassified.route,
      unrelatedZh,
      '我最喜欢草莓口味的冰淇淋。',
      'zh',
    );
    expect(zhFeedback.acknowledgement).not.toMatch(/围绕.*主题|紧扣|同学/);
    expect(zhFeedback.suggestion).toContain('还没有清楚扣紧');
  });

  it('never praises off-topic, contradicted, or one-character follow-ups', () => {
    // 1. Social opener + unrelated Sunday office picnic
    const f1 = generateCoachingFeedback(
      'social_connection',
      'We would talk more',
      'My mum went to the office last Sunday after our family picnic.',
      'en',
    );
    expect(f1.acknowledgement).not.toMatch(/nice|great|concrete way|classmates|friends/i);
    expect(f1.suggestion).toMatch(/did not name a shared recess activity/i);

    // 2. Social opener + contradicted preference not to talk to friends
    const f2 = generateCoachingFeedback(
      'social_connection',
      'We would talk more',
      'I would rather sit quietly and not talk to my friends at recess.',
      'en',
    );
    expect(f2.acknowledgement).not.toMatch(/nice|great|concrete way|classmates|friends/i);
    expect(f2.suggestion).toMatch(/prefer quiet time/i);

    // 3. Family opener + unrelated Sunday office birthday in Mandarin
    const f3 = generateCoachingFeedback(
      'family_contact',
      '我有时需要联系家长',
      '我妈妈星期天去办公室给同事过生日。',
      'zh',
    );
    expect(f3.acknowledgement).not.toMatch(/合理|具体办法|紧扣/);
    expect(f3.suggestion).toContain('还没有提出学校联系家长的具体规则');

    // 4. One-character "嗯" must not earn praise for a complete sentence
    const f4 = generateCoachingFeedback('unclear', '嗯', '嗯', 'zh');
    expect(f4.acknowledgement).not.toContain('完整的句子');
    expect(f4.suggestion).toContain('还没有清楚扣紧');
  });
});
