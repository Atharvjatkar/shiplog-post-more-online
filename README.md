# ShipLog Studio — Track 07: Post More Online

> **Resolution 07:** *"Share your hackathon build journey in the most engaging social post."*

**ShipLog Studio** is a zero-dependency creator studio built with Node.js v22 and **Sarvam AI** that turns raw hackathon build milestones into high-converting X threads, LinkedIn posts, timed 45s demo scripts with voiceover audio, scored hooks, and downloadable 1200×630 SVG share cards.

---

## Sarvam AI Deep Integration

| Sarvam Capability | Model / Endpoint | Role in ShipLog Studio |
| --- | --- | --- |
| **Viral Post Polisher** | `sarvam-105b-conversations` (`/v1/chat/completions`) | Rewrites raw build milestones into authentic X threads, LinkedIn breakdowns, or 45s demo scripts without buzzword fluff (`POST /api/polish`). |
| **Calibrated Virality Scorer** | `sarvam-prism` (`/v2/systemone`) | Evaluates polished hooks for scroll-stopping proof (`scroll_stopper`), `best_platform`, and `virality_score` (`1–5`). |
| **45s Demo Voiceover Preview** | `bulbul:v4-flash` (`/text-to-speech`) | Synthesizes spoken audio for your demo script or post directly from **Voiceover (Bulbul v4)**. |
| **Regional Build-in-Public Reach** | `sarvam-translate:v1` (`/translate`) | Translates polished posts into Hindi, Tamil, Marathi, or Bengali right inside the polish drawer. |
| **Voice & Copilot Drawer** | `saaras:v4`, `sarvam-105b-conversations` | Embedded **Sarvam AI Studio** drawer (`public/sarvam-widget.js`) for voice idea dumps (`/api/sarvam/*`). |

When `SARVAM_API_KEY` is unset or offline, ShipLog Studio falls back cleanly to its deterministic viral-polish template engine and 5-dimension hook scorer.

---

## Features

- **Build-Milestone Composer**: Capture what shipped, what broke, your breakthrough, concrete metrics, tags, and tone.
- **Multi-Platform Output Studio**: X/Twitter threads (`<=280` chars/tweet), LinkedIn posts, 45s timed demo scripts, and 3-theme 1200×630 SVG share cards.
- **Engagement & Hook Scorer (`0–100`)**: Real-time 5-dimension score (`S/A/B/C`) plus Sarvam Prism virality evaluation.
- **Build-in-Public Streak Board**: 14-day activity heatmap, badges, and published platform tracking persisted in `data/store.json`.
- **Zero External Dependencies**: Pure Node.js v22 built-ins.

---

## Quick Start

```bash
npm start
```

Open **http://localhost:3007** in your browser.

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3007` | HTTP server port |
| `SARVAM_API_KEY` | *(unset)* | Enables Sarvam 105B, Prism, Bulbul v4 & Translate (also auto-loaded from `.env`). |

---

## 2-Minute Demo Walkthrough

1. **Load a Milestone**: Click **Load Sample** (or type what you built) and watch the **Hook Strength Meter**, **X Thread**, **LinkedIn Post**, **45s Demo Script**, and **SVG Share Card** update live.
2. **Polish & Score with Sarvam AI**: Click **Viral Polish ✨** to rewrite the active format via `sarvam-105b-conversations` and view the **Sarvam Prism** virality score (`1–5`) + best platform recommendation.
3. **Translate & Voiceover**: Inside the polish drawer, select `Hindi` and click **Translate**, or click **Voiceover (Bulbul v4)** in the toolbar to hear the script spoken aloud.
4. **Ship & Grow Streak**: Click **Mark as Posted 🚀** to log the milestone on the 14-day streak board.

---

## Running Tests

```bash
npm test
# Optional live Sarvam SDK check:
python sarvam_test.py
```

---

## Project Structure

```text
07-post-more-online/
├── package.json
├── README.md
├── server.js                 # HTTP server, post generator, hook scorer, SVG renderer, Sarvam AI
├── sarvam-suite.js           # Unified Sarvam AI client
├── sarvam_test.py            # Python SDK live sanity check
├── .env.example
├── data/store.json
├── public/
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── sarvam-widget.js
└── tests/app.test.js
```
