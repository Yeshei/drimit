# DRIMIT

An Indonesian-language editorial studio for 9:16 educational storyboards. Phase 1 runs **simulation only**. Even if a previous workspace saved a Live preference, this version makes no paid AI calls. Outputs are a JSON storyboard and SVG illustrations. The silent preview does not render an MP4, verify facts, or certify platform eligibility.

## Run locally

Use Node 24 and npm. Run `npm ci`, then `npm run dev`. For the static build run `npm run build`, then `npm start` (port 8080 by default). The repository uses Next.js static export and a Node file server. Firebase Auth and Cloud Firestore run through the browser SDK.

The guest workspace is a preview. Sign in **before editing** to save in your own workspace. Drafts stay in memory across tabs within the app, scoped to the current account and project. Save before leaving the page or signing out. Real sign-in targets the Firebase project and named database in `firebase-applet-config.json`. Use an isolated Firebase project with Google sign-in, an authorized development domain and the included Firestore rules for development. Never put vendor secrets in client configuration.

## Editorial workflow

1. Choose a topic and review the template. Unsupported topics have placeholders. Verify claims externally. Selecting another hook replaces the opening text and narration draft after confirmation.
2. Gate 1 produces simulated SVG keyframes. Review every scene individually. Gate 2 requires all approvals. Regenerating a frame reopens review. Script changes return to Gate 1.
3. Review caption, pins, timing and safe zones. Gate 3 marks the storyboard complete. Download JSON and SVG separately. Changes invalidate the current export.

Settings contain illustrative rates only. The simulation counts research on the first Gate 1, images, individual regenerations, five-second I2V units per scene, one-minute narration units and SFX. The newest job stores the accumulated estimate, including repeated steps. Older projects use the previously recorded simulated cost as a baseline since historical Dry-Run estimates cannot be reconstructed. Actual charges remain zero. The cap is a rehearsal in the client workflow, not a billing enforcement service.

## Verification

- `npm run lint`, `npx tsc --noEmit`, `npm run build`
- `npm test` runs offline tests. For integration coverage start a separate local Firestore emulator with project ID `demo-drimit`, port 8888 and `firestore.rules`. Run `FIRESTORE_EMULATOR_HOST=127.0.0.1:8888 npm test`. Tests use mock users and do not import the deployed Firebase configuration.
- In Chromium, check 1440×900, 390×844 and 320×640. Open both dialogs, verify the confirmation button is visible and keyboard focus returns after Escape. Edit a script, switch tabs and return. Seek to the end while paused. Confirm that the final scene is visible and failed saves retain the draft.

No live providers, rendering workers or distribution integrations are included in this phase.
