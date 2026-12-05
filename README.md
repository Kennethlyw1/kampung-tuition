# Kampung Tuition

[Open the school recess demo on Cloud Run](https://kampung-tuition-695576423495.asia-southeast1.run.app/?topic=canteen-recess)

Mobile-first, voice-first bilingual secondary-school **oral practice** (**口试练习**) app for a Singapore community tuition centre.
Choose English or Mandarin at `/`. Sessions rotate between school recess, food waste, and peer support. Use `?topic=canteen-recess`, `?topic=food-waste`, or `?topic=peer-support` to open a specific practice topic. The Secondary 1 maths lesson is at `/math`.

## Try the demo

1. In the school recess demo, choose **English**, play the 15-second scene, then start the planned response to meet the virtual examiner. Enter “We would talk more with friends” to get a follow-up about activities at recess.
2. Edit the first answer to “I sometimes need to contact my parents.” The tutor now asks what rule would allow students to contact home.
3. Choose **华语**, complete the passage step, and enter “我们可以多和同学聊天。” to see a Mandarin follow-up and coaching.

The animated examiner plays bundled English and Mandarin speech. On supported browsers, the learner can use a downloaded on-device recognition pack to respond by voice. Typing and captions cover the complete practice flow. Answers stay in the browser session, and coaching focuses on developing the learner's ideas. The app assigns no exam or pronunciation score.

Gemini 4 Neon in Google Antigravity helped implement, review, and test the practice app. The student session uses topic-specific logic in the browser. The fictional examiner portrait and the stills assembled into the silent scenario clips were generated with OpenAI ImageGen. Bundled prompts were synthesized locally with Piper. [Voice attribution](public/oral-audio/ATTRIBUTION.txt)

## Syllabus Alignment (Practice Adaptations)

The English and Mandarin tracks adapt the Singapore secondary G3 oral formats using original 15-second silent clips.

- **2026 O-Level English Language 1184** (Planned Response & Spoken Interaction): https://isomer-user-content.by.gov.sg/334/c542bbf3-e54f-4d08-aeba-e58380a2808b/1184_y26_sy.pdf#page=6
- **2026 O-Level Chinese Language 1160** (朗读短文 & 会话): https://www.seab.gov.sg/files/O%20Lvl%20Syllabus%20Private%20Cddts/2026/1160_y26_sy_2.pdf#page=5
- **2027 SEC G3 English K300 & Chinese K320**: https://www.seab.gov.sg/secondary-education-certificate-sec/g3-syllabuses-for-school-candidates-2027/

## Architecture

- **Primary Oral Practice (`/`)**:
  - [src/OralPracticeApp.tsx](src/OralPracticeApp.tsx): Explicit language entry gate (`English` / `华语`), English Preparation -> Planned Response -> Spoken Interaction, Mandarin 朗读短文 -> 会话, editable transcripts, first-answer correction, and non-scored coaching suggestions.
  - [src/data/practiceTopics.ts](src/data/practiceTopics.ts) defines the video topics and routes learner answers to deterministic local follow-ups. [src/lib/oralRules.ts](src/lib/oralRules.ts) handles the school recess dialogue and its coaching feedback.
  - [src/lib/oralSpeech.ts](src/lib/oralSpeech.ts) plays bundled prompts, can use a verified installed `speechSynthesis` voice, and requires `SpeechRecognition` with `processLocally: true` for learner audio. It checks `en-SG` and `zh-SG` first.
  - [public/stimuli](public/stimuli) contains the three scenario videos and posters. [public/oral-audio](public/oral-audio) contains bundled examiner prompts.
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

## Final Google API checks

On Node 22.18 or newer, `npm run eval:oral` compares three fictional answers with the app's local routing. It runs locally by default and makes no API calls.

For the final check only, set `KAMPUNG_ORAL_PROVIDER=google`, `GEMINI_API_KEY`, and `GEMINI_MODEL=gemini-4-neon` in the developer shell. A different model ID can be used if available to the key's project. Run `npm run eval:oral -- --fixture canteen-social-en` for one request or pass `--suite` for up to three. The evaluator uses only built-in fictional fixtures and stops on the first unavailable response. Unset the provider when finished. The evaluator and test credentials stay on the developer machine. [Gemini 4 Neon API](https://aistudio.google.com/models/neon)
