import {
  EN_MAIN_CAPTION,
  EN_MAIN_QUESTION,
  ZH_MAIN_CAPTION,
  ZH_MAIN_QUESTION,
  ZH_READING_LINES,
  type OralLanguage,
  type OralRouteId,
} from './oralPractice';
import {
  classifyFirstResponse,
  generateCoachingFeedback,
  type ClassificationOutcome,
  type CoachingFeedback,
} from '../lib/oralRules';

const TOPIC_IDS = ['canteen-recess', 'food-waste', 'peer-support'] as const;
export type PracticeTopicId = (typeof TOPIC_IDS)[number];

type LocalizedText = Readonly<Record<OralLanguage, string>>;

export interface PracticeTopic {
  readonly id: PracticeTopicId;
  readonly title: LocalizedText;
  readonly question: LocalizedText;
  readonly caption: LocalizedText;
  readonly description: LocalizedText;
  readonly readingLines: readonly string[];
  readonly video: string;
  readonly poster: string;
}

export const PRACTICE_TOPICS: Record<PracticeTopicId, PracticeTopic> = {
  'canteen-recess': {
    id: 'canteen-recess',
    title: { en: 'Phones at recess', zh: '课间使用手机' },
    question: { en: EN_MAIN_QUESTION, zh: ZH_MAIN_QUESTION },
    caption: { en: EN_MAIN_CAPTION, zh: ZH_MAIN_CAPTION },
    description: {
      en: 'Students have lunch in a school canteen. One places a phone face down next to their tray. A group talks together at a table.',
      zh: '学生在学校食堂吃午餐。一名学生把手机朝下放在餐盘旁，另一桌的同学围坐在一起聊天。',
    },
    readingLines: ZH_READING_LINES,
    video: '/stimuli/canteen-recess.mp4',
    poster: '/stimuli/canteen-recess.jpg',
  },
  'food-waste': {
    id: 'food-waste',
    title: { en: 'Reducing food waste', zh: '减少食物浪费' },
    question: {
      en: 'How could your school reduce food waste at recess? Explain one idea.',
      zh: '学校可以怎样减少课间的食物浪费？请说明一个做法。',
    },
    caption: {
      en: 'Think about what students or the canteen could do.',
      zh: '想一想，同学或食堂可以怎么做。',
    },
    description: {
      en: 'Students queue at a canteen stall. One asks for a smaller portion. At the return station, a tray with leftovers sits next to an empty plate.',
      zh: '学生在食堂摊位排队。一名学生请摊主少盛一点。餐盘回收处，一个有剩饭的餐盘放在空盘旁边。',
    },
    readingLines: [
      '课间休息时，同学们拿着餐盘在食堂排队，等摊主盛饭。',
      '每个人的胃口都不一样，有时饭菜拿多了，吃不完就会浪费。',
      '有的同学会请摊主先盛少一点，吃得完才决定要不要再添。',
      '学校也可以和食堂摊主商量，让学生选择适合自己的分量。',
    ],
    video: '/stimuli/food-waste.mp4',
    poster: '/stimuli/food-waste.jpg',
  },
  'peer-support': {
    id: 'peer-support',
    title: { en: 'Welcoming a new classmate', zh: '欢迎新同学' },
    question: {
      en: 'How would you help a new classmate feel welcome at school? Explain what you would do.',
      zh: '如果班上来了一位新同学，你会怎么做，让对方感到受欢迎？',
    },
    caption: {
      en: 'Imagine meeting the new classmate in the school library.',
      zh: '想象你在学校图书馆遇到这位新同学。',
    },
    description: {
      en: 'In the school library, a student approaches a classmate by the shelves, points out a book, and helps bring it to a study table.',
      zh: '在学校图书馆里，一位学生走到书架旁的同学身边，指给对方看一本书，然后帮忙把书拿到学习桌上。',
    },
    readingLines: [
      '图书馆里，一位新同学站在书架前，四处张望。',
      '另一位同学走上前，问对方想找哪一本书，并指给对方看。',
      '找到书以后，两人可以坐在一起，聊一聊各自喜欢的故事。',
      '一句问候或一次小小的帮助，都能让新同学更自在。',
    ],
    video: '/stimuli/peer-support.mp4',
    poster: '/stimuli/peer-support.jpg',
  },
};

export function parsePracticeTopic(value: string | null): PracticeTopicId | null {
  return TOPIC_IDS.find((id) => id === value) ?? null;
}

export function drawPracticeTopic(
  previous: PracticeTopicId | null,
  random = Math.random,
): PracticeTopicId {
  const candidates = TOPIC_IDS.filter((id) => id !== previous);
  return candidates[Math.floor(random() * candidates.length)] ?? candidates[0];
}

export type TopicFollowUp = Omit<ClassificationOutcome, 'route'> & { route: string };

interface TopicRule {
  route: string;
  patterns: Record<OralLanguage, readonly RegExp[]>;
  question: LocalizedText;
  tip: LocalizedText;
  example: LocalizedText;
}

const RULES: Record<Exclude<PracticeTopicId, 'canteen-recess'>, readonly TopicRule[]> = {
  'food-waste': [
    {
      route: 'portion_size',
      patterns: {
        en: [
          /\b(?:portion sizes?|(?:small(?:er)?|half|different|right|suitable) (?:portions?|servings?))\b/i,
          /\b(?:take|serve|order|ask for|have|give) (?:a )?(?:little )?less (?:rice|food|noodles)\b/i,
          /\b(?:choose|pick|offer|adjust|change) (?:(?:our?|their|a|the|different|food|right|my) ){0,3}(?:portions?|servings?)\b/i,
          /\b(?:only (?:take|order) what (?:they|we|you|I) can (?:eat|finish)|go back for seconds)\b/i,
        ],
        zh: [
          /(?:分量|份量|小份|大份|半份|少(?:盛|拿|点|打|买|装|舀)|适量)/u,
          /(?:吃多少(?:拿|盛|点|买)多少|吃完再(?:添|拿|加))/u,
        ],
      },
      question: {
        en: 'How could students choose a portion they can finish while keeping the queue moving?',
        zh: '学生怎样选择自己吃得完的分量，又不耽误后面排队的人？',
      },
      tip: {
        en: 'If you want to build on portion sizes, give one action a student could take at the counter and say why it could help.',
        zh: '如果你想从饭菜分量谈起，可以说说学生在柜台前能怎么做，以及这样做有什么用。',
      },
      example: {
        en: 'For example: “The stall could offer small and regular plates so students can decide before reaching the counter.”',
        zh: '参考说法：“食堂可以在菜单上标明小份和普通份，让同学排队时就能选好。”',
      },
    },
    {
      route: 'school_policy',
      patterns: {
        en: [
          /\b(?:school|canteen|stall|teachers?|vendors?) (?:could|should|can|must|have to|need to) (?:start|run|introduce|set|make|create|put|display|collect|track|weigh|monitor|donate|redistribute|remind|adjust|change|reduce|plan)\b.{0,42}\b(?:waste|food|leftovers?|rules?|polic(?:y|ies)|campaigns?|programmes?|signs?|posters?)\b/i,
          /\b(?:food[- ]waste|waste[- ]reduction|clean[- ]plate) (?:rules?|polic(?:y|ies)|campaigns?|programmes?|programs?)\b/i,
          /\b(?:track|weigh|collect|monitor) (?:(?:the|all|remaining|food) ){0,2}(?:leftovers?|waste)\b/i,
          /\b(?:put up|display|post) (?:(?:a|some|waste|reminder) ){0,2}(?:signs?|posters?)\b/i,
        ],
        zh: [
          /(?:学校|食堂|校方|老师|摊主).{0,8}(?:规定|规则|措施|活动|宣传|海报|提醒|记录|称重|统计|调整|准备更少)/u,
          /(?:(?:规定|规则|措施|活动).{0,6}(?:浪费|剩饭)|(?:收集|称重|统计|记录)(?:厨余|剩饭|剩菜))/u,
        ],
      },
      question: {
        en: 'What could the school or canteen do each week to see whether your idea is working?',
        zh: '学校或食堂每个星期可以怎么做，才知道这个办法有没有效果？',
      },
      tip: {
        en: 'If you want to propose a school-wide change, say who would do it and how they could tell whether students leave less food.',
        zh: '如果你想提出全校都能实行的办法，可以说明由谁负责，以及怎样知道剩饭有没有减少。',
      },
      example: {
        en: 'For example: “The canteen could record how much food is left each Friday, then plan how much to prepare the following week.”',
        zh: '参考说法：“食堂可以每星期五记录剩下的饭菜，再调整下一周准备的分量。”',
      },
    },
  ],
  'peer-support': [
    {
      route: 'practical_help',
      patterns: {
        en: [
          /\b(?:show|tell|teach|take|walk|guide|bring|direct|help|point)\b.{0,45}\b(?:where to go|library|classroom|books?|shelves?|timetable)\b/i,
          /\b(?:find|locate) (?:(?:a|their|the|some) )?(?:books?|classroom|library|shelves?)\b/i,
          /\b(?:give|share|lend|draw)\b.{0,24}\b(?:map|timetable|directions)\b/i,
        ],
        zh: [
          /(?:带|领|陪|帮|告诉|指给|指路|介绍).{0,16}(?:找(?:书|到)|书架|教室|图书馆|课室|学校|路线|位置|地方|借书)/u,
          /(?:(?:帮忙|一起|帮.{0,3})找书|(?:分享|给).{0,6}(?:地图|时间表|课表))/u,
        ],
      },
      question: {
        en: 'How would you help the new classmate find their way next time without you?',
        zh: '你会怎么做，让这位新同学下次也能自己找到要去的地方？',
      },
      tip: {
        en: 'If you want to offer practical help, name a place and give one detail that would help the classmate find it independently.',
        zh: '如果你想提供实际帮助，可以说出一个地方，再补充一个能让对方下次自己找到它的提示。',
      },
      example: {
        en: 'For example: “I would show them the library’s shelf signs and help them use the catalogue to find their next book.”',
        zh: '参考说法：“我会先给这位同学看书架上的分类标志，再教对方用图书目录找下一本书。”',
      },
    },
    {
      route: 'social_invitation',
      patterns: {
        en: [
          /\b(?:invite|(?:ask|encourage|welcome) (?:them|her|him|the new (?:student|classmate)))\b.{0,35}\b(?:join|sit|play|eat|chat|talk|come|lunch|group|club|game|activity)\b/i,
          /\b(?:sit|eat|play|chat|talk|hang out|spend time|have lunch) (?:together|with (?:them|her|him|the new (?:student|classmate)))\b/i,
          /\b(?:introduce (?:them|her|him|myself|our group|the new (?:student|classmate))|make (?:a new friend|friends with))\b/i,
        ],
        zh: [
          /(?:邀请|约|请|叫).{0,10}(?:一起|加入|坐|玩|聊天|吃饭)/u,
          /(?:一起(?:吃饭|坐|玩|聊天|参加|读书|看书)|交朋友|主动(?:打招呼|聊天)|介绍.{0,7}(?:给|认识|其他同学))/u,
        ],
      },
      question: {
        en: 'What would you say to invite the classmate to join in without making them feel pressured?',
        zh: '你会怎么开口邀请这位同学参加，同时让对方觉得可以自由选择？',
      },
      tip: {
        en: 'If you want to extend an invitation, try saying the words you would actually use and leave the classmate free to say no.',
        zh: '如果你想发出邀请，可以试着说出你会用的那句话，并让对方可以自在地拒绝。',
      },
      example: {
        en: 'For example: “We’re playing a game after lunch. You’re welcome to join if you feel like it.”',
        zh: '参考说法：“我们午饭后会玩桌游。你有兴趣的话，可以和我们一起玩。”',
      },
    },
  ],
};

const CONTRAST: Record<OralLanguage, RegExp> = {
  en: /[.!?;,\n]|\b(?:but|however|instead(?!\s+of)|on the other hand)\b/iu,
  zh: /[，。！？；、,.!?;]|(?:但是|不过|可是|反而|而是)/u,
};

const NEGATION: Record<OralLanguage, RegExp> = {
  en: /\b(?:not|no|never|don't|isn't|aren't|shouldn't|wouldn't|won't|can't|cannot|without|avoid|rather than|instead of)\b/iu,
  zh: /(?:不是|没有|不想|不必|不用|无需|不要|不能|不该|不应该|不需要|不打算|不愿意|不会|不赞成|不建议|并非|没必要|别)/u,
};

function neutralFollowUp(
  topicId: Exclude<PracticeTopicId, 'canteen-recess'>,
  mixed: boolean,
  lang: OralLanguage,
): string {
  if (mixed) {
    return lang === 'zh'
      ? '你想先谈哪一个办法？请用一个具体例子说明。'
      : 'Which idea would you like to explore first? Give one specific example.';
  }
  if (topicId === 'food-waste') {
    return lang === 'zh'
      ? '在食堂用餐时，有什么小改变能让饭菜少被浪费？请举例。'
      : 'What is one small change that could help people leave less food at the canteen? Give an example.';
  }
  return lang === 'zh'
    ? '如果在图书馆遇到新同学，你会说什么或做什么？请举例。'
    : 'If you met the new classmate in the library, what would you say or do? Give an example.';
}

export function classifyTopicResponse(
  topicId: PracticeTopicId,
  input: string,
  lang: OralLanguage,
): TopicFollowUp {
  if (topicId === 'canteen-recess') {
    return classifyFirstResponse(input, lang);
  }

  const clauses = input.normalize('NFKC').replace(/’/g, "'").split(CONTRAST[lang]);
  const matched = new Set<string>();
  const negated = new Set<string>();

  for (const clause of clauses) {
    for (const rule of RULES[topicId]) {
      for (const pattern of rule.patterns[lang]) {
        const match = pattern.exec(clause);
        if (!match) continue;
        const prefix = clause.slice(0, match.index).slice(lang === 'zh' ? -8 : -42);
        const matchedAction = match[0].replace(/\bnot to waste\b|不要浪费/iu, 'prevent waste');
        if (NEGATION[lang].test(prefix + matchedAction)) {
          negated.add(rule.route);
        } else {
          matched.add(rule.route);
        }
        break;
      }
    }
  }

  const signals = [...matched];
  const conflicting = signals.some((signal) => negated.has(signal));
  const mixed = signals.length > 1 || conflicting;
  const rule = !mixed && RULES[topicId].find((item) => item.route === signals[0]);

  return {
    route: rule ? rule.route : mixed ? 'mixed' : 'unclear',
    matchedSignals: signals,
    negatedSignals: [...negated],
    acknowledgement: lang === 'zh' ? '谢谢你作答。' : 'Thanks for answering.',
    followUpQuestion: rule ? rule.question[lang] : neutralFollowUp(topicId, mixed, lang),
    tutorCaption: lang === 'zh' ? '请说一个具体例子。' : 'Try giving one specific example.',
  };
}

const CANTEEN_ROUTES: readonly OralRouteId[] = [
  'social_connection',
  'family_contact',
  'focus_rest',
  'mixed',
  'unclear',
];

export function generateTopicFeedback(
  topicId: PracticeTopicId,
  route: string,
  first: string,
  followUp: string,
  lang: OralLanguage,
): CoachingFeedback {
  if (topicId === 'canteen-recess') {
    const canteenRoute = CANTEEN_ROUTES.find((item) => item === route) ?? 'unclear';
    return generateCoachingFeedback(canteenRoute, first, followUp, lang);
  }

  const rule = RULES[topicId].find((item) => item.route === route);
  const example = rule ?? RULES[topicId][0];
  return {
    acknowledgement: lang === 'zh' ? '谢谢你完成这轮练习。' : 'Thanks for completing this practice turn.',
    suggestion: rule
      ? rule.tip[lang]
      : lang === 'zh'
        ? '再试一次时，可以先选一个做法，说明谁会怎么做，再解释为什么有帮助。'
        : 'On your next try, choose one action. Say who would do it, then explain why it could help.',
    exampleSentence: example.example[lang],
  };
}
