'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  createServer,
  generatePosts,
  scoreHook,
  computeStreak,
  renderShareCardSvg
} = require('../server.js');

const TMP_DIR = path.join(__dirname, '.tmp-test-data');
const TEST_STORE_FILE = path.join(TMP_DIR, 'store.json');

async function startTestServer(options = {}) {
  const server = createServer({
    dataFile: options.dataFile || TEST_STORE_FILE,
    seed: options.seed ?? false,
    sarvamApiKey: options.sarvamApiKey,
    fetchFn: options.fetchFn
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { server, baseUrl };
}

describe('ShipLog Studio unit & API tests', () => {
  let server;
  let baseUrl;

  before(async () => {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
    fs.mkdirSync(TMP_DIR, { recursive: true });
    ({ server, baseUrl } = await startTestServer({ dataFile: TEST_STORE_FILE, seed: false }));
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  });

  it('serves static HTML, CSS, JS and blocks path traversal', async () => {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type'), /text\/html/);
    const html = await htmlRes.text();
    assert.match(html, /ShipLog Studio/);

    const cssRes = await fetch(`${baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type'), /text\/css/);

    const jsRes = await fetch(`${baseUrl}/app.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type'), /application\/javascript/);

    const traversalRes = await fetch(`${baseUrl}/../package.json`);
    assert.ok(traversalRes.status === 403 || traversalRes.status === 404);
  });

  it('reports health status and starts empty when seed=false', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.service, 'ShipLog Studio');
    assert.equal(health.track, '07-post-more-online');

    const logsRes = await fetch(`${baseUrl}/api/logs`);
    assert.equal(logsRes.status, 200);
    const data = await logsRes.json();
    assert.deepEqual(data.logs, []);
    assert.equal(data.streak.currentStreak, 0);
  });

  it('validates POST /api/logs and persists created, updated, and deleted logs', async () => {
    const badRes = await fetch(`${baseUrl}/api/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectName: 'NoTitle' })
    });
    assert.equal(badRes.status, 400);

    const createRes = await fetch(`${baseUrl}/api/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'EchoForge',
        hourMark: 'Hour 14',
        title: 'Cut audio transcription latency from 3.8s down to 420ms',
        milestone: 'Built streaming chunk pipeline with live UI updates.',
        challenge: 'Full-file uploads blocked the demo and caused timeouts.',
        breakthrough: 'Switched to 250ms stream slices with progressive rendering.',
        metric: '420ms p95 (9x faster)',
        tone: 'technical',
        cta: 'Would you ship progressive results or wait for final pass?',
        tags: ['BuildInPublic', 'Hackathon']
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.log.id);
    assert.equal(created.log.published, false);
    assert.equal(created.log.posts.xThread.tweets.length, 5);
    assert.ok(created.log.hookScore.total >= 75);

    // Verify persisted on disk
    const diskStore = JSON.parse(fs.readFileSync(TEST_STORE_FILE, 'utf8'));
    assert.equal(diskStore.logs.length, 1);
    assert.equal(diskStore.logs[0].id, created.log.id);

    // Mark as posted via PATCH
    const patchRes = await fetch(`${baseUrl}/api/logs/${created.log.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        published: true,
        postedPlatforms: ['x', 'linkedin']
      })
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.log.published, true);
    assert.deepEqual(patched.log.postedPlatforms, ['x', 'linkedin']);
    assert.equal(patched.streak.currentStreak, 1);
    assert.equal(patched.streak.publishedCount, 1);

    // Fetch SVG card for log
    const svgRes = await fetch(`${baseUrl}/api/logs/${created.log.id}/card.svg?theme=mint`);
    assert.equal(svgRes.status, 200);
    assert.match(svgRes.headers.get('content-type'), /image\/svg\+xml/);
    const svgBody = await svgRes.text();
    assert.match(svgBody, /<svg[^>]+viewBox="0 0 1200 630"/);
    assert.match(svgBody, /EchoForge/);

    // Delete log
    const delRes = await fetch(`${baseUrl}/api/logs/${created.log.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const delData = await delRes.json();
    assert.equal(delData.deleted, true);
    assert.equal(delData.streak.totalLogs, 0);
  });

  it('enforces <=280 char limit per tweet and generates LinkedIn + Demo Script', async () => {
    const longInput = {
      projectName: 'UltraLongHackathonProjectNameThatNeedsGracefulTruncation',
      hourMark: 'Hour 23',
      title: 'A very detailed milestone title '.repeat(12),
      milestone: 'Built an entire real-time multi-platform creator pipeline '.repeat(8),
      challenge: 'Memory leaks and slow serialization '.repeat(8),
      breakthrough: 'Replaced everything with streaming buffers '.repeat(8),
      metric: '99.9% uptime across 10k requests',
      cta: 'Try the live demo and share your thoughts!',
      tags: ['BuildInPublic', 'Hackathon', 'Node22']
    };

    const posts = generatePosts(longInput);
    assert.equal(posts.xThread.tweets.length, 5);
    for (const tw of posts.xThread.tweets) {
      assert.ok(tw.text.length <= 280, `Tweet ${tw.index} exceeded 280 chars: ${tw.text.length}`);
      assert.equal(tw.chars, tw.text.length);
    }
    assert.match(posts.linkedin, /What shipped:/);
    assert.match(posts.linkedin, /Key signal so far:/);
    assert.equal(posts.demoScript.beats.length, 4);
    assert.match(posts.demoScript.joined, /\[0:00 – 0:07\] HOOK/);

    const genRes = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(longInput)
    });
    assert.equal(genRes.status, 200);
    const genData = await genRes.json();
    assert.ok(genData.shareCardSvg.includes('<svg'));
    assert.ok(genData.hookScore.total >= 0 && genData.hookScore.total <= 100);
  });

  it('scores strong hooks higher than vague drafts via scoreHook and POST /api/score', async () => {
    const weak = scoreHook({ hook: 'Working on stuff', body: 'Made progress today.' });
    const strong = scoreHook({
      hook: 'Cut build-to-tweet time from 45m to 90s in Hour 16',
      milestone: 'Shipped live SVG share cards and thread compiler.',
      challenge: 'Writing threads manually broke our focus and stalled shipping.',
      breakthrough: 'Built a single-form generator with real-time hook scoring.',
      metric: '45m -> 90s per update (30x faster)',
      cta: 'Which platform brings you better feedback?',
      tags: ['#BuildInPublic']
    });

    assert.ok(strong.total > weak.total + 25, `Expected ${strong.total} > ${weak.total} + 25`);
    assert.ok(['S', 'A'].includes(strong.grade));
    assert.ok(Array.isArray(weak.suggestions) && weak.suggestions.length > 0);

    const scoreRes = await fetch(`${baseUrl}/api/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hook: 'How we fixed a 2 AM timezone bug and got 18/18 tests green',
        body: 'Our integration tests failed until we normalized UTC windows. What bug slowed you down?',
        metric: '18/18 tests passing'
      })
    });
    assert.equal(scoreRes.status, 200);
    const scored = await scoreRes.json();
    assert.ok(scored.total >= 60);
    assert.ok(scored.breakdown.specificityAndProof > 0);
  });

  it('escapes unsafe XML characters in SVG share cards', () => {
    const svg = renderShareCardSvg({
      projectName: 'XSS <Test> & Co',
      hourMark: 'Hour 05',
      title: 'Escaped <script>alert(1)</script> safely',
      breakthrough: 'Sanitized & escaped all attributes',
      metric: '100% safe & clean'
    });
    assert.ok(!svg.includes('<script>'));
    assert.match(svg, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(svg, /XSS &lt;Test&gt; &amp; Co/);
  });

  it('computes multi-day posting streaks, badges, and 14-day activity grid', () => {
    const ref = '2026-12-28T18:00:00.000Z';
    const logs = [
      {
        id: '1',
        published: true,
        postedAt: '2026-12-28T12:00:00.000Z',
        createdAt: '2026-12-28T11:00:00.000Z',
        postedPlatforms: ['x', 'linkedin'],
        hookScore: { total: 90 }
      },
      {
        id: '2',
        published: true,
        postedAt: '2026-12-27T15:00:00.000Z',
        createdAt: '2026-12-27T14:00:00.000Z',
        postedPlatforms: ['x'],
        hookScore: { total: 78 }
      },
      {
        id: '3',
        published: true,
        postedAt: '2026-12-26T10:00:00.000Z',
        createdAt: '2026-12-26T09:00:00.000Z',
        postedPlatforms: ['linkedin'],
        hookScore: { total: 72 }
      }
    ];
    const streak = computeStreak(logs, ref);
    assert.equal(streak.currentStreak, 3);
    assert.equal(streak.longestStreak, 3);
    assert.equal(streak.publishedCount, 3);
    assert.equal(streak.dailyActivity.length, 14);
    assert.equal(streak.topHookScore, 90);
    assert.ok(streak.badges.some((b) => b.id === 'streak-3'));
    assert.ok(streak.badges.some((b) => b.id === 'multi-platform'));
    assert.ok(streak.badges.some((b) => b.id === 'hook-master'));
  });

  it('uses built-in viral template fallback when SARVAM_API_KEY is unset and uses Sarvam API when provided', async () => {
    const fallbackRes = await fetch(`${baseUrl}/api/polish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'ShipLog Studio',
        title: 'Launched live hook scoring',
        metric: '92/100 hook score',
        platform: 'linkedin'
      })
    });
    assert.equal(fallbackRes.status, 200);
    const fallbackData = await fallbackRes.json();
    assert.equal(fallbackData.mode, 'template-fallback');
    assert.match(fallbackData.polished, /ShipLog Studio/);

    // Mocked Sarvam API server instance
    const sarvamStore = path.join(TMP_DIR, 'sarvam-store.json');
    let capturedHeaders = null;
    const mockFetch = async (_url, opts) => {
      capturedHeaders = opts.headers;
      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: 'Shipped live hook scoring on ShipLog Studio — 92/100 score in 90s! #BuildInPublic'
              }
            }
          ]
        })
      };
    };

    const sarvamSrv = await startTestServer({
      dataFile: sarvamStore,
      seed: false,
      sarvamApiKey: 'test-sarvam-key',
      fetchFn: mockFetch
    });

    try {
      const res = await fetch(`${sarvamSrv.baseUrl}/api/polish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: 'ShipLog Studio',
          title: 'Launched live hook scoring',
          platform: 'xThread'
        })
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.mode, 'sarvam');
      assert.match(data.polished, /92\/100/);
      assert.equal(capturedHeaders.Authorization, 'Bearer test-sarvam-key');
    } finally {
      await new Promise((resolve) => sarvamSrv.server.close(resolve));
    }

    const capRes = await fetch(`${baseUrl}/api/sarvam/capabilities`);
    assert.equal(capRes.status, 200);
    const cap = await capRes.json();
    assert.equal(cap.ok, true);
  });
});
