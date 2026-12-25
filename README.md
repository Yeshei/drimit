# DRIMIT

Multi-agent 3D cutaway content automation studio for Indonesian **"How the World Works"** videos (Phase 1: TikTok, Instagram Reels, and YouTube Shorts `9:16`, semi-auto with 3 Approval Gates; architecture ready for YouTube Long-Form `16:9` and Carousel `4:5`).

## Key Capabilities (Milestone 1)

- **2-Layer Multi-Format Architecture:** Separates format-agnostic **Canonical Knowledge Packs** from per-format production projects (`short_9_16`, future `long_16_9` & `carousel_4_5`).
- **6-Agent Semi-Auto Pipeline + 3 Approval Gates:**
  1. **Topic Scout** (`#4da2ff`)
  2. **Tech Researcher** (`#e9ccff`)
  3. **Script & Storyboard (Dual-Script Indonesian)** (`#ffd731`) -> **Gate 1**
  4. **3D Cutaway Director (Master Anchor + Hybrid I2V / 2.5D Still)** (`#fb4903`) -> **Gate 2**
  5. **Audio & Voiceover Engineer (Indonesian VO + Word Sync + SFX)** (`#5c4ade`)
  6. **Assembler & Compliance QA (TikTok / Reels / Shorts Policy Guard)** (`#55db9c`) -> **Gate 3 & Export Pack**
- **Interactive 9:16 Preview Player:** Universal / TikTok / Reels / Shorts Safe Zone overlay toggles, kinetic Indonesian subtitles, educational disclaimer badge, and click/keyboard-adjustable 3D callout pins.
- **SQLite + Drizzle ORM + Local Storage Adapter + SSE Live Feed:** Persistent job tracking, versioned asset history, partial single-scene regeneration, and live Marquee status streaming.
- **BYOK Provider Settings & Dry-Run Mode (\$0):** Test the full pipeline end-to-end with \$0 spend before switching to live API keys (Gemini/Claude, Flux Kontext, Kling, ElevenLabs).

## Getting Started

```bash
npm install
npm run dev
```

For production build:

```bash
npm run build
npm run start
```
