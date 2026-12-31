# DRIMIT

DRIMIT is an Indonesian-language editorial studio for 9:16 educational videos. The three storyboard gates use template illustrations and silent previews. After approval, the production panel creates a separate MP4 with real still images, burned-in captions and recorded or generated narration. Gemini is optional.

## Run locally

Use Node 24 and npm. Run `npm ci`, then `npm run dev` on port 3000. For production run `npm run build`, then `npm start` on port 8080. Override either with `PORT`. Both commands use `server.mjs` for same-origin API routes. The server also needs FFmpeg with libx264 and AAC, plus FFprobe, on PATH for MP4 output. Verify with `ffmpeg -version` and `ffprobe -version`. Static-only hosting does not support generation, credential storage or rendering.

For a container with FFmpeg, run `npm run build`, then `docker build -f Dockerfile.render -t drimit .` and `docker run --rm -p 8080:8080 drimit`. The optional image uses the prebuilt static output and Node server. No secrets should be baked into it. Allow 30 MiB request bodies and at least 190 seconds for render requests through proxies.

The guest workspace is a preview. Sign in **before editing** to save in your own workspace. Drafts and pending AI proposals stay in memory across tabs within the app, scoped to the current account and project. Save before leaving the page or signing out. Real sign-in targets the Firebase project and named database in `firebase-applet-config.json`. Use an isolated Firebase project with Google sign-in, an authorized development domain and the included Firestore rules for development.

## Enable Gemini

### Personal key in Settings

Sign in and open **Settings → Gemini API key**. Use a [Google AI Studio key](https://aistudio.google.com/apikey). **Gunakan di sesi ini** holds the key in tab memory until refresh or sign-out. The server receives it only on confirmed AI requests. **Simpan untuk akun ini** persists a key in Secret Manager when the deployment supports it. Subsequent requests send a version number and Firebase token. The backend resolves the key and never returns its value. Use **Ganti key akun** to replace it or **Hapus key akun** to destroy the active stored version. Revoke the original credential separately in Google AI Studio. Key format is checked on entry and provider access is checked on first use.

Personal requests use `gemini-3.1-flash-lite` for research, `gemini-3.1-flash-image` for a 1K illustration and `gemini-3.1-flash-tts-preview` for 24 kHz narration. Model access, quota and [pricing](https://ai.google.dev/gemini-api/docs/pricing) vary. Image generation requires billing. Failed personal requests never retry with the shared key.

### One-time Cloud Run setup for saved keys

1. Enable Secret Manager API in a dedicated Google Cloud project for DRIMIT keys. Use a dedicated Cloud Run service account. Keep unrelated secrets out of the project.
2. Grant that service identity a custom role in the dedicated project with only `secretmanager.secrets.create`, `secretmanager.versions.get`, `secretmanager.versions.add`, `secretmanager.versions.access` and `secretmanager.versions.destroy`. Check [Secret Manager IAM](https://cloud.google.com/secret-manager/docs/access-control). Scope service access to your intended editors. Every authenticated application user can otherwise create a personal secret and request rendering.
3. Set the nonsecret `DRIMIT_SECRET_PROJECT` to that project ID on the Cloud Run revision. Cloud Run supplies `K_SERVICE` and the runtime identity. No per-user environment edits or service account key files are needed. Use HTTPS and exclude request bodies and credential headers from proxy logs and tracing.
4. Verify save → refresh → sign out → sign in → replace → delete with a test account. Check Secret Manager for retired versions if a replacement was interrupted or two instances wrote concurrently. Account status uses version metadata. Secret Manager operations and active versions may incur [charges](https://cloud.google.com/secret-manager/pricing).

Without this setup the UI still offers a session key. Do not paste keys in model names, Firestore settings, screenshots or issues.

### Optional shared research key

For server-funded research only, set all three variables in the server process or in the ignored local `.env.local` file used by the npm scripts. Restart the server after any change. Never put secrets in Firebase client configuration, Firestore, or variables prefixed with `NEXT_PUBLIC_`.

| Variable | Value |
| --- | --- |
| `GEMINI_API_KEY` | Server-side key for the Gemini Developer API |
| `DRIMIT_GEMINI_MODEL` | Model ID starting with `gemini-` that supports `generateContent` with `responseJsonSchema`. Omit the `models/` prefix. |
| `DRIMIT_AI_UIDS` | Comma-separated Firebase Authentication UIDs of editors allowed to use the shared research key |

A GET to `/api/intelligence` reports configuration and model only. It does not check provider connectivity. Each POST validates the Firebase ID token with Google and checks the UID. Use HTTPS in production. The process allows one active job per UID and one render at a time. Hourly limits per UID are 12 publication searches, six research attempts, six renders, six credential changes and 24 media requests. This limit resets on restart and is local to each instance. Each confirmed generation can make **up to two billable Gemini calls**, even when review fails or an editor rejects the proposal. Set provider quotas before enabling access. DRIMIT does not measure or enforce the actual provider bill.

## Editorial workflow

1. Create a topic and open **Studio → Riset** at Gate 1. Choose **Cari sumber & buat naskah** and confirm **Mulai riset**. The browser searches Indonesian and English Wikipedia and uses the English article title when available to search for publications. A signed-in request to `POST /api/sources` sends only the subject to four public search APIs. These calls require no additional provider keys. DRIMIT selects 2–4 references, keeping the main Wikipedia article for context when available and prioritizing the new sources over related Wikipedia pages. If fewer than two sources qualify, the flow stops before calling Gemini. Retry with shorter search terms, including English keywords, without changing the project title.
2. Alternatively, expand **Pilih sumber sendiri (opsional)** and choose 2–4 articles or provide HTTPS links and excerpts of 60–2,000 characters. Manual URLs are never fetched by the server. Confirm **Buat naskah AI**. Both flows send the topic, reference titles and excerpts to Gemini. The writer proposes six scenes with Indonesian screen text, narration, visual prompts and supporting quotes. The server checks each quote against the selected excerpt after normalizing whitespace. A second request to the same model evaluates support. This cannot establish the accuracy of the original source or replace editorial judgment.
3. Compare the proposal with the current script, follow each source link and review all six scenes. Reject the proposal to revise sources. Unsupported scenes block application. Confirming replacement saves the proposal and review in one Firestore transaction and resets visual approvals. A conflicting revision requires a fresh review. Later screen text or narration edits require manual reapproval in Riset without another AI call.
4. Gate 1 generates simulated SVG keyframes. Review each scene individually. Gate 2 requires all approvals. Regenerating a frame reopens review. Script changes return to Gate 1.
5. Review caption, pins, timing and safe zones. Gate 3 marks the storyboard complete. Download JSON and SVG separately. JSON includes source links, claims, evidence and review time for applied proposals. Changes invalidate the current export.

The optional template path remains available without Gemini. Treat placeholders and sample claims as unverified. Settings and gate estimates simulate research, assets, regeneration, video units, narration and SFX. The simulated project cap excludes real Gemini usage.

### Automatic reference coverage

| Search index | Material supplied to the writer |
| --- | --- |
| [Crossref](https://api.crossref.org/works) | Abstracts of records classified as journal articles, linked by DOI |
| [MIT DSpace](https://dspace.mit.edu/) | Abstracts of university repository items, including theses |
| [Berkeley News](https://news.berkeley.edu/) | Public article excerpts from UC Berkeley |
| [NASA Science](https://science.nasa.gov/) | Public science article excerpts |

Each search has a timeout and limits the size of the response. The server queries fixed endpoints without forwarding Firebase credentials or Gemini keys. It never follows links found in search results. The server filters short or unrelated excerpts, normalizes markup and removes duplicates by DOI, URL, title or matching opening text. Discovery can continue with the remaining sources during an outage, including Wikipedia alone.

Open **Sumber riset** to compare excerpts with the linked originals. **Dikutip** identifies sources actually used by a scene. **Bahan bacaan** marks additional context. Matching is heuristic. A repository entry, news item or DOI alone does not establish peer review or independence. Gemini sees excerpts only, which may be truncated. Check the original before publishing.

## Produce the MP4

1. Finish Gate 3, then open **Buka produksi MP4**. For each scene upload a JPEG, PNG or WebP and a browser-decodable recording (up to 12 MB each, 0.25–30 seconds of audio). Alternatively confirm one Gemini request per image or narration with a personal key. Making both for six scenes can incur 12 separate media calls. The server never sends uploaded media to Gemini.
2. Review each image, text, first callout and voice recording. Images are center-cropped. The scene lasts at least its target duration, extended to fit audio at 30 fps. A short voice track is padded with silence. This version uses static frames with scene-level captions, without motion synthesis or word-level highlighting. Maximum duration is 120 seconds.
3. Approve all scenes and click **Render MP4**. The server processes the flattened frames and mono audio in a private temporary folder, checks the H.264/AAC streams, duration and frame count, decodes the result and cleans up the folder. Retry a failed render without generating new media.
4. Review the rendered video and confirm before downloading. The storyboard JSON is separate. Changing production media clears approval and the current video. A new storyboard revision starts a separate cut.

Media and MP4s are stored in IndexedDB on the current browser, scoped by account, project and revision. They can survive logout on the same device and are not synced to Firestore. Use a private browser profile and download before clearing site data. **Hapus media lokal** clears the active cut. Clearing site data removes old revisions as well.

## Verification

- Run `npm run lint -- --max-warnings=0`, `npx tsc --noEmit` and `npm run build`.
- `npm test` runs local HTTP tests with simulated Firebase Auth, Secret Manager and Gemini responses and offline workflow tests. The real render test runs when FFmpeg and FFprobe are installed. For integration coverage start a Firestore emulator with project ID `demo-drimit`, port 8888 and `firestore.rules`. Run `FIRESTORE_EMULATOR_HOST=127.0.0.1:8888 npm test`. No provider key is needed.
- In Chromium at 1440×900, 390×844 and 320×640, check manual source entry, guest restrictions, keyboard focus in dialogs, draft retention across tabs and paused seeking. With an authorized test account and configured quota, check a real proposal, reject or apply it, edit narration and confirm Gate 1 requires fresh review.
