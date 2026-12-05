export type OralLanguage = 'en' | 'zh';

export type OralRouteId =
  | 'social_connection'
  | 'family_contact'
  | 'focus_rest'
  | 'mixed'
  | 'unclear';

export interface BilingualStrings {
  brandName: string;
  modeTag: string;
  switchLangConfirmTitle: string;
  switchLangConfirmBody: string;
  switchLangConfirmAction: string;
  switchLangCancelAction: string;
  entryTitle: string;
  entrySubtitle: string;
  entryChoosePrompt: string;
  entryEnglishBtn: string;
  entryEnglishDesc: string;
  entryMandarinBtn: string;
  entryMandarinDesc: string;
  entryPrivacyNote: string;
  mathLinkLabel: string;
  imageAlt: string;
  imageCaption: string;
  previousAnswerLabel: string;
  editPreviousAnswer: string;
  tutorPrefix: string;
  replayAudio: string;
  muteAudio: string;
  unmuteAudio: string;
  stopAction: string;
  startVoiceExam: string;
  startVoiceExamHint: string;
  cancelRecording: string;
  checkingVoice: string;
  voicePackRequired: string;
  voiceUnsupported: string;
  voicePermissionDenied: string;
  requestingMicPermission: string;
  voiceMicNotFound: string;
  voiceMicInUse: string;
  voiceMicUnavailable: string;
  voiceCaptureFailed: string;
  voiceNoSpeech: string;
  retryVoiceSetup: string;
  answerByVoice: string;
  yourResponseLabel: string;
  responsePlaceholder: string;
  submitResponse: string;
  retryVoice: string;
  speakingStatus: string;
  listeningStatus: string;
  processingStatus: string;
  prepEyebrow: string;
  prepTitle: string;
  prepPromptLabel: string;
  prepTimerLabel: string;
  prepUntimed: string;
  prepOneMin: string;
  prepTwoMin: string;
  prepTimeLeft: string;
  prepTimeUp: string;
  prepStartBtn: string;
  plannedEyebrow: string;
  interactionEyebrow: string;
  readingEyebrow: string;
  readingTitle: string;
  readingReadAloudBtn: string;
  readingSilentDoneBtn: string;
  readingTranscriptLabel: string;
  readingConfirmBtn: string;
  conversation1Eyebrow: string;
  conversation2Eyebrow: string;
  feedbackEyebrow: string;
  feedbackTitle: string;
  feedbackSuggestionLabel: string;
  feedbackExampleLabel: string;
  feedbackRetryBtn: string;
  feedbackEditFirstBtn: string;
  feedbackRestartBtn: string;
  emptyInputError: string;
  installPackBtn: string;
  installingPackStatus: string;
  installPackFailed: string;
  listenPrompt: string;
  replayShort: string;
  muteShort: string;
  unmuteShort: string;
  viewPracticeImage: string;
  mathsPracticeLabel: string;
}

export const EN_STRINGS: BilingualStrings = {
  brandName: 'Kampung Tuition',
  modeTag: 'Oral Practice',
  switchLangConfirmTitle: 'Switch to 华语?',
  switchLangConfirmBody:
    'Changing language will stop audio and start a fresh Mandarin oral practice session.',
  switchLangConfirmAction: 'Start fresh in 华语',
  switchLangCancelAction: 'Stay in English',
  entryTitle: 'Secondary Oral Practice',
  entrySubtitle:
    'Practise speaking clearly at your own pace with a patient on-device tutor.',
  entryChoosePrompt: 'Choose your language to begin',
  entryEnglishBtn: 'English',
  entryEnglishDesc: 'Planned Response & Spoken Interaction (Sec G3 format)',
  entryMandarinBtn: '华语 (Mandarin)',
  entryMandarinDesc: '朗读短文与会话 (中学 G3 练习)',
  entryPrivacyNote: 'Your spoken responses stay on this device during this session.',
  mathLinkLabel: 'Looking for the Maths lesson? Open /math',
  imageAlt:
    'Practice image of a Singapore school canteen during recess: a student meal tray, a water bottle, and a smartphone placed face-down on a table in the foreground, with secondary school students talking at canteen tables behind.',
  imageCaption:
    'Practice image: School canteen at recess. (Official exams use a short video; this practice uses a still image.)',
  previousAnswerLabel: 'Your first answer',
  editPreviousAnswer: 'Edit first answer',
  tutorPrefix: 'Tutor',
  replayAudio: 'Replay tutor prompt',
  muteAudio: 'Mute tutor audio',
  unmuteAudio: 'Unmute tutor audio',
  stopAction: 'Stop',
  startVoiceExam: 'Start spoken exam',
  startVoiceExamHint: 'The tutor will speak first. Your microphone will listen on this device after each prompt.',
  cancelRecording: 'Cancel recording',
  checkingVoice: 'Checking on-device microphone support…',
  voicePackRequired: 'Install the local speech pack to use the microphone for this exam.',
  voiceUnsupported: 'On-device speech recognition is unavailable for this language in your browser.',
  voicePermissionDenied: 'Your browser blocked the microphone. Allow microphone access, then retry.',
  requestingMicPermission: 'Requesting microphone access…',
  voiceMicNotFound: 'No microphone was found. Connect a microphone, then try again.',
  voiceMicInUse:
    'Your microphone is busy or could not be opened. Close other apps using it, then try again.',
  voiceMicUnavailable:
    'Could not access the microphone in this browser. Check your device settings, then try again.',
  voiceCaptureFailed: 'The microphone could not capture your answer. Please try again.',
  voiceNoSpeech: 'No speech was detected. Please try again.',
  retryVoiceSetup: 'Check microphone again',
  answerByVoice: 'Answer by voice',
  yourResponseLabel: 'Your response (editable)',
  responsePlaceholder: 'Type or edit your response here…',
  submitResponse: 'Use this answer',
  retryVoice: 'Record again',
  speakingStatus: 'Tutor is speaking…',
  listeningStatus: 'Listening on device… Speak when ready.',
  processingStatus: 'Processing speech…',
  prepEyebrow: 'Preparation · Practice Image',
  prepTitle: 'Get ready for your Planned Response',
  prepPromptLabel: 'Question to prepare',
  prepTimerLabel: 'Preparation timer',
  prepUntimed: 'Untimed',
  prepOneMin: '1 min',
  prepTwoMin: '2 min',
  prepTimeLeft: 'Time remaining',
  prepTimeUp: 'Preparation time is up — start whenever you are ready.',
  prepStartBtn: 'Start Planned Response',
  plannedEyebrow: 'Part 1 · Planned Response',
  interactionEyebrow: 'Part 2 · Spoken Interaction',
  readingEyebrow: 'Part 1 · Reading Aloud',
  readingTitle: 'Read the passage aloud',
  readingReadAloudBtn: '',
  readingSilentDoneBtn: '',
  readingTranscriptLabel: '',
  readingConfirmBtn: '',
  conversation1Eyebrow: 'Part 2 · Conversation',
  conversation2Eyebrow: 'Part 2 · Follow-up',
  feedbackEyebrow: 'Tutor Coaching',
  feedbackTitle: 'Specific coaching suggestion',
  feedbackSuggestionLabel: 'What to try next',
  feedbackExampleLabel: 'Example you can adapt',
  feedbackRetryBtn: 'Retry follow-up',
  feedbackEditFirstBtn: 'Edit first answer',
  feedbackRestartBtn: 'Start new practice',
  emptyInputError: 'Please speak or type a short response before continuing.',
  installPackBtn: 'Install local voice pack',
  installingPackStatus: 'Installing local voice pack…',
  installPackFailed:
    'Could not install the local voice pack. Try installing it again.',
  listenPrompt: 'Listen to tutor',
  replayShort: 'Replay',
  muteShort: 'Mute',
  unmuteShort: 'Unmute',
  viewPracticeImage: 'View practice image',
  mathsPracticeLabel: 'Maths practice',
};

export const ZH_STRINGS: BilingualStrings = {
  brandName: 'Kampung Tuition',
  modeTag: '口试练习',
  switchLangConfirmTitle: '切换成 English？',
  switchLangConfirmBody: '切换语言会停止当前语音，并重新开始英语口试练习。',
  switchLangConfirmAction: '切换并重新开始',
  switchLangCancelAction: '继续华语练习',
  entryTitle: '中学口试练习',
  entrySubtitle: '按自己的节奏练习表达，本地导师会耐心倾听并给出具体建议。',
  entryChoosePrompt: '请选择练习语言',
  entryEnglishBtn: 'English',
  entryEnglishDesc: 'Planned Response & Spoken Interaction',
  entryMandarinBtn: '华语',
  entryMandarinDesc: '朗读短文与会话（中学 G3 练习）',
  entryPrivacyNote: '本次练习的语音回答只在当前设备上处理。',
  mathLinkLabel: '数学课程入口：/math',
  imageAlt:
    '练习图片：新加坡学校食堂课间休息场景，前景桌上有餐盘、水壶和朝下放着的手机，后方有穿校服的中学生围坐交谈。',
  imageCaption:
    '练习图片：学校食堂课间休息。（正式考试使用短视频，本练习使用静态图片。）',
  previousAnswerLabel: '上一个回答',
  editPreviousAnswer: '修改第一个回答',
  tutorPrefix: '导师',
  replayAudio: '重播导师提示',
  muteAudio: '静音导师语音',
  unmuteAudio: '开启导师语音',
  stopAction: '停止',
  startVoiceExam: '开始口试',
  startVoiceExamHint: '导师会先说话。每次提示结束后，麦克风会在本机收听你的回答。',
  cancelRecording: '取消录音',
  checkingVoice: '正在检查本机麦克风支持……',
  voicePackRequired: '请安装本地语音包，以便在口试中使用麦克风。',
  voiceUnsupported: '当前浏览器不支持此语言的本地语音识别。',
  voicePermissionDenied: '浏览器已阻止使用麦克风。请允许访问麦克风，然后重试。',
  requestingMicPermission: '正在请求麦克风权限……',
  voiceMicNotFound: '未检测到麦克风。请连接麦克风后重试。',
  voiceMicInUse: '麦克风正被其他应用占用或无法打开。请关闭占用麦克风的应用后重试。',
  voiceMicUnavailable: '无法在此浏览器中访问麦克风。请检查设备设置后重试。',
  voiceCaptureFailed: '麦克风未能录下你的回答，请再试一次。',
  voiceNoSpeech: '没有听到你的声音，请再试一次。',
  retryVoiceSetup: '重新检查麦克风',
  answerByVoice: '语音回答',
  yourResponseLabel: '你的回答（可修改）',
  responsePlaceholder: '请在这里输入或修改你的回答……',
  submitResponse: '使用这个回答',
  retryVoice: '重新录音',
  speakingStatus: '导师正在朗读……',
  listeningStatus: '正在本地聆听……请开始说话。',
  processingStatus: '正在整理语音……',
  prepEyebrow: '准备阶段',
  prepTitle: '',
  prepPromptLabel: '',
  prepTimerLabel: '',
  prepUntimed: '',
  prepOneMin: '',
  prepTwoMin: '',
  prepTimeLeft: '',
  prepTimeUp: '',
  prepStartBtn: '',
  plannedEyebrow: '',
  interactionEyebrow: '会话 · 跟进问题',
  readingEyebrow: '第一部分 · 朗读短文',
  readingTitle: '请朗读下面的短文',
  readingReadAloudBtn: '语音朗读短文',
  readingSilentDoneBtn: '我已完成默读练习',
  readingTranscriptLabel: '朗读记录（可修改，不作语音或声调评分）',
  readingConfirmBtn: '完成朗读，进入会话',
  conversation1Eyebrow: '第二部分 · 会话',
  conversation2Eyebrow: '第二部分 · 跟进问题',
  feedbackEyebrow: '导师建议',
  feedbackTitle: '具体改进建议',
  feedbackSuggestionLabel: '下一步可以这样练习',
  feedbackExampleLabel: '参考说法',
  feedbackRetryBtn: '再试一次跟进回答',
  feedbackEditFirstBtn: '修改第一个回答',
  feedbackRestartBtn: '重新开始练习',
  emptyInputError: '请先说几句或输入你的回答。',
  installPackBtn: '安装本地语音包',
  installingPackStatus: '正在安装本地语音包……',
  installPackFailed: '未能安装本地语音包，请重试。',
  listenPrompt: '听导师提示',
  replayShort: '重播',
  muteShort: '静音',
  unmuteShort: '取消静音',
  viewPracticeImage: '查看练习图片',
  mathsPracticeLabel: '数学练习',
};

export const EN_MAIN_QUESTION =
  'Should students put their phones away during recess? Why?';
export const EN_MAIN_CAPTION = 'What do you think, and why?';

export const ZH_READING_LINES = [
  '下课铃声一响，食堂里很快热闹起来。',
  '同学们端着餐盘坐在长凳上，一边吃东西，一边聊天。',
  '有人分享课堂上的趣事，也有人约好待会儿一起去操场散步。',
  '如果大家一直低头看手机，就会错过这些面对面交流的时刻。',
  '把手机收起来，课间休息反而更轻松、更有温度。',
];

export const ZH_MAIN_QUESTION =
  '你认为学生在课间休息时应该把手机收起来吗？为什么？';
export const ZH_MAIN_CAPTION = '请说说你的看法和原因。';
