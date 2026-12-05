# Kampung Tuition

Mobile-first, voice-first bilingual secondary-school **oral practice** (**口试练习**) app for a Singapore community tuition centre.
The primary route (`/`) opens the English & Mandarin oral practice on phone use during school recess, while the existing Secondary 1 maths lesson remains intact at `/math`.

## Try the demo

1. Choose **English** and start the planned response. Enter “We would talk more with friends” to get a follow-up about activities at recess.
2. Edit the first answer to “I sometimes need to contact my parents.” The tutor now asks what rule would allow students to contact home.
3. Choose **华语**, complete the passage step, and enter “我们可以多和同学聊天。” to see a Mandarin follow-up and coaching.

On supported browsers the app can use a downloaded on-device speech pack and an installed local playback voice. Typing and captions cover the complete practice flow. Oral answers stay in the browser session, and coaching focuses on developing the learner's ideas. The app assigns no exam or pronunciation score.

Gemini 4 in Google Antigravity helped implement, review and test the practice app. The student session uses topic-specific browser logic and local browser speech. The practice photo was generated with OpenAI ImageGen for this demo.

## Syllabus Alignment (Practice Adaptations)

This build adapts the two Singapore secondary G3 oral formats into short, patient practice turns using an original still **practice image** ([public/images/canteen-recess.jpg](public/images/canteen-recess.jpg)) in place of the official exam's short video:

- **2026 O-Level English Language 1184** (Planned Response & Spoken Interaction): https://isomer-user-content.by.gov.sg/334/c542bbf3-e54f-4d08-aeba-e58380a2808b/1184_y26_sy.pdf#page=6
- **2026 O-Level Chinese Language 1160** (朗读短文 & 会话): https://www.seab.gov.sg/files/O%20Lvl%20Syllabus%20Private%20Cddts/2026/1160_y26_sy_2.pdf#page=5
- **2027 SEC G3 English K300 & Chinese K320**: https://www.seab.gov.sg/secondary-education-certificate-sec/g3-syllabuses-for-school-candidates-2027/

## Architecture

- **Primary Oral Practice (`/`)**:
  - [src/OralPracticeApp.tsx](src/OralPracticeApp.tsx): Explicit language entry gate (`English` / `华语`), English Preparation -> Planned Response -> Spoken Interaction, Mandarin 朗读短文 -> 会话, editable transcripts, first-answer correction, and non-scored coaching suggestions.
  - [src/lib/oralRules.ts](src/lib/oralRules.ts): Auditable, deterministic topic-specific local rules with representative paraphrases, negation handling, mixed/unclear clarification, and coaching feedback.
  - [src/lib/oralSpeech.ts](src/lib/oralSpeech.ts): Local-only `speechSynthesis` (`localService: true`) and `SpeechRecognition` (`processLocally: true`) probing `en-SG`/`zh-SG` first with confirmed local fallbacks, plus Stop vs Cancel token guards.
  - [public/images/canteen-recess.jpg](public/images/canteen-recess.jpg): Optimized 1200×675 practice image of a Singapore school canteen at recess.
- **Preserved Maths Lesson (`/math`)**:
  - [src/RootRouter.tsx](src/RootRouter.tsx) routes `/math` to the original [src/App.tsx](src/App.tsx) maths lesson, keeping its logic and assets intact.

## Verified Commands

```bash
# Install from the lockfile
npm ci

# Run unit tests (oral rules, speech controller, and maths lesson tests)
npm test

# Lint TypeScript/React sources
npm run lint

# Build production static bundle
npm run build

# Serve production bundle on 0.0.0.0:8080
node server.mjs
```

The [Dockerfile](Dockerfile) builds the static client and serves it with the Node HTTP server on the Cloud Run port. The student build needs no secret or Gemini key. Source is provided under the [MIT licence](LICENSE).
