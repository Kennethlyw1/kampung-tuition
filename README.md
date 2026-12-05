# Kampung Tuition

**Free AI Tutor for Lower Income Students with Limited Access to Tuition**

[Public school recess practice on Cloud Run](https://kampung-tuition-695576423495.asia-southeast1.run.app/practice/?topic=canteen-recess) · [Cloud Run landing page](https://kampung-tuition-695576423495.asia-southeast1.run.app/) · [Demo video (2:58)](https://kampung-tuition-695576423495.asia-southeast1.run.app/demo/)

Mobile-first, voice-only bilingual secondary-school **oral practice** (**口试练习**) app for a Singapore community tuition centre.
Choose English or Mandarin at `/practice/`. Sessions rotate between school recess, food waste, and peer support. Use `?topic=canteen-recess`, `?topic=food-waste`, or `?topic=peer-support` to open a specific practice topic. The Secondary 1 maths lesson is at `/math`.

The training planner at `/plan/` recommends weekly sessions after the learner chooses a language and optionally enters their school-issued oral exam date. It saves planning preferences and checkmarks on the device. Spoken responses last for the current session. Optional demo profiles at `/history/` keep their own practice topics, dates, and recommended coaching focus on the current browser. Guest practice stays available, and the training plan is shared across demo profiles. [SEAB exam overview](https://www.seab.gov.sg/secondary-education-certificate-sec/)

## Try the demo

1. Open the school recess demo in a browser that supports on-device speech recognition. Choose **English** and select **Start practice**. Play the 15-second scene and install the local speech pack if prompted.
2. Use **Test speaker** to hear a short sample. Then select **Start spoken exam** and allow the microphone. When the examiner finishes, say “We would talk more with friends.” At the follow-up, say “Could you repeat the first question?” The examiner repeats the opening question and still waits for your follow-up answer.
3. Choose **华语**, review the scene and passage, then select **开始口试**. Read the passage aloud when prompted. The examiner continues to the conversation after hearing the reading.

The animated examiner plays bundled English and Mandarin speech. An on-device language pack and microphone permission are required for the spoken exam. The examiner closes the microphone while speaking and listens when it is the learner’s turn. Answers stay in the browser session, and coaching focuses on developing the learner's ideas. The app assigns no exam or pronunciation score. [On-device speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API#on-device_speech_recognition)

Gemini 4 Neon in Google Antigravity helped implement, review, and test the practice app. The student session uses topic-specific logic in the browser. The fictional examiner portrait and the stills assembled into the silent scenario clips were generated with OpenAI ImageGen. Bundled prompts were synthesized locally with Piper. [Voice attribution](public/oral-audio/ATTRIBUTION.txt)

## Syllabus Alignment (Practice Adaptations)

The English and Mandarin tracks adapt the Singapore secondary G3 oral formats using original 15-second silent clips.

- **2026 O-Level English Language 1184** (Planned Response & Spoken Interaction): https://isomer-user-content.by.gov.sg/334/c542bbf3-e54f-4d08-aeba-e58380a2808b/1184_y26_sy.pdf#page=6
- **2026 O-Level Chinese Language 1160** (朗读短文 & 会话): https://isomer-user-content.by.gov.sg/334/b70bbbce-765d-4173-87bf-d300591052f5/1160_y26_sy_2.pdf#page=5
- **2027 SEC G3**: [English Language K300](https://isomer-user-content.by.gov.sg/334/a01b15d0-a7cf-4d8d-9283-ea0de084fa65/K300_y27_sy.pdf#page=6), [Chinese Language K320](https://isomer-user-content.by.gov.sg/334/5ef8f46f-c9a2-4957-bb9d-14b534f2043b/K320_y27_sy.pdf#page=5)

## Architecture

- **Primary Oral Practice (`/`)**:
  - [src/OralPracticeApp.tsx](src/OralPracticeApp.tsx) manages language selection, the English planned response and spoken interaction, Mandarin 朗读短文 and 会话, automatic turn-taking, and post-exam coaching.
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

## Gemini 4 Live judge demo

The invited adult judging experience at `/judges/` streams microphone audio to `gemini-4-live` for spoken English or Mandarin dialogue. The main Cloud Run URL redirects there when hosted Live is configured. The browser receives only a short-lived single-use token, scoped to the model and oral-exam instructions. Share the invitation through the judges' submission channel. [Gemini 4 Live](https://aistudio.google.com/docs/models/gemini-4-live) · [Ephemeral tokens](https://aistudio.google.com/docs/live-api/ephemeral-tokens)

Hosted English verification passed in one session on Cloud Run revision `00010-j9f`. The tutor played a prompt, accepted a synthetic adult spoken answer, returned a live follow-up, and repeated that follow-up with similar wording when asked aloud. Desktop Chrome reached on-device microphone listening. In a separate hosted Mandarin check, the tutor spoke after a synthetic reading. The automated test could not confirm the expected conversation question.

Run `npm run demo:live` on Node 22.18+ to open the localhost simulation without credentials or API calls. `npm run demo:live -- --live` starts the localhost developer test with a Google project key set in `GEMINI_API_KEY`.

For a hosted demo, set `KAMPUNG_LIVE_HOSTED=1` and `KAMPUNG_LIVE_PUBLIC_ORIGIN` to the exact HTTPS Cloud Run origin. Supply `GEMINI_API_KEY` and a random `KAMPUNG_JUDGE_INVITE` through Secret Manager. `KAMPUNG_LIVE_MAX_SESSIONS` defaults to three short sessions per server process. The student route at `/practice/` uses on-device speech.
