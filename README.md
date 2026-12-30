# DRIMIT

DRIMIT is an Indonesian-language editorial studio for 9:16 educational storyboards. Phase 2 adds optional Gemini-assisted writing and evidence review to Gate 1. Each project starts with a free template. Visuals, narration playback and rendering remain simulations. Outputs are a JSON storyboard and SVG illustrations.

## Run locally

Use Node 24 and npm. Run `npm ci`, then `npm run dev` on port 3000. For production run `npm run build`, then `npm start` on port 8080. Override either with `PORT`. Both commands use `server.mjs` for the same-origin `/api/intelligence` endpoint. Serving only the static `out/` directory leaves AI unavailable.

The guest workspace is a preview. Sign in **before editing** to save in your own workspace. Drafts and pending AI proposals stay in memory across tabs within the app, scoped to the current account and project. Save before leaving the page or signing out. Real sign-in targets the Firebase project and named database in `firebase-applet-config.json`. Use an isolated Firebase project with Google sign-in, an authorized development domain and the included Firestore rules for development.

## Enable Gemini

Generation is off by default. Set all three variables in the server process or in the ignored local `.env.local` file used by the npm scripts. Restart the server after any change. Never put secrets in Firebase client configuration, Firestore, or variables prefixed with `NEXT_PUBLIC_`.

| Variable | Value |
| --- | --- |
| `GEMINI_API_KEY` | Server-side key for the Gemini Developer API |
| `DRIMIT_GEMINI_MODEL` | Model ID starting with `gemini-` that supports `generateContent` with `responseJsonSchema`. Omit the `models/` prefix. |
| `DRIMIT_AI_UIDS` | Comma-separated Firebase Authentication UIDs of editors allowed to generate scripts |

A GET to `/api/intelligence` reports configuration and model only. It does not check provider connectivity. Each POST validates the Firebase ID token with Google and checks the UID. Use HTTPS in production. The process allows one in-flight generation and six attempts per UID per hour. This limit resets on restart and is local to each instance. Each confirmed generation can make **up to two billable Gemini calls**, even when review fails or an editor rejects the proposal. Set provider quotas before enabling access. DRIMIT does not measure or enforce the actual provider bill.

## Editorial workflow

1. Create a topic and open **Studio → Riset** at Gate 1. Search Indonesian or English Wikipedia, or supply a title, HTTPS link and excerpt of 60–2,000 characters. Search sends the query to Wikipedia. Manual URLs are never fetched by the server. Check excerpts against the original pages and use material you can share.
2. Select 2–4 distinct sources. Confirm **Buat naskah AI** to send the topic, reference titles and excerpts to Gemini. The writer proposes six scenes with Indonesian screen text, narration, visual prompts and supporting quotes. The server checks each quote against the selected excerpt after normalizing whitespace. A second request to the same model evaluates support. This cannot establish the accuracy of the original source or replace editorial judgment.
3. Compare the proposal with the current script, follow each source link and review all six scenes. Reject the proposal to revise sources. Unsupported scenes block application. Confirming replacement saves the proposal and review in one Firestore transaction and resets visual approvals. A conflicting revision requires a fresh review. Later screen text or narration edits require manual reapproval in Riset without another AI call.
4. Gate 1 generates simulated SVG keyframes. Review each scene individually. Gate 2 requires all approvals. Regenerating a frame reopens review. Script changes return to Gate 1.
5. Review caption, pins, timing and safe zones. Gate 3 marks the storyboard complete. Download JSON and SVG separately. JSON includes source links, claims, evidence and review time for applied proposals. Changes invalidate the current export.

The optional template path remains available without Gemini. Treat placeholders and sample claims as unverified. Settings and gate estimates simulate research, assets, regeneration, video units, narration and SFX. The simulated project cap excludes real Gemini usage.

## Verification

- Run `npm run lint -- --max-warnings=0`, `npx tsc --noEmit` and `npm run build`.
- `npm test` runs local HTTP tests with simulated Firebase Auth and Gemini responses and offline workflow tests. For integration coverage start a Firestore emulator with project ID `demo-drimit`, port 8888 and `firestore.rules`. Run `FIRESTORE_EMULATOR_HOST=127.0.0.1:8888 npm test`. No provider key is needed.
- In Chromium at 1440×900, 390×844 and 320×640, check manual source entry, guest restrictions, keyboard focus in dialogs, draft retention across tabs and paused seeking. With an authorized test account and configured quota, check a real proposal, reject or apply it, edit narration and confirm Gate 1 requires fresh review.
