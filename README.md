# DRIMIT

DRIMIT is an Indonesian-language editorial studio for 9:16 educational videos. The three storyboard gates use template illustrations and silent previews. After approval, the production panel creates a separate MP4 with real still images, burned-in captions and recorded or generated narration. Gemini is optional.

## Run locally

Use Node 24 and npm. Run `npm ci`, then `npm run dev` on port 3000. For production run `npm run build`, then `npm start` on port 8080. Override either with `PORT`. Both commands use `server.mjs` for same-origin API routes. MP4 output requires FFmpeg with libx264 and AAC, plus FFprobe, either bundled as below or on PATH. Verify with `ffmpeg -version` and `ffprobe -version`. Static-only hosting does not support generation, credential storage or rendering.

For a container with FFmpeg, run `npm run build`, then `docker build -f Dockerfile.render -t drimit .` and `docker run --rm -p 8080:8080 drimit`. The optional image uses the prebuilt static output and Node server. No secrets should be baked into it. Allow 30 MiB request bodies and at least 190 seconds for render requests through proxies.

The guest workspace is a preview. Sign in **before editing** to save in your own workspace. Drafts and pending AI proposals stay in memory across tabs within the app, scoped to the current account and project. Save before leaving the page or signing out. Real sign-in targets the Firebase project and named database in `firebase-applet-config.json`. Use an isolated Firebase project with Google sign-in, an authorized development domain and the included Firestore rules for development.

### Cloud Run Starter with bundled FFmpeg

Use the [prebuilt source deployment](https://docs.cloud.google.com/run/docs/deploying-source-code#deploy_without_build) for a Node 24 service without a Docker build. Prepare the bundle on Linux x86-64, including WSL2 on a Linux filesystem, with Node 24, Bash, curl, GNU tar, xz, gzip and coreutils.

```bash
npm ci
npm run build:starter
```

The script builds the frontend and prints a fresh directory under `build/starter-*/app`. Use that exact directory as the deployment source. The repository root may contain local credentials and previous builds. The generated app contains the static site, server modules, public Firebase client configuration, startup files, and two Linux executables with their license and origin. The sibling `starter.tar.gz` is a size check. The script fails above the 250 MiB compressed source limit.

The build downloads the pinned [FFmpeg-Builds Linux x86-64 GPL release](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-12-31-12-43), checks SHA-256 before extracting and runs a two-scene render with system tools excluded from PATH. For a cached download, set `DRIMIT_FFMPEG_ARCHIVE` to the same .tar.xz file during packaging. The checksum is mandatory. When updating the release, review the upstream digest and change the release, filename and hash together in `scripts/bundle-starter.sh`. No runtime download or new cloud API is required.

For an authorized deployment, use the existing service, project and region. Replace the source path with the one printed by the build. Retain the current service identity, secrets, environment and access policy.

```bash
gcloud beta run deploy "$SERVICE" --project="$PROJECT" --region="$REGION" \
  --source="$APP_DIR" --no-build --base-image=nodejs24 --command=node --args=server.mjs
curl -fsS "$SERVICE_URL/api/render"
```

Expect `{"ready":true,"source":"bundled"}` from the new revision. The public GET creates a short test clip and verifies H.264 and AAC with FFprobe. The check is shared within the instance and retries failed probes after 30 seconds. POST still requires Firebase authentication. Check a real render with uploaded media before declaring production ready. A successful probe cannot guarantee memory or time limits for a longer job. If the probe fails, verify the deployed directory, Linux executable permissions and revision logs. Preserve or restore the previous working revision if the deployment regresses.

Without a `server/bin` directory, local and Docker deployments use FFmpeg and FFprobe from PATH. An incomplete bundle disables rendering. The editor can still prepare media and download a previously saved video.

## Enable Gemini

### Personal key in Settings

Sign in and open **Settings → Gemini API key**. Paste a [Google AI Studio key](https://aistudio.google.com/apikey) and choose where to keep it.

- **Simpan di perangkat ini** works on Starter without Secret Manager or a deployment change beyond publishing this version. Use HTTPS and a private browser profile. DRIMIT encrypts the key with AES-256-GCM using the verified passkey’s WebAuthn PRF output and binds it to the site and Firebase UID. IndexedDB holds the ciphertext and unlock metadata. After a refresh or sign-out, sign back into the same account and choose **Buka dengan passkey**. You can lock the tab, replace the key or delete the local copy. Clearing site data removes the copy. Even a synced passkey cannot restore the encrypted record in a different browser. Deleting the copy leaves the passkey in your passkey manager.
- **Gunakan di sesi ini** holds the key in tab memory until refresh or sign-out. Use this if the browser or authenticator lacks PRF support. A failed save never falls back to plaintext storage.
- **Simpan untuk akun ini** uses Secret Manager on supported deployments. Subsequent requests send a version number and Firebase token. The backend resolves the key and never returns its value. Use **Ganti key akun** to replace it or **Hapus key akun** to destroy the active stored version.

**Tes koneksi** reads research model metadata through authenticated `POST /api/gemini-test`. It sends no generation prompt and does not verify billing, generation quota or access to other models. Unlocked device and session keys travel to the DRIMIT backend over HTTPS for this test and confirmed AI requests. Source discovery and video rendering receive no Gemini key. Local encryption protects data at rest. A compromised page or extension could still access an unlocked key. Revoke the original credential separately in Google AI Studio.

Personal requests use `gemini-3.1-flash-lite` for research, `gemini-3.1-flash-image` for a 1K illustration and `gemini-3.1-flash-tts-preview` for 24 kHz narration. Model access, quota and [pricing](https://ai.google.dev/gemini-api/docs/pricing) vary. Image generation requires billing. Failed personal requests never retry with the shared key.

### One-time Cloud Run setup for saved keys

1. Enable Secret Manager API in a dedicated Google Cloud project for DRIMIT keys. Use a dedicated Cloud Run service account. Keep unrelated secrets out of the project.
2. Grant that service identity a custom role in the dedicated project with only `secretmanager.secrets.create`, `secretmanager.versions.get`, `secretmanager.versions.add`, `secretmanager.versions.access` and `secretmanager.versions.destroy`. Check [Secret Manager IAM](https://cloud.google.com/secret-manager/docs/access-control). Scope service access to your intended editors. Every authenticated application user can otherwise create a personal secret and request rendering.
3. Set the nonsecret `DRIMIT_SECRET_PROJECT` to that project ID on the Cloud Run revision. Cloud Run supplies `K_SERVICE` and the runtime identity. No per-user environment edits or service account key files are needed. Use HTTPS and exclude request bodies and credential headers from proxy logs and tracing.
4. Verify save → refresh → sign out → sign in → replace → delete with a test account. Check Secret Manager for retired versions if a replacement was interrupted or two instances wrote concurrently. Account status uses version metadata. Secret Manager operations and active versions may incur [charges](https://cloud.google.com/secret-manager/pricing).

Without this setup the UI still offers device and session keys. Do not paste keys in model names, Firestore settings, screenshots or issues.

### Optional shared research key

For server-funded research only, set all three variables in the server process or in the ignored local `.env.local` file used by the npm scripts. Restart the server after any change. Never put secrets in Firebase client configuration, Firestore, or variables prefixed with `NEXT_PUBLIC_`.

| Variable | Value |
| --- | --- |
| `GEMINI_API_KEY` | Server-side key for the Gemini Developer API |
| `DRIMIT_GEMINI_MODEL` | Model ID starting with `gemini-` that supports `generateContent` with `responseJsonSchema`. Omit the `models/` prefix. |
| `DRIMIT_AI_UIDS` | Comma-separated Firebase Authentication UIDs of editors allowed to use the shared research key |

A GET to `/api/intelligence` reports configuration and model only. It does not check provider connectivity. Each POST validates the Firebase ID token with Google and checks the UID. Use HTTPS in production. The process allows one active job per UID and one render at a time. Hourly limits per UID are 12 publication searches, 12 connection tests, six research attempts, six renders, six credential changes and 24 media requests. This limit resets on restart and is local to each instance. Each confirmed generation can make **up to two billable Gemini calls**, even when review fails or an editor rejects the proposal. Set provider quotas before enabling access. DRIMIT does not measure or enforce the actual provider bill.

## Editorial workflow

Sign in and open **Studio → Riset** on your own project. At any gate, **Cari sumber saja** previews links and excerpts without Gemini or changes to the project. If needed, follow **Hubungkan Gemini** to Settings. The results remain in the current tab when you return to Riset. At Gate 1, choose **Buat naskah dari hasil ini** to reuse them and confirm generation.

For a project past Gate 1, finish or discard open editor changes and download the old MP4 before choosing **Kembali ke Gate 1**. Confirmation resets visual approvals and invalidates downstream output. Local media stays with the previous revision. Existing text, sources, image history and recorded costs are retained. No generation runs on reopening.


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
- With a PRF-capable authenticator and a dummy key, save, reload, unlock, replace, lock, then delete. Verify another UID cannot see that record. Check an unsupported authenticator leaves only the explicit session option usable on Starter. With no key active, preview sources, cancel reopening once, reopen and visit Settings. Returning to Riset should keep the preview and make no generation request until confirmation.
- In Chromium at 1440×900, 390×844 and 320×640, check manual source entry, guest restrictions, keyboard focus in dialogs, draft retention across tabs and paused seeking. With an authorized test account and configured quota, check a real proposal, reject or apply it, edit narration and confirm Gate 1 requires fresh review.
