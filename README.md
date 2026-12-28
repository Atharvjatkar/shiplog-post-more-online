# ShipLog Studio — Track 07: Post More Online

> **Resolution 07:** *"Share your hackathon build journey in the most engaging social post."*

**ShipLog Studio** is a zero-dependency creator studio built with Node.js v22 that turns raw hackathon build milestones into high-converting social content, scored hooks, downloadable 1200×630 SVG share cards, and a build-in-public posting streak board.

---

## Features

- **Build-Milestone Composer**: Log what you shipped, what broke, your breakthrough, concrete metrics, tags, and tone (`Builder`, `Storyteller`, `Technical`, `Punchy`).
- **Multi-Platform Post Generator**:
  - **X / Twitter Thread**: Auto-chunked, numbered (`1/5`–`5/5`) tweets enforced within the 280-character limit with live per-tweet character badges.
  - **LinkedIn Build-in-Public Post**: Scannable narrative formatted with hook, tension, proof points, and discussion CTA.
  - **45-Second Demo Script**: Timed Loom/Reels/Shorts voiceover script (`[0:00-0:07]` Hook → `[0:07-0:20]` Problem → `[0:20-0:42]` Breakthrough → `[0:42-0:55]` Proof & CTA).
- **Engagement & Hook Scorer (0–100)**: Real-time 5-dimension evaluation (`Curiosity & Hook`, `Specificity & Proof`, `Story Arc`, `Readability`, `Call to Action`) with grades (`S` / `A` / `B` / `C`) and coaching suggestions.
- **SVG Share-Card Visual Previewer**: Live 1200×630 SVG card renderer with 3 visual themes (`Obsidian Amber`, `Midnight Mint`, `Editorial Paper`), one-click SVG copy, and `.svg` download.
- **Posting Streak Board**: Tracks consecutive shipping days, longest streak, published platforms, 14-day activity heatmap, and milestone badges.
- **Optional Sarvam AI Viral Polish**: Set `SARVAM_API_KEY` to polish drafts via Sarvam AI (`sarvam-m`), with automatic fallback to the built-in deterministic viral-polish template engine when no key is configured.
- **Zero External Dependencies**: Uses only Node.js v22 built-ins (`http`, `fs`, `path`, `crypto`, `node:test`, `node:assert`) and persists data locally to `data/store.json`.

---

## Quick Start

```bash
cd C:\Users\Atharva\.gemini\antigravity\scratch\sarvam-hackathon-9-tracks\07-post-more-online
npm start
```

Open **http://localhost:3007** in your browser.

### Optional Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3007` | HTTP server port |
| `SARVAM_API_KEY` | *(unset)* | Enables Sarvam AI viral-polish (`POST /api/polish`); falls back to built-in template engine if unset |

Example with Sarvam AI enabled (PowerShell):

```powershell
$env:SARVAM_API_KEY="your-api-key"
npm start
```

---

## Running Tests

```bash
npm test
```

Runs `node --test` (`tests/app.test.js`) against an ephemeral port `0` with an isolated test data file.

---

## REST API Overview

| Method & Endpoint | Description |
| --- | --- |
| `GET /api/health` | Service status & Sarvam AI key configuration flag |
| `GET /api/logs` | List saved build logs, streak metrics, and summary stats |
| `POST /api/logs` | Create a build log, generate posts + SVG card + hook score |
| `PATCH /api/logs/:id` | Update a build log or mark platforms as published |
| `DELETE /api/logs/:id` | Delete a build log entry |
| `GET /api/logs/:id/card.svg` | Render raw `image/svg+xml` share card (`?theme=amber\|mint\|paper`) |
| `POST /api/generate` | Stateless preview of multi-platform posts, hook score, and SVG card |
| `POST /api/score` | Score any custom hook/post text with coaching tips |
| `POST /api/polish` | Viral-polish a draft via `SARVAM_API_KEY` or built-in template fallback |
