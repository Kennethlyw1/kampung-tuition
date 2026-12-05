import type { OralLanguage, OralRouteId } from '../data/oralPractice';

export interface ClassificationOutcome {
  route: OralRouteId;
  matchedSignals: string[];
  negatedSignals: string[];
  acknowledgement: string;
  followUpQuestion: string;
  tutorCaption: string;
}

export interface CoachingFeedback {
  acknowledgement: string;
  suggestion: string;
  exampleSentence: string;
}

interface RulePattern {
  route: Exclude<OralRouteId, 'mixed' | 'unclear'>;
  patterns: RegExp[];
}

const EN_NEGATION_WINDOW =
  /\b(not|no|never|don't|dont|do not|isn't|isnt|aren't|arent|won't|wont|without|instead of|rather than|hardly)\b/i;

const ZH_NEGATION_WINDOW = /(不是|不需要|不用|不必|并非|不会|没有|别|不要|而不是)/;

const EN_RULES: RulePattern[] = [
  {
    route: 'social_connection',
    patterns: [
      /\btalk\s+(more|with|to)\b/i,
      /\bchat(ting)?\b/i,
      /\bfriends?\b/i,
      /\bclassmates?\b/i,
      /\bface[\s-]to[\s-]face\b/i,
      /\binteract(ing|ion)?\b/i,
      /\bsociali[sz]e\b/i,
      /\bspend\s+time\s+together\b/i,
      /\bbond(ing)?\b/i,
      /\blonely\b|\bisolat(ed|ion)\b/i,
      /\bcommunicate\b/i,
      /\blaugh\s+together\b|\beat\s+together\b/i,
    ],
  },
  {
    route: 'family_contact',
    patterns: [
      /\bcontact\b.*\b(parents?|mum|mom|dad|mother|father|family|home)\b/i,
      /\b(parents?|mum|mom|dad|mother|father|family|home)\b.*\b(contact|call|text|message|reach)\b/i,
      /\bcall\s+(my\s+)?(parents?|mum|mom|dad|home)\b/i,
      /\bmessage\s+(my\s+)?(parents?|mum|mom|dad|family)\b/i,
      /\btext\s+(my\s+)?(parents?|mum|mom|dad)\b/i,
      /\bemergenc(y|ies)\b/i,
      /\bpick\s*(me\s*)?up\b|\bfetch\s*(me)?\b/i,
      /\blet\s+(my\s+)?(parents?|home|family)\s+know\b/i,
      /\burgent\b/i,
    ],
  },
  {
    route: 'focus_rest',
    patterns: [
      /\brest\b.*\b(eyes?|mind|brain)\b/i,
      /\beye\s+strain\b|\btired\s+eyes\b/i,
      /\bscreen\s*(break|time|fatigue)\b/i,
      /\bbreak\s+from\s+(screens?|phones?)\b/i,
      /\bfocus\b|\bconcentrate\b|\bpay\s+attention\b/i,
      /\bnext\s+(lesson|class)\b|\bafter\s+recess\b/i,
      /\bdistract(ed|ion)?\b/i,
      /\beat\s+(properly|well|lunch|food)\b|\bfinish\s+(my\s+)?(food|meal)\b/i,
    ],
  },
];

const ZH_RULES: RulePattern[] = [
  {
    route: 'social_connection',
    patterns: [
      /聊天|聊聊天|谈天|讲话|说话/,
      /和同学|跟同学|与同学|和朋友|跟朋友|朋友们/,
      /面对面/,
      /交流|沟通|互动|相处/,
      /一起吃|一起玩|一起走|散步/,
      /增进感情|交朋友|不孤单/,
    ],
  },
  {
    route: 'family_contact',
    patterns: [
      /联系(家长|父母|妈妈|爸爸|家里|家人)/,
      /(家长|父母|妈妈|爸爸|家里|家人).{0,8}(联系|联络|找|通知|发信息|打电话)/,
      /有急事|紧急情况|突发/,
      /接送|接我|回家|放学/,
      /报平安/,
    ],
  },
  {
    route: 'focus_rest',
    patterns: [
      /眼睛休息|保护眼睛|护眼|屏幕/,
      /专心|专注|集中精神|注意力/,
      /下一节课|上课/,
      /分心|走神/,
      /好好吃饭|专心吃|休息一下|放松/,
    ],
  },
];

function splitClauses(text: string, lang: OralLanguage): string[] {
  if (lang === 'zh') {
    return text
      .split(/[，。！？；、\n]+|但是|不过|可是|而是/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return text
    .split(/[,.;!?\n]+|\b(?:but|however|though|although|instead)\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

function isNegatedInClause(clause: string, matchIndex: number, lang: OralLanguage): boolean {
  const prefix = clause.slice(Math.max(0, matchIndex - 28), matchIndex);
  if (lang === 'zh') {
    return ZH_NEGATION_WINDOW.test(prefix);
  }
  return EN_NEGATION_WINDOW.test(prefix);
}

function isTooBriefOrEmpty(text: string, lang: OralLanguage): boolean {
  const cleaned = text.trim();
  if (!cleaned) return true;
  if (lang === 'zh') {
    const chars = cleaned.replace(/[\s，。！？、,.!?]/g, '');
    if (chars.length < 4) return true;
    if (/^(应该|不应该|可以|不可以|好|不好|不知道|不清楚|是|不是)+$/.test(chars)) {
      return true;
    }
    return false;
  }
  const words = cleaned.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 3) return true;
  if (
    /^(yes|no|yeah|nah|maybe|idk|not sure|i agree|i disagree|ok|okay)[.!?]*$/i.test(
      cleaned,
    )
  ) {
    return true;
  }
  return false;
}

export function classifyFirstResponse(
  rawText: string,
  lang: OralLanguage,
): ClassificationOutcome {
  const text = rawText.trim();
  const rules = lang === 'zh' ? ZH_RULES : EN_RULES;
  const clauses = splitClauses(text, lang);

  const positiveRoutes = new Set<Exclude<OralRouteId, 'mixed' | 'unclear'>>();
  const matchedSignals: string[] = [];
  const negatedSignals: string[] = [];

  for (const clause of clauses) {
    for (const rule of rules) {
      for (const pattern of rule.patterns) {
        const match = pattern.exec(clause);
        if (match) {
          if (isNegatedInClause(clause, match.index, lang)) {
            negatedSignals.push(`${rule.route}:${match[0]}`);
          } else {
            positiveRoutes.add(rule.route);
            matchedSignals.push(`${rule.route}:${match[0]}`);
          }
          break;
        }
      }
    }
  }

  let route: OralRouteId = 'unclear';
  if (positiveRoutes.size > 1) {
    // If both social_connection and family_contact (or multiple themes) are affirmed, ask which to explore.
    route = 'mixed';
  } else if (positiveRoutes.size === 1) {
    route = Array.from(positiveRoutes)[0];
  } else if (isTooBriefOrEmpty(text, lang)) {
    route = 'unclear';
  } else {
    route = 'unclear';
  }

  return buildFollowUpForRoute(route, lang, Array.from(positiveRoutes));
}

const ROUTE_LABELS: Record<
  OralLanguage,
  Record<Exclude<OralRouteId, 'mixed' | 'unclear'>, string>
> = {
  en: {
    social_connection: 'talking with friends',
    family_contact: 'contacting parents',
    focus_rest: 'resting and focusing in class',
  },
  zh: {
    social_connection: '和同学聊天交流',
    family_contact: '联系家长',
    focus_rest: '让眼睛休息和专心上课',
  },
};

function formatMatchedThemes(
  matched: Exclude<OralRouteId, 'mixed' | 'unclear'>[],
  lang: OralLanguage,
): string {
  const labels = matched.map((r) => ROUTE_LABELS[lang][r]);
  if (labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  if (lang === 'zh') {
    return labels.join('和');
  }
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

function buildFollowUpForRoute(
  route: OralRouteId,
  lang: OralLanguage,
  matchedRoutes: Exclude<OralRouteId, 'mixed' | 'unclear'>[],
): ClassificationOutcome {
  if (lang === 'en') {
    switch (route) {
      case 'social_connection':
        return {
          route,
          matchedSignals: ['social_connection'],
          negatedSignals: [],
          acknowledgement:
            'You made a clear point about talking more with friends face to face.',
          followUpQuestion:
            'What could you and your classmates do together during recess?',
          tutorCaption: 'Tell me one or two activities you enjoy doing together.',
        };
      case 'family_contact':
        return {
          route,
          matchedSignals: ['family_contact'],
          negatedSignals: [],
          acknowledgement:
            'It makes sense that students sometimes need to reach their parents.',
          followUpQuestion:
            'What rule would let students contact home when they need to?',
          tutorCaption: 'Think of a fair rule that works for both students and teachers.',
        };
      case 'focus_rest':
        return {
          route,
          matchedSignals: ['focus_rest'],
          negatedSignals: [],
          acknowledgement:
            'Taking a break from screens during recess is a thoughtful point.',
          followUpQuestion:
            'How would taking a screen break help you in the lessons after recess?',
          tutorCaption: 'Share how you might feel or focus better in class.',
        };
      case 'mixed': {
        const themeSummary = formatMatchedThemes(matchedRoutes, 'en');
        return {
          route,
          matchedSignals: matchedRoutes,
          negatedSignals: [],
          acknowledgement: themeSummary
            ? `You raised more than one reason — ${themeSummary}.`
            : 'You raised more than one reason in your answer.',
          followUpQuestion:
            'Which reason feels more important to you, and can you give one example?',
          tutorCaption: 'Pick one reason to focus on and give a quick example.',
        };
      }
      case 'unclear':
      default:
        return {
          route: 'unclear',
          matchedSignals: [],
          negatedSignals: [],
          acknowledgement: 'Thanks for sharing your initial response.',
          followUpQuestion:
            'Could you share one reason or an example from the canteen practice image to explain your view?',
          tutorCaption: 'Give one concrete reason or detail from the picture.',
        };
    }
  }

  // Mandarin (zh)
  switch (route) {
    case 'social_connection':
      return {
        route,
        matchedSignals: ['social_connection'],
        negatedSignals: [],
        acknowledgement: '你提到了多和同学聊天交流，这个观点很贴近校园生活。',
        followUpQuestion: '你和同学们可以在课间一起做些什么？',
        tutorCaption: '可以举一两个你们常一起做的活动。',
      };
    case 'family_contact':
      return {
        route,
        matchedSignals: ['family_contact'],
        negatedSignals: [],
        acknowledgement: '你考虑到有时需要联系家长，这是一个很实际的想法。',
        followUpQuestion: '学校可以定什么规则，让有需要的学生联系家长？',
        tutorCaption: '想想怎样既不影响休息，又能方便联络家里。',
      };
    case 'focus_rest':
      return {
        route,
        matchedSignals: ['focus_rest'],
        negatedSignals: [],
        acknowledgement: '你关注到让眼睛和大脑休息，这点很有道理。',
        followUpQuestion: '不看手机休息一下，对下一节课有什么帮助？',
        tutorCaption: '可以结合下一节课的状态来说一说。',
      };
    case 'mixed': {
      const themeSummary = formatMatchedThemes(matchedRoutes, 'zh');
      return {
        route,
        matchedSignals: matchedRoutes,
        negatedSignals: [],
        acknowledgement: themeSummary
          ? `你同时提到了${themeSummary}。`
          : '你同时提到了几个不同的想法。',
        followUpQuestion: '你最想先谈哪一个原因？可以举一个具体例子吗？',
        tutorCaption: '选一个你觉得最重要的原因，具体说说看。',
      };
    }
    case 'unclear':
    default:
      return {
        route: 'unclear',
        matchedSignals: [],
        negatedSignals: [],
        acknowledgement: '谢谢你先说出自己的想法。',
        followUpQuestion:
          '你能结合这张食堂练习图片，举一个具体的例子或原因来说明你的看法吗？',
        tutorCaption: '试着说出一个具体原因，或图里看到的情况。',
      };
  }
}

const EN_FOLLOWUP_EVIDENCE: Record<
  Exclude<OralRouteId, 'mixed' | 'unclear'>,
  RegExp[]
> = {
  social_connection: [
    /\b(talk|chat|catch\s+up|hang\s+out|laugh|bond)\b.*\b(friends?|classmates?|together|recess|canteen)\b/i,
    /\b(friends?|classmates?)\b.*\b(talk|chat|eat|walk|play|study|revise|together)\b/i,
    /\b(eat|walk|play|study|revise|sit)\s+(together|with\s+(my\s+)?(friends?|classmates?))\b/i,
    /\bboard\s+games?\b|\bcard\s+games?\b|\bsports?\b|\bbasketball\b/i,
  ],
  family_contact: [
    /\b(rule|rules|policy|allow(ed)?|permit(ted)?|permission)\b/i,
    /\b(ask|tell|inform)\s+(a\s+|the\s+)?(teacher|staff|office)\b/i,
    /\b(general\s+office|designated\s+(area|spot|zone)|school\s+office)\b/i,
    /\b(only\s+for|in\s+case\s+of)\s+(an?\s+)?(emergenc(y|ies)|urgent)\b/i,
    /\b(contact|call|message|text)\s+(home|parents?|mum|mom|dad|family)\b/i,
    /\bkeep\s+(phones?\s+)?(in|inside)\s+(our\s+|their\s+)?bags?\b/i,
  ],
  focus_rest: [
    /\b(focus|concentrate|pay\s+attention)\b.*\b(class|lesson|lessons|teacher|afternoon)\b/i,
    /\b(class|lesson|lessons|after\s+recess)\b.*\b(focus|concentrate|attention|alert|fresh|ready)\b/i,
    /\b(rest|less\s+tired|fresh(er)?)\b.*\b(eyes?|mind|brain|head)\b/i,
    /\b(eyes?|mind|brain)\b.*\b(rest|fresh|less\s+tired|strain)\b/i,
  ],
};

const ZH_FOLLOWUP_EVIDENCE: Record<
  Exclude<OralRouteId, 'mixed' | 'unclear'>,
  RegExp[]
> = {
  social_connection: [
    /一起(吃|聊|散步|走走|玩|打球|复习|讨论|做作业|分享)/,
    /(和|跟|与)(同学|朋友).{0,8}(聊|吃|走|玩|交流|沟通|分享|散步)/,
    /(课间|食堂).{0,8}(聊天|交流|交朋友|互动)/,
  ],
  family_contact: [
    /(规则|规定|制度|办法|允许|许可|同意)/,
    /(向|请|经|找)(老师|值班老师).{0,6}(说明|同意|申请|批准)/,
    /(指定区域|指定地点|办公室旁|学校办公室).{0,10}(联系|发信息|打电话|用手机)/,
    /(急事|紧急情况|紧急时).{0,10}(联系|发信息|打电话|用手机)/,
    /(联系|联络|通知)(家长|父母|家里)/,
  ],
  focus_rest: [
    /(下一节课|上课).{0,10}(专心|专注|集中|精神|听讲|状态)/,
    /(专心|专注|集中精神|注意力).{0,10}(上课|听讲|学习|课程)/,
    /(眼睛|大脑).{0,8}(休息|没那么累|放松|不累)/,
  ],
};

function hasAffirmativeFollowUpEvidence(
  text: string,
  route: OralRouteId,
  lang: OralLanguage,
): boolean {
  const trimmed = text.trim();
  if (!trimmed || route === 'unclear') return false;

  const map = lang === 'zh' ? ZH_FOLLOWUP_EVIDENCE : EN_FOLLOWUP_EVIDENCE;
  const routesToCheck: Exclude<OralRouteId, 'mixed' | 'unclear'>[] =
    route === 'mixed'
      ? ['social_connection', 'family_contact', 'focus_rest']
      : [route];

  const clauses = splitClauses(trimmed, lang);
  for (const clause of clauses) {
    for (const r of routesToCheck) {
      for (const pattern of map[r]) {
        const match = pattern.exec(clause);
        if (match && !isNegatedInClause(clause, match.index, lang)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function generateCoachingFeedback(
  route: OralRouteId,
  _firstAnswer: string,
  followUpAnswer: string,
  lang: OralLanguage,
): CoachingFeedback {
  const followUpTrimmed = followUpAnswer.trim();
  const isShortFollowUp =
    lang === 'zh'
      ? followUpTrimmed.replace(/[\s，。！？、,.!?]/g, '').length < 8
      : followUpTrimmed.split(/\s+/).filter(Boolean).length < 6;
  const hasRouteEvidence = hasAffirmativeFollowUpEvidence(
    followUpTrimmed,
    route,
    lang,
  );

  if (lang === 'en') {
    if (!hasRouteEvidence) {
      if (route === 'social_connection') {
        return {
          acknowledgement: 'You submitted your follow-up response.',
          suggestion:
            'Your follow-up did not name a shared recess activity with classmates. If you want to support your first point, suggest one concrete thing you and your friends could do together — or explain clearly if you prefer quiet time alone.',
          exampleSentence:
            'For example: "If our phones are in our bags, we can eat together at the canteen table and catch up on our morning lessons."',
        };
      }
      if (route === 'family_contact') {
        return {
          acknowledgement: 'You submitted your follow-up response.',
          suggestion:
            'Your follow-up did not yet describe a school rule for contacting parents. Try naming where and when students could be allowed to message home during recess.',
          exampleSentence:
            'For example: "Students could keep phones in their bags during recess, and ask a teacher or step aside near the office if they urgently need to message their parents."',
        };
      }
      if (route === 'focus_rest') {
        return {
          acknowledgement: 'You submitted your follow-up response.',
          suggestion:
            'Your follow-up did not yet link a screen break to your next lesson. Try stating one clear way resting your eyes at recess helps you focus in class.',
          exampleSentence:
            'For example: "When I eat without checking my phone, my eyes feel fresher and I can concentrate better during the afternoon Science lesson."',
        };
      }
      return {
        acknowledgement: 'You submitted your follow-up response.',
        suggestion:
          'Your answer did not clearly connect to phone use during school recess yet. State a clear stand ("I think students should..."), then give one school-canteen reason or rule.',
        exampleSentence:
          'For example: "I think students should put their phones away during recess because it gives us time to eat properly and talk to our friends sitting across from us."',
      };
    }

    switch (route) {
      case 'social_connection':
        return {
          acknowledgement:
            'You named a concrete way to spend recess with classmates.',
          suggestion: isShortFollowUp
            ? 'Try adding one specific detail — such as what you talk about over lunch or where you walk together — so your answer sounds fuller.'
            : 'Nice link between putting phones away and spending time with classmates. To make it even stronger, connect that activity to how it helps friendships over the school term.',
          exampleSentence:
            'For example: "If our phones are in our bags, we can eat together at the canteen table and catch up on our morning lessons instead of scrolling quietly."',
        };
      case 'family_contact':
        return {
          acknowledgement:
            'You suggested a practical way for students to contact parents when needed.',
          suggestion: isShortFollowUp
            ? 'State clearly where and when a student could use a phone — for example, at the general office or for urgent parent messages — to make your rule practical.'
            : 'Good practical thinking. You can strengthen your answer by explaining how your rule avoids disrupting recess while keeping urgent contact easy.',
          exampleSentence:
            'For example: "Students could keep phones in their bags during recess, and ask a teacher or step aside near the office if they urgently need to message their parents."',
        };
      case 'focus_rest':
        return {
          acknowledgement:
            'You connected taking a screen break at recess to resting and focusing in class.',
          suggestion: isShortFollowUp
            ? 'Name one clear benefit for the next lesson, such as feeling less tired or focusing faster when the teacher starts.'
            : 'Clear link between resting your eyes at recess and focusing in class. Adding a short personal example will make your response stand out.',
          exampleSentence:
            'For example: "When I eat without checking my phone, my eyes feel fresher and I can concentrate better during the afternoon Science lesson."',
        };
      case 'mixed':
      default:
        return {
          acknowledgement:
            'You followed up with a concrete point on the recess topic.',
          suggestion:
            'When you have two good points, pick one main reason first, explain it with a canteen example, and then briefly mention the second point.',
          exampleSentence:
            'For example: "Mainly, putting phones away helps us chat with friends at the canteen; for urgent family messages, students can check near the office."',
        };
    }
  }

  // Mandarin (zh)
  if (!hasRouteEvidence) {
    if (route === 'social_connection') {
      return {
        acknowledgement: '你已经提交了这次的跟进回答。',
        suggestion:
          '这次回答还没有具体说出你和同学在课间可以一起做什么。如果想接着第一个观点展开，可以举一两个一起吃饭、散步或聊天的例子；如果你更喜欢安静休息，也可以直接说明理由。',
        exampleSentence:
          '参考说法：“把手机放进书包后，我们可以一边在食堂吃东西，一边聊聊刚才上课的内容。”',
      };
    }
    if (route === 'family_contact') {
      return {
        acknowledgement: '你已经提交了这次的跟进回答。',
        suggestion:
          '这次回答还没有提出学校联系家长的具体规则。试着说明在什么情况下、在哪个地点允许学生联系家长，回答会更有说服力。',
        exampleSentence:
          '参考说法：“平时课间把手机收在书包里，如果真的有急事需要联系家长，可以向值班老师说明，再到指定区域发信息。”',
      };
    }
    if (route === 'focus_rest') {
      return {
        acknowledgement: '你已经提交了这次的跟进回答。',
        suggestion:
          '这次回答还没有说明不看手机休息对下一节课的具体帮助。可以结合上课专注度或眼睛休息来补充一个例子。',
        exampleSentence:
          '参考说法：“课间不看手机，好好吃一顿饭，下一节课上数学或华文时，精神会更好，也更容易专心听讲。”',
      };
    }
    return {
      acknowledgement: '你已经提交了这次的回答。',
      suggestion:
        '你的回答还没有清楚扣紧“课间休息时该不该收起手机”这个主题。建议先明确表态（“我认为应该/不应该……”），再结合食堂场景说出一个具体原因。',
      exampleSentence:
        '参考说法：“我认为学生在课间应该把手机收起来，因为这样才能专心吃饭，也能面对面和同学聊天。”',
    };
  }

  switch (route) {
    case 'social_connection':
      return {
        acknowledgement: '你举出了课间和同学一起活动的例子，紧扣了主题。',
        suggestion: isShortFollowUp
          ? '回答可以再具体一点，例如说说你们在食堂一起聊什么、或一起去哪里走动，这样内容会更充实。'
          : '你把“收起手机”和“同学互动”联系得很自然。如果能再补充一句这对同学感情的帮助，表达会更完整。',
        exampleSentence:
          '参考说法：“把手机放进书包后，我们可以一边在食堂吃东西，一边聊聊刚才上课的内容，大家的关系会更亲近。”',
      };
    case 'family_contact':
      return {
        acknowledgement: '你提出了让有需要的学生联系家长的具体办法。',
        suggestion: isShortFollowUp
          ? '可以把规则说得更具体一些，例如规定在办公室旁或经老师同意后联系家长，这样更有说服力。'
          : '你的建议很合理。试着再说明一下，这个规则为什么既能照顾到联系家长的需要，又不会让大家一直低头看手机。',
        exampleSentence:
          '参考说法：“平时课间把手机收在书包里，如果真的有急事需要联系家长，可以向值班老师说明，再到指定区域发信息。”',
      };
    case 'focus_rest':
      return {
        acknowledgement: '你把课间不看手机和休息、专心上课联系起来了。',
        suggestion: isShortFollowUp
          ? '试着说出休息后对下一节课的具体帮助，比如眼睛没那么累、老师讲课时更容易集中精神。'
          : '你把课间休息和下一节课的专注度联系起来了，再加一个自己平时的例子会更生动。',
        exampleSentence:
          '参考说法：“课间不看手机，好好吃一顿饭，下一节课上数学或华文时，精神会更好，也更容易专心听讲。”',
      };
    case 'mixed':
    default:
      return {
        acknowledgement: '你围绕课间使用手机补充了具体的想法。',
        suggestion:
          '如果有两个原因，可以先重点讲清楚其中一个，举一个食堂里的例子，再顺带补充另一个方面，条理会更清楚。',
        exampleSentence:
          '参考说法：“我认为最重要的是课间能和同学面对面聊天；如果真的需要联系家长，可以经老师同意后在指定地点发信息。”',
      };
  }
}
