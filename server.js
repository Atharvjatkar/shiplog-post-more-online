'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sarvamSuite = require('./sarvam-suite');

const DEFAULT_PORT = Number(process.env.PORT) || 3007;
const DEFAULT_DATA_FILE = path.join(__dirname, 'data', 'store.json');
const DEFAULT_PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const TONE_OPENERS = {
  builder: [
    'Just shipped a real milestone on',
    'Hour-by-hour progress on',
    'What a build sprint on'
  ],
  storyteller: [
    '2 hours ago I almost scrapped',
    'Nobody talks about the messy middle of building',
    'The turning point while building'
  ],
  technical: [
    'Architecture note from building',
    'How we solved a gnarly bottleneck in',
    'Under the hood of'
  ],
  punchy: [
    'Zero fluff. Here is what shipped in',
    'Stop overplanning. Look what just went live in',
    'From broken prototype to working demo:'
  ]
};

const CARD_THEMES = {
  amber: {
    bgStart: '#0c0f14',
    bgEnd: '#191318',
    grid: '#232833',
    cardBorder: '#2f3747',
    accent: '#ff6b35',
    accentSoft: '#ffb703',
    pillBg: '#261a14',
    textMain: '#f5f7fa',
    textMuted: '#9aa4b2',
    metricBg: '#151a22'
  },
  mint: {
    bgStart: '#081214',
    bgEnd: '#0f1f24',
    grid: '#183038',
    cardBorder: '#23444f',
    accent: '#2ec4b6',
    accentSoft: '#72efdd',
    pillBg: '#102a2e',
    textMain: '#f1f9f9',
    textMuted: '#93b4b8',
    metricBg: '#0d1b20'
  },
  paper: {
    bgStart: '#f6f2ea',
    bgEnd: '#ebe3d5',
    grid: '#dfd5c5',
    cardBorder: '#cbbba4',
    accent: '#d94e1f',
    accentSoft: '#1d3557',
    pillBg: '#ead9c7',
    textMain: '#17191c',
    textMuted: '#565c66',
    metricBg: '#fffaf2'
  }
};

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanText(value, fallback = '') {
  const str = typeof value === 'string' ? value.trim() : '';
  return str || fallback;
}

function normalizeTags(tagsInput) {
  const raw = Array.isArray(tagsInput)
    ? tagsInput
    : String(tagsInput || '')
        .split(/[\s,]+/)
        .filter(Boolean);
  const cleaned = raw
    .map((t) => t.trim().replace(/^#+/, '').replace(/[^a-zA-Z0-9_]/g, ''))
    .filter(Boolean);
  const defaults = ['BuildInPublic', 'Hackathon'];
  const combined = [...new Set([...cleaned, ...defaults])].slice(0, 4);
  return combined.map((t) => `#${t}`);
}

function fitTweet(text, maxLen = 280) {
  const normalized = String(text).replace(/\s+\n/g, '\n').trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

function wrapLines(text, maxCharsPerLine, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxCharsPerLine ? `${word.slice(0, maxCharsPerLine - 1)}…` : word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length >= maxCharsPerLine
      ? `${last.slice(0, maxCharsPerLine - 1)}…`
      : `${last}…`;
  }
  return lines;
}

function normalizeEntry(input = {}) {
  const projectName = cleanText(input.projectName, 'ShipLog Project');
  const hourMark = cleanText(input.hourMark, 'Hour 12');
  const title = cleanText(input.title, 'Shipped core working prototype');
  const milestone = cleanText(input.milestone, title);
  const challenge = cleanText(
    input.challenge,
    'Initial integration was brittle and slowed down end-to-end testing.'
  );
  const breakthrough = cleanText(
    input.breakthrough,
    'Simplified the pipeline and shipped a clean interactive demo loop.'
  );
  const metric = cleanText(input.metric, '100% end-to-end flow running live');
  const tone = TONE_OPENERS[input.tone] ? input.tone : 'builder';
  const cta = cleanText(
    input.cta,
    'What would you test first in this workflow? Drop feedback below!'
  );
  const tags = normalizeTags(input.tags);
  const theme = CARD_THEMES[input.theme] ? input.theme : 'amber';

  return {
    projectName,
    hourMark,
    title,
    milestone,
    challenge,
    breakthrough,
    metric,
    tone,
    cta,
    tags,
    theme
  };
}

function generatePosts(rawInput) {
  const entry = normalizeEntry(rawInput);
  const openers = TONE_OPENERS[entry.tone] || TONE_OPENERS.builder;
  const opener = openers[0];
  const tagLine = entry.tags.join(' ');

  const t1 = fitTweet(
    `1/5 ${opener} ${entry.projectName} (${entry.hourMark}):\n\n${entry.title}\n\nProof: ${entry.metric}\n\nHere is what broke, what clicked, and what shipped 🧵👇`
  );
  const t2 = fitTweet(
    `2/5 What we actually built:\n\n${entry.milestone}\n\nIn a hackathon sprint, shipping something testable beats polishing slides every time.`
  );
  const t3 = fitTweet(
    `3/5 The wall we hit:\n\n${entry.challenge}\n\nEvery sprint hits that moment where the obvious path stalls.`
  );
  const t4 = fitTweet(
    `4/5 The breakthrough:\n\n${entry.breakthrough}\n\nResult → ${entry.metric}`
  );
  const t5 = fitTweet(
    `5/5 Next up: tightening edge cases before demo time.\n\n${entry.cta}\n\n${tagLine}`
  );

  const tweets = [t1, t2, t3, t4, t5].map((text, idx) => ({
    index: idx + 1,
    text,
    chars: text.length,
    limit: 280
  }));

  const linkedin = [
    `${opener} ${entry.projectName} — ${entry.hourMark} update.`,
    '',
    `Milestone: ${entry.title}`,
    '',
    `What shipped:`,
    `• ${entry.milestone}`,
    '',
    `What broke along the way:`,
    `• ${entry.challenge}`,
    '',
    `The unlock:`,
    `• ${entry.breakthrough}`,
    '',
    `Key signal so far: ${entry.metric}`,
    '',
    `Building in public keeps the feedback loop honest and forces clarity on what actually matters for users.`,
    '',
    entry.cta,
    '',
    tagLine
  ].join('\n');

  const demoScript = {
    estimatedSeconds: 48,
    beats: [
      {
        window: '0:00 – 0:07',
        label: 'HOOK',
        spoken: `${opener} ${entry.projectName}. At ${entry.hourMark}, here is how we went from stuck to ${entry.metric}.`,
        visual: `Show live ${entry.projectName} UI or terminal output immediately — no title slide.`
      },
      {
        window: '0:07 – 0:20',
        label: 'THE FRICTION',
        spoken: `Earlier in the sprint, we hit a real wall: ${entry.challenge}`,
        visual: 'Cut to the failing state, error log, or clunky before-workflow.'
      },
      {
        window: '0:20 – 0:38',
        label: 'LIVE BREAKTHROUGH',
        spoken: `So we changed approach: ${entry.breakthrough} Here is ${entry.milestone} running live.`,
        visual: 'Click through the core happy-path interaction in real time.'
      },
      {
        window: '0:38 – 0:48',
        label: 'PROOF & CTA',
        spoken: `That brought us to ${entry.metric}. ${entry.cta}`,
        visual: 'Hold on the final result card and project link.'
      }
    ]
  };
  demoScript.joined = demoScript.beats
    .map((b) => `[${b.window}] ${b.label}\nSay: "${b.spoken}"\nShow: ${b.visual}`)
    .join('\n\n');

  return {
    xThread: {
      tweets,
      joined: tweets.map((t) => t.text).join('\n\n---\n\n')
    },
    linkedin,
    demoScript
  };
}

function scoreHook(input = {}) {
  let hookLine = cleanText(input.hook);
  let body = cleanText(input.body);
  let metric = cleanText(input.metric);
  let challenge = cleanText(input.challenge);
  let breakthrough = cleanText(input.breakthrough);
  let cta = cleanText(input.cta);
  let tags = Array.isArray(input.tags) ? input.tags : [];

  if (!hookLine && input.title) {
    hookLine = `${cleanText(input.hourMark)} ${cleanText(input.title)}`.trim();
  }
  if (!body && (input.milestone || challenge || breakthrough)) {
    body = [input.milestone, challenge, breakthrough, metric, cta].filter(Boolean).join('\n');
  }
  if (!hookLine && body) {
    hookLine = body.split('\n')[0].trim();
  }

  const combined = `${hookLine}\n${body}`.trim();
  const hasNumber = /\d+(?:\.\d+)?(%|x|ms|s|m|k|\+|\/|\s?(hours?|hrs?|days?|users?|ms))/i.test(combined) || /\d+/.test(metric);
  const contrastWords = /\b(broke|stuck|wall|almost|instead|until|from|finally|fixed|shipped|unlocked|cut|boosted|zero|live)\b/i;
  const actionWords = /\b(how|why|built|shipped|launched|tested|cut|reduced|solved|turns|real-time|live)\b/i;

  // 1. Curiosity & Hook (0-20)
  let curiosityAndHook = 4;
  if (hookLine.length >= 18 && hookLine.length <= 120) curiosityAndHook += 6;
  else if (hookLine.length > 0 && hookLine.length <= 160) curiosityAndHook += 3;
  if (actionWords.test(hookLine) || actionWords.test(combined)) curiosityAndHook += 4;
  if (contrastWords.test(hookLine) || /\?|:|—|→/.test(hookLine)) curiosityAndHook += 4;
  if (/\d/.test(hookLine)) curiosityAndHook += 2;
  curiosityAndHook = Math.min(20, curiosityAndHook);

  // 2. Specificity & Proof (0-20)
  let specificityAndProof = 3;
  if (metric.length >= 6) specificityAndProof += 7;
  if (hasNumber) specificityAndProof += 6;
  if (/\b(api|svg|ui|cli|db|latency|latency|endpoint|test|tests|users|pipeline|node|cache|deploy)\b/i.test(combined)) {
    specificityAndProof += 4;
  }
  specificityAndProof = Math.min(20, specificityAndProof);

  // 3. Story Arc (0-20)
  let storyArc = 2;
  if (challenge.length >= 12 || /\b(broke|failed|problem|bottleneck|struggled|stuck|wall|bug)\b/i.test(combined)) {
    storyArc += 9;
  }
  if (breakthrough.length >= 12 || /\b(fixed|breakthrough|unlocked|solved|switched|instead|result)\b/i.test(combined)) {
    storyArc += 9;
  }
  storyArc = Math.min(20, storyArc);

  // 4. Readability & Formatting (0-20)
  let readabilityAndFormatting = 4;
  const lines = combined.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 3) readabilityAndFormatting += 6;
  if (combined.length >= 90 && combined.length <= 1600) readabilityAndFormatting += 6;
  const avgLineLen = lines.length ? combined.length / lines.length : combined.length;
  if (avgLineLen <= 140) readabilityAndFormatting += 4;
  readabilityAndFormatting = Math.min(20, readabilityAndFormatting);

  // 5. Call to Action (0-20)
  let callToAction = 3;
  if (cta.length >= 8 || /\?/.test(combined)) callToAction += 9;
  if (/\b(try|test|feedback|comment|reply|thoughts|demo|link|check|share)\b/i.test(combined)) callToAction += 5;
  if (tags.length >= 1 || /#[a-zA-Z0-9_]+/.test(combined)) callToAction += 3;
  callToAction = Math.min(20, callToAction);

  const total = curiosityAndHook + specificityAndProof + storyArc + readabilityAndFormatting + callToAction;
  let grade = 'C';
  let label = 'Needs stronger hook & proof';
  if (total >= 88) {
    grade = 'S';
    label = 'High-virality ship log';
  } else if (total >= 74) {
    grade = 'A';
    label = 'Strong build-in-public post';
  } else if (total >= 55) {
    grade = 'B';
    label = 'Solid draft — add sharper proof';
  }

  const suggestions = [];
  if (!hasNumber) {
    suggestions.push('Add a concrete number (latency, hours saved, tests passing, or user count) to anchor credibility.');
  }
  if (storyArc < 14) {
    suggestions.push('Contrast what broke ("The wall") with what changed ("The unlock") for a stronger narrative arc.');
  }
  if (hookLine.length < 18 || hookLine.length > 125) {
    suggestions.push('Aim for an opening hook between 25 and 115 characters so it reads cleanly before the fold.');
  }
  if (callToAction < 14) {
    suggestions.push('End with a specific question or demo invitation to trigger replies.');
  }
  if (suggestions.length === 0) {
    suggestions.push('Great balance of hook, tension, proof, and CTA — ready to publish across X and LinkedIn.');
  }

  return {
    total,
    grade,
    label,
    breakdown: {
      curiosityAndHook,
      specificityAndProof,
      storyArc,
      readabilityAndFormatting,
      callToAction
    },
    suggestions
  };
}

function renderShareCardSvg(rawInput = {}, themeOverride) {
  const entry = normalizeEntry(rawInput);
  const themeKey = CARD_THEMES[themeOverride] ? themeOverride : entry.theme;
  const t = CARD_THEMES[themeKey];
  const score = rawInput.hookScore?.total ?? scoreHook(entry).total;

  const titleLines = wrapLines(entry.title, 34, 3);
  const metricText = entry.metric.length > 52 ? `${entry.metric.slice(0, 51)}…` : entry.metric;
  const unlockLines = wrapLines(entry.breakthrough, 58, 2);
  const tagsLine = entry.tags.slice(0, 3).join('   ');

  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="76" y="${238 + i * 58}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="46" font-weight="800" fill="${t.textMain}" letter-spacing="-0.8">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  const unlockSvg = unlockLines
    .map(
      (line, i) =>
        `<text x="100" y="${468 + i * 28}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="21" font-weight="500" fill="${t.textMuted}">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escapeXml(entry.projectName)} share card">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${t.bgStart}" />
      <stop offset="100%" stop-color="${t.bgEnd}" />
    </linearGradient>
    <linearGradient id="accentBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${t.accent}" />
      <stop offset="100%" stop-color="${t.accentSoft}" />
    </linearGradient>
    <pattern id="gridPattern" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${t.grid}" stroke-width="1" opacity="0.55" />
    </pattern>
  </defs>

  <rect width="1200" height="630" fill="url(#bgGrad)" />
  <rect width="1200" height="630" fill="url(#gridPattern)" />

  <rect x="44" y="42" width="1112" height="546" rx="26" fill="${t.bgStart}" fill-opacity="0.72" stroke="${t.cardBorder}" stroke-width="2" />
  <rect x="44" y="42" width="1112" height="8" rx="4" fill="url(#accentBar)" />

  <!-- Top Metadata Pills -->
  <rect x="76" y="84" width="230" height="38" rx="19" fill="${t.pillBg}" stroke="${t.accent}" stroke-width="1.5" />
  <circle cx="98" cy="103" r="5" fill="${t.accent}" />
  <text x="114" y="109" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700" fill="${t.accent}">${escapeXml(entry.hourMark.toUpperCase().slice(0, 18))}</text>

  <text x="326" y="110" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="700" fill="${t.textMuted}">${escapeXml(entry.projectName.slice(0, 36))}</text>

  <!-- Hook Score Badge -->
  <rect x="964" y="76" width="156" height="54" rx="14" fill="${t.metricBg}" stroke="${t.cardBorder}" stroke-width="1.5" />
  <text x="984" y="99" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700" fill="${t.textMuted}">HOOK SCORE</text>
  <text x="984" y="121" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="22" font-weight="800" fill="${t.accentSoft}">${escapeXml(String(score))}/100</text>

  <!-- Title -->
  ${titleSvg}

  <!-- Metric & Breakthrough Box -->
  <rect x="76" y="396" width="1044" height="118" rx="16" fill="${t.metricBg}" stroke="${t.cardBorder}" stroke-width="1.5" />
  <rect x="76" y="396" width="7" height="118" rx="3" fill="${t.accent}" />
  <text x="100" y="432" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18" font-weight="700" fill="${t.accentSoft}">SIGNAL: ${escapeXml(metricText)}</text>
  ${unlockSvg}

  <!-- Footer -->
  <text x="76" y="556" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="600" fill="${t.accent}">${escapeXml(tagsLine)}</text>
  <text x="1120" y="556" text-anchor="end" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="700" fill="${t.textMuted}">ShipLog Studio • Track 07</text>
</svg>`;
}

function toDayKey(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function shiftDayKey(dayKey, deltaDays) {
  const d = new Date(`${dayKey}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function computeStreak(logs = [], referenceIso = new Date().toISOString()) {
  const todayKey = toDayKey(referenceIso) || new Date().toISOString().slice(0, 10);
  const yesterdayKey = shiftDayKey(todayKey, -1);

  const publishedLogs = logs.filter((l) => Boolean(l.published));
  const publishedDaySet = new Set(
    publishedLogs.map((l) => toDayKey(l.postedAt || l.createdAt)).filter(Boolean)
  );
  const allDaySet = new Set(
    logs.map((l) => toDayKey(l.createdAt || l.postedAt)).filter(Boolean)
  );

  // Compute current consecutive posting streak ending today or yesterday
  let currentStreak = 0;
  let cursor = publishedDaySet.has(todayKey)
    ? todayKey
    : publishedDaySet.has(yesterdayKey)
    ? yesterdayKey
    : null;

  while (cursor && publishedDaySet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDayKey(cursor, -1);
  }

  // Compute longest consecutive streak across all recorded published days
  const sortedDays = [...publishedDaySet].sort();
  let longestStreak = 0;
  let run = 0;
  let prevDay = null;
  for (const day of sortedDays) {
    if (prevDay && shiftDayKey(prevDay, 1) === day) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevDay = day;
  }

  // 14-day rolling activity grid
  const dailyActivity = [];
  for (let i = 13; i >= 0; i -= 1) {
    const day = shiftDayKey(todayKey, -i);
    const dayLogs = logs.filter((l) => toDayKey(l.postedAt || l.createdAt) === day);
    const pubCount = dayLogs.filter((l) => l.published).length;
    dailyActivity.push({
      date: day,
      total: dayLogs.length,
      published: pubCount
    });
  }

  const platformsSet = new Set();
  for (const log of publishedLogs) {
    for (const p of log.postedPlatforms || []) {
      platformsSet.add(p);
    }
  }

  const topScore = logs.reduce((max, l) => Math.max(max, l.hookScore?.total || 0), 0);
  const badges = [];
  if (publishedLogs.length >= 1) badges.push({ id: 'first-ship', label: 'First Ship Published' });
  if (currentStreak >= 3 || longestStreak >= 3) badges.push({ id: 'streak-3', label: '3-Day Streak' });
  if (platformsSet.size >= 2) badges.push({ id: 'multi-platform', label: 'Multi-Platform Creator' });
  if (topScore >= 85) badges.push({ id: 'hook-master', label: 'Hook Master 85+' });

  return {
    currentStreak,
    longestStreak,
    totalLogs: logs.length,
    publishedCount: publishedLogs.length,
    activeBuildDays: allDaySet.size,
    platformsCovered: [...platformsSet],
    topHookScore: topScore,
    dailyActivity,
    badges
  };
}

function createSeedLogs(now = new Date()) {
  const isoAtDaysAgo = (daysAgo, hoursOffset = 0) => {
    const d = new Date(now.getTime() - daysAgo * 86400000 - hoursOffset * 3600000);
    return d.toISOString();
  };

  const samples = [
    {
      projectName: 'PulseNote AI',
      hourMark: 'Hour 20',
      title: 'Cut voice-to-action summary latency from 4.2s down to 680ms',
      milestone: 'Switched our hackathon audio pipeline to streaming chunk transcription with live task extraction.',
      challenge: 'Waiting for full audio upload stalled the demo for 4+ seconds and made the UI feel frozen.',
      breakthrough: 'Moved chunk boundary detection into a zero-dependency Node stream buffer and pushed partial UI updates every 250ms.',
      metric: '680ms p95 response (6.1x faster)',
      tone: 'technical',
      cta: 'Would you trust live partial tasks or wait for final polish? Tell me below.',
      tags: ['BuildInPublic', 'Hackathon', 'VoiceAI'],
      theme: 'amber',
      published: true,
      postedPlatforms: ['x', 'linkedin'],
      createdAt: isoAtDaysAgo(0, 2),
      postedAt: isoAtDaysAgo(0, 1)
    },
    {
      projectName: 'PulseNote AI',
      hourMark: 'Hour 11',
      title: 'Almost scrapped our calendar sync at 2 AM — then one schema tweak saved it',
      milestone: 'Built two-way conflict detection for action items extracted from team standups.',
      challenge: 'Timezone offsets kept duplicating recurring meetings and broke half our integration tests.',
      breakthrough: 'Normalized every extracted slot to UTC epoch windows before diffing against existing events.',
      metric: '18/18 edge-case tests green',
      tone: 'storyteller',
      cta: 'What is the gnarliest 2 AM bug you hit during a hackathon?',
      tags: ['Hackathon', 'DevLog', 'ShipFast'],
      theme: 'mint',
      published: true,
      postedPlatforms: ['x'],
      createdAt: isoAtDaysAgo(1, 3),
      postedAt: isoAtDaysAgo(1, 2)
    },
    {
      projectName: 'PulseNote AI',
      hourMark: 'Hour 03',
      title: 'Shipped the clickable prototype before touching auth or styling',
      milestone: 'End-to-end audio upload to structured JSON task list running locally on port 3000.',
      challenge: 'Spent the first 90 minutes debating stack choices instead of validating the core loop.',
      breakthrough: 'Froze the stack to vanilla Node + HTML and wired the ugly happy-path first.',
      metric: '1st working demo in 180 mins',
      tone: 'punchy',
      cta: 'Team build-ugly-first or design-system-first?',
      tags: ['BuildInPublic', 'Prototype'],
      theme: 'paper',
      published: true,
      postedPlatforms: ['linkedin'],
      createdAt: isoAtDaysAgo(2, 4),
      postedAt: isoAtDaysAgo(2, 3)
    }
  ];

  return samples.map((item) => {
    const id = crypto.randomUUID();
    const posts = generatePosts(item);
    const hookScore = scoreHook(item);
    return {
      id,
      ...normalizeEntry(item),
      published: item.published,
      postedPlatforms: item.postedPlatforms,
      createdAt: item.createdAt,
      postedAt: item.postedAt,
      posts,
      hookScore
    };
  });
}

function loadStore(dataFile, seed = true) {
  try {
    if (fs.existsSync(dataFile)) {
      const raw = fs.readFileSync(dataFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.logs)) {
        return parsed;
      }
    }
  } catch {
    // Re-initialize corrupt or unreadable store cleanly
  }

  const initial = {
    version: 1,
    logs: seed ? createSeedLogs() : []
  };
  saveStore(dataFile, initial);
  return initial;
}

function saveStore(dataFile, store) {
  const dir = path.dirname(dataFile);
  fs.mkdirSync(dir, { recursive: true });
  const tmpFile = `${dataFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpFile, dataFile);
}

function templateViralPolish(input = {}, platform = 'xThread') {
  const entry = normalizeEntry(input);
  const openerMap = {
    xThread: `Most hackathon demos die in a slide deck.\n\nAt ${entry.hourMark}, we pushed ${entry.projectName} live instead:\n\n${entry.title}\n\n• Wall: ${entry.challenge}\n• Unlock: ${entry.breakthrough}\n• Proof: ${entry.metric}\n\n${entry.cta}\n\n${entry.tags.join(' ')}`,
    linkedin: `How we unlocked ${entry.metric} on ${entry.projectName} (${entry.hourMark}):\n\nEarlier in this sprint we hit a frustrating wall:\n→ ${entry.challenge}\n\nInstead of adding complexity, we stripped it back:\n→ ${entry.breakthrough}\n\nWhat actually shipped:\n${entry.milestone}\n\nLesson from building in public: clarity comes from putting a real artifact in front of people early.\n\n${entry.cta}\n\n${entry.tags.join(' ')}`,
    demoScript: `[0:00 - 0:06] HOOK: "At ${entry.hourMark} of building ${entry.projectName}, we hit ${entry.metric} — here is the exact fix."\n\n[0:06 - 0:20] TENSION: "Our first version got stuck because ${entry.challenge}"\n\n[0:20 - 0:38] DEMO: "Watch what happens after we ${entry.breakthrough} — ${entry.milestone} runs end-to-end live."\n\n[0:38 - 0:48] CTA: "${entry.cta}"`
  };

  const polished = openerMap[platform] || openerMap.xThread;
  const hookScore = scoreHook({
    hook: polished.split('\n')[0],
    body: polished,
    metric: entry.metric,
    challenge: entry.challenge,
    breakthrough: entry.breakthrough,
    cta: entry.cta,
    tags: entry.tags
  });

  return {
    polished,
    mode: 'template-fallback',
    platform,
    hookScore,
    note: 'Polished with built-in viral-template engine (set SARVAM_API_KEY to enable Sarvam AI rewrite).'
  };
}

async function polishWithSarvamOrFallback(input = {}, platform = 'xThread', options = {}) {
  const apiKey = options.sarvamApiKey ?? process.env.SARVAM_API_KEY;
  if (!apiKey) {
    return templateViralPolish(input, platform);
  }

  const fetchFn = options.fetchFn ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    return templateViralPolish(input, platform);
  }

  const entry = normalizeEntry(input);
  const platformLabel =
    platform === 'linkedin'
      ? 'a punchy LinkedIn build-in-public post with crisp line breaks'
      : platform === 'demoScript'
      ? 'a 45-second timed demo video script with HOOK, TENSION, DEMO, CTA'
      : 'a high-engagement X/Twitter hook + concise thread summary under 900 chars total';

  const systemPrompt =
    'You are an expert developer-advocate editor helping hackathon builders write authentic, high-engagement build-in-public posts without cringe buzzwords.';
  const userPrompt = [
    `Rewrite this hackathon milestone into ${platformLabel}.`,
    `Project: ${entry.projectName} (${entry.hourMark})`,
    `Title: ${entry.title}`,
    `Built: ${entry.milestone}`,
    `Challenge: ${entry.challenge}`,
    `Breakthrough: ${entry.breakthrough}`,
    `Metric/Proof: ${entry.metric}`,
    `CTA: ${entry.cta}`,
    `Tags: ${entry.tags.join(' ')}`,
    'Return only the polished post text.'
  ].join('\n');

  try {
    const response = await fetchFn('https://api.sarvam.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'api-subscription-key': apiKey
      },
      body: JSON.stringify({
        model: 'sarvam-105b-conversations',
        temperature: 0.6,
        max_tokens: 600,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      }),
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
      const fallback = templateViralPolish(input, platform);
      fallback.note = `Sarvam API returned HTTP ${response.status}; used built-in viral-template fallback.`;
      return fallback;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      const fallback = templateViralPolish(input, platform);
      fallback.note = 'Sarvam API returned empty completion; used built-in viral-template fallback.';
      return fallback;
    }

    const hookScore = scoreHook({
      hook: content.split('\n')[0],
      body: content,
      metric: entry.metric,
      challenge: entry.challenge,
      breakthrough: entry.breakthrough,
      cta: entry.cta,
      tags: entry.tags
    });

    let prismEvaluation = null;
    try {
      const prism = await sarvamSuite.decide({
        apiKey,
        fetchImpl: fetchFn,
        state: content.slice(0, 900),
        questions: {
          scroll_stopper: {
            type: 'noul',
            instructions: 'Does the opening hook create immediate curiosity with concrete proof?'
          },
          best_platform: {
            type: 'choice',
            instructions: 'Where will this draft perform strongest?',
            criteria: {
              'X Thread': 'Punchy builder hook + rapid proof',
              LinkedIn: 'Reflective engineering breakdown',
              'Demo Video': 'Visual walkthrough voiceover'
            }
          },
          virality_score: {
            type: 'score',
            instructions: 'Rate hook engagement strength 1 to 5',
            criteria: ['1 - Generic', '2 - Mild', '3 - Decent', '4 - Sharp', '5 - Viral hook']
          }
        },
        timeoutMs: 7000
      });
      if (prism?.answers?.best_platform) {
        prismEvaluation = {
          provider: 'sarvam-prism',
          scrollStopper: (prism.answers.scroll_stopper?.noul ?? 0.7) >= 0.5,
          bestPlatform: prism.answers.best_platform.choice,
          viralityScore: Number(prism.answers.virality_score?.score || 4)
        };
      }
    } catch {
      prismEvaluation = null;
    }

    let translatedPolished = null;
    if (options.targetLanguage && options.targetLanguage !== 'en-IN') {
      try {
        const tr = await sarvamSuite.translateText({
          apiKey,
          fetchImpl: fetchFn,
          input: content.slice(0, 1200),
          sourceLanguageCode: 'en-IN',
          targetLanguageCode: options.targetLanguage
        });
        translatedPolished = tr.translatedText || null;
      } catch {
        translatedPolished = null;
      }
    }

    return {
      polished: content,
      translatedPolished,
      mode: 'sarvam',
      platform,
      hookScore,
      prismEvaluation,
      note: prismEvaluation
        ? 'Polished via Sarvam AI (sarvam-105b-conversations + sarvam-prism).'
        : 'Polished via Sarvam AI (sarvam-105b-conversations).'
    };
  } catch (err) {
    const fallback = templateViralPolish(input, platform);
    fallback.note = `Sarvam API unreachable (${err.message}); used built-in viral-template fallback.`;
    return fallback;
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, publicDir, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  let decoded;
  try {
    decoded = decodeURIComponent(cleanPath);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }

  const root = path.resolve(publicDir);
  const relative = decoded.replace(/^\/+/, '');
  const candidate = path.resolve(root, relative);

  if (candidate !== root && !candidate.startsWith(root + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(candidate, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(candidate).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(candidate).pipe(res);
  });
}

function createServer(options = {}) {
  const dataFile = options.dataFile || process.env.SHIPLOG_DATA_FILE || DEFAULT_DATA_FILE;
  const publicDir = options.publicDir || DEFAULT_PUBLIC_DIR;
  const seed = options.seed ?? true;
  const store = loadStore(dataFile, seed);

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = reqUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (
        await sarvamSuite.handleSarvamRoutes(req, res, pathname, method, {
          apiKey: options.sarvamApiKey,
          appName: 'ShipLog Studio',
          appRole: 'developer-advocate build-in-public content & hook strategist',
        })
      ) {
        return;
      }

      if (pathname === '/api/health' && method === 'GET') {
        const sarvamConfigured = Boolean(options.sarvamApiKey ?? process.env.SARVAM_API_KEY);
        sendJson(res, 200, {
          ok: true,
          service: 'ShipLog Studio',
          track: '07-post-more-online',
          sarvamConfigured
        });
        return;
      }

      if (pathname === '/api/logs' && method === 'GET') {
        const logs = [...store.logs].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        const streak = computeStreak(logs);
        sendJson(res, 200, { logs, streak });
        return;
      }

      if (pathname === '/api/logs' && method === 'POST') {
        const body = await readJsonBody(req);
        if (!cleanText(body.title) && !cleanText(body.milestone)) {
          sendJson(res, 400, { error: 'Please provide at least a milestone title or summary.' });
          return;
        }
        const normalized = normalizeEntry(body);
        const posts = generatePosts(normalized);
        const hookScore = scoreHook(normalized);
        const nowIso = new Date().toISOString();
        const published = Boolean(body.published);
        const postedPlatforms = Array.isArray(body.postedPlatforms)
          ? body.postedPlatforms.filter((p) => ['x', 'linkedin', 'video'].includes(p))
          : published
          ? ['x']
          : [];

        const entry = {
          id: crypto.randomUUID(),
          ...normalized,
          published,
          postedPlatforms,
          createdAt: body.createdAt && !Number.isNaN(Date.parse(body.createdAt)) ? body.createdAt : nowIso,
          postedAt: published ? body.postedAt || nowIso : null,
          posts,
          hookScore
        };

        store.logs.unshift(entry);
        saveStore(dataFile, store);
        sendJson(res, 201, { log: entry, streak: computeStreak(store.logs) });
        return;
      }

      const logMatch = pathname.match(/^\/api\/logs\/([^/]+)$/);
      if (logMatch && method === 'PATCH') {
        const id = decodeURIComponent(logMatch[1]);
        const idx = store.logs.findIndex((l) => l.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Build log not found.' });
          return;
        }
        const existing = store.logs[idx];
        const body = await readJsonBody(req);
        const mergedInput = {
          ...existing,
          ...body
        };
        const normalized = normalizeEntry(mergedInput);
        const posts = generatePosts(normalized);
        const hookScore = scoreHook(normalized);

        const nextPublished =
          typeof body.published === 'boolean' ? body.published : existing.published;
        const nextPlatforms = Array.isArray(body.postedPlatforms)
          ? [...new Set(body.postedPlatforms.filter((p) => ['x', 'linkedin', 'video'].includes(p)))]
          : existing.postedPlatforms || [];

        if (nextPublished && nextPlatforms.length === 0) {
          nextPlatforms.push('x');
        }

        const updated = {
          ...existing,
          ...normalized,
          published: nextPublished,
          postedPlatforms: nextPlatforms,
          postedAt: nextPublished ? existing.postedAt || new Date().toISOString() : null,
          updatedAt: new Date().toISOString(),
          posts,
          hookScore
        };

        store.logs[idx] = updated;
        saveStore(dataFile, store);
        sendJson(res, 200, { log: updated, streak: computeStreak(store.logs) });
        return;
      }

      if (logMatch && method === 'DELETE') {
        const id = decodeURIComponent(logMatch[1]);
        const idx = store.logs.findIndex((l) => l.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Build log not found.' });
          return;
        }
        store.logs.splice(idx, 1);
        saveStore(dataFile, store);
        sendJson(res, 200, { deleted: true, id, streak: computeStreak(store.logs) });
        return;
      }

      const svgMatch = pathname.match(/^\/api\/logs\/([^/]+)\/card\.svg$/);
      if (svgMatch && method === 'GET') {
        const id = decodeURIComponent(svgMatch[1]);
        const found = store.logs.find((l) => l.id === id);
        if (!found) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Share card not found');
          return;
        }
        const theme = reqUrl.searchParams.get('theme');
        const svg = renderShareCardSvg(found, theme);
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        res.end(svg);
        return;
      }

      if (pathname === '/api/generate' && method === 'POST') {
        const body = await readJsonBody(req);
        const normalized = normalizeEntry(body);
        const posts = generatePosts(normalized);
        const hookScore = scoreHook(normalized);
        const shareCardSvg = renderShareCardSvg({ ...normalized, hookScore }, body.theme);
        sendJson(res, 200, { entry: normalized, posts, hookScore, shareCardSvg });
        return;
      }

      if (pathname === '/api/score' && method === 'POST') {
        const body = await readJsonBody(req);
        const hookScore = scoreHook(body);
        sendJson(res, 200, hookScore);
        return;
      }

      if (pathname === '/api/polish' && method === 'POST') {
        const body = await readJsonBody(req);
        const platform = ['xThread', 'linkedin', 'demoScript'].includes(body.platform)
          ? body.platform
          : 'xThread';
        const result = await polishWithSarvamOrFallback(body, platform, {
          sarvamApiKey: options.sarvamApiKey,
          fetchFn: options.fetchFn,
          targetLanguage: typeof body.targetLanguage === 'string' ? body.targetLanguage : 'en-IN'
        });
        sendJson(res, 200, result);
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'API endpoint not found.' });
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method not allowed');
        return;
      }

      serveStatic(pathname, publicDir, res);
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });

  return server;
}

if (require.main === module) {
  sarvamSuite.loadDotEnv(path.join(__dirname, '.env'));
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  const server = createServer();
  server.listen(port, () => {
    console.log(`ShipLog Studio running at http://localhost:${port}`);
  });
}

module.exports = {
  createServer,
  generatePosts,
  scoreHook,
  computeStreak,
  renderShareCardSvg,
  polishWithSarvamOrFallback,
  normalizeEntry
};
