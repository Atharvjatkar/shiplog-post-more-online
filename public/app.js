'use strict';

(() => {
  const SAMPLE_DRAFT = {
    projectName: 'ShipLog Studio',
    hourMark: 'Hour 16',
    tone: 'storyteller',
    title: 'Built a zero-dependency build-in-public post studio in one sprint',
    milestone: 'Shipped live multi-platform post generation, a 0-100 hook strength scorer, and 1200x630 SVG share cards.',
    challenge: 'Drafting separate X threads, LinkedIn updates, and demo scripts mid-hackathon used to take 45 minutes per post.',
    breakthrough: 'Created a single milestone form that compiles platform-native formats and scores hook strength in real time.',
    metric: '45 mins -> 90 secs per launch update',
    tags: 'BuildInPublic, Hackathon, ShipFast',
    cta: 'Which platform drives the best feedback for your hackathon demos: X or LinkedIn?',
    theme: 'amber'
  };

  const state = {
    logs: [],
    streak: null,
    activeTab: 'xThread',
    selectedLogId: null,
    cardTheme: 'amber',
    previewData: null,
    polishData: null
  };

  const el = {
    form: document.getElementById('composerForm'),
    projectName: document.getElementById('projectName'),
    hourMark: document.getElementById('hourMark'),
    tone: document.getElementById('tone'),
    title: document.getElementById('title'),
    milestone: document.getElementById('milestone'),
    challenge: document.getElementById('challenge'),
    breakthrough: document.getElementById('breakthrough'),
    metric: document.getElementById('metric'),
    tags: document.getElementById('tags'),
    cta: document.getElementById('cta'),
    saveLogBtn: document.getElementById('saveLogBtn'),
    polishBtn: document.getElementById('polishBtn'),
    resetFormBtn: document.getElementById('resetFormBtn'),
    loadExampleBtn: document.getElementById('loadExampleBtn'),
    newDraftBtn: document.getElementById('newDraftBtn'),
    engineStatusBadge: document.getElementById('engineStatusBadge'),
    headerStreakBadge: document.getElementById('headerStreakBadge'),
    editingIndicator: document.getElementById('editingIndicator'),
    hookScoreNumber: document.getElementById('hookScoreNumber'),
    hookGradeBadge: document.getElementById('hookGradeBadge'),
    hookLabelText: document.getElementById('hookLabelText'),
    hookBreakdown: document.getElementById('hookBreakdown'),
    hookSuggestions: document.getElementById('hookSuggestions'),
    tabBtns: Array.from(document.querySelectorAll('.tab-btn')),
    tabContent: document.getElementById('tabContent'),
    copyActiveBtn: document.getElementById('copyActiveBtn'),
    markPostedBtn: document.getElementById('markPostedBtn'),
    polishBanner: document.getElementById('polishBanner'),
    polishModePill: document.getElementById('polishModePill'),
    polishScorePill: document.getElementById('polishScorePill'),
    polishNote: document.getElementById('polishNote'),
    polishOutput: document.getElementById('polishOutput'),
    copyPolishedBtn: document.getElementById('copyPolishedBtn'),
    dismissPolishBtn: document.getElementById('dismissPolishBtn'),
    kpiCurrentStreak: document.getElementById('kpiCurrentStreak'),
    kpiLongestStreak: document.getElementById('kpiLongestStreak'),
    kpiPublished: document.getElementById('kpiPublished'),
    kpiTopScore: document.getElementById('kpiTopScore'),
    badgesRow: document.getElementById('badgesRow'),
    heatmapGrid: document.getElementById('heatmapGrid'),
    logsTimeline: document.getElementById('logsTimeline'),
    toast: document.getElementById('toast')
  };

  let toastTimer = null;
  let debounceTimer = null;

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2600);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getFormPayload() {
    return {
      projectName: el.projectName.value.trim(),
      hourMark: el.hourMark.value.trim(),
      tone: el.tone.value,
      title: el.title.value.trim(),
      milestone: el.milestone.value.trim(),
      challenge: el.challenge.value.trim(),
      breakthrough: el.breakthrough.value.trim(),
      metric: el.metric.value.trim(),
      tags: el.tags.value.trim(),
      cta: el.cta.value.trim(),
      theme: state.cardTheme
    };
  }

  function populateForm(data) {
    el.projectName.value = data.projectName || '';
    el.hourMark.value = data.hourMark || '';
    el.tone.value = data.tone || 'builder';
    el.title.value = data.title || '';
    el.milestone.value = data.milestone || '';
    el.challenge.value = data.challenge || '';
    el.breakthrough.value = data.breakthrough || '';
    el.metric.value = data.metric || '';
    el.tags.value = Array.isArray(data.tags)
      ? data.tags.map((t) => t.replace(/^#/, '')).join(', ')
      : data.tags || '';
    el.cta.value = data.cta || '';
    if (data.theme) state.cardTheme = data.theme;
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  async function copyText(text, successMsg = 'Copied to clipboard!') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      showToast(successMsg);
    }
  }

  function renderHookScore(hookScore) {
    if (!hookScore) return;
    const total = hookScore.total || 0;
    const ring = el.hookScoreNumber.parentElement;
    ring.style.setProperty('--pct', String(total));
    el.hookScoreNumber.textContent = String(total);
    el.hookGradeBadge.textContent = hookScore.grade || 'B';
    el.hookLabelText.textContent = hookScore.label || '';

    const labels = [
      ['curiosityAndHook', 'Curiosity & Hook'],
      ['specificityAndProof', 'Specificity & Proof'],
      ['storyArc', 'Story Arc'],
      ['readabilityAndFormatting', 'Readability'],
      ['callToAction', 'Call to Action']
    ];

    el.hookBreakdown.innerHTML = labels
      .map(([key, name]) => {
        const val = hookScore.breakdown?.[key] ?? 0;
        const pct = Math.round((val / 20) * 100);
        return `
          <div class="bar-item">
            <div class="bar-head"><span>${name}</span><span>${val}/20</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          </div>`;
      })
      .join('');

    el.hookSuggestions.innerHTML = (hookScore.suggestions || [])
      .map((tip) => `<li>${escapeHtml(tip)}</li>`)
      .join('');
  }

  function renderPreviewTab() {
    const preview = state.previewData;
    if (!preview) return;
    const { posts, shareCardSvg } = preview;

    if (state.activeTab === 'xThread') {
      el.tabContent.innerHTML = posts.xThread.tweets
        .map(
          (tw) => `
          <article class="tweet-card">
            <div class="tweet-head">
              <div class="tweet-author">
                <span class="avatar-dot">S</span>
                <span>@you · Build Log</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="char-badge">${tw.chars}/${tw.limit}</span>
                <button type="button" class="btn btn-small btn-ghost copy-tweet-btn" data-index="${tw.index - 1}">Copy</button>
              </div>
            </div>
            <p class="tweet-body">${escapeHtml(tw.text)}</p>
          </article>`
        )
        .join('');

      el.tabContent.querySelectorAll('.copy-tweet-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.index);
          const tweet = posts.xThread.tweets[idx];
          if (tweet) copyText(tweet.text, `Copied tweet ${tweet.index}/5!`);
        });
      });
      return;
    }

    if (state.activeTab === 'linkedin') {
      el.tabContent.innerHTML = `
        <article class="linkedin-card">
          <div class="tweet-head">
            <div class="tweet-author">
              <span class="avatar-dot">IN</span>
              <span>Build-in-Public Post · LinkedIn Format</span>
            </div>
            <span class="char-badge">${posts.linkedin.length} chars</span>
          </div>
          <p class="linkedin-body">${escapeHtml(posts.linkedin)}</p>
        </article>`;
      return;
    }

    if (state.activeTab === 'demoScript') {
      el.tabContent.innerHTML = `
        <div class="tweet-head" style="padding:0 2px;">
          <span>Teleprompter Script (~${posts.demoScript.estimatedSeconds}s)</span>
          <span class="char-badge">4 Beats</span>
        </div>
        ${posts.demoScript.beats
          .map(
            (b) => `
            <article class="beat-card">
              <div class="beat-head">
                <span>${escapeHtml(b.label)}</span>
                <span>${escapeHtml(b.window)}</span>
              </div>
              <p class="beat-spoken">"${escapeHtml(b.spoken)}"</p>
              <p class="beat-visual">Visual cue: ${escapeHtml(b.visual)}</p>
            </article>`
          )
          .join('')}`;
      return;
    }

    if (state.activeTab === 'shareCard') {
      el.tabContent.innerHTML = `
        <div class="svg-controls">
          <div class="theme-pills">
            <button type="button" class="btn btn-small ${state.cardTheme === 'amber' ? 'btn-primary' : 'btn-ghost'} theme-pick" data-theme="amber">Obsidian Amber</button>
            <button type="button" class="btn btn-small ${state.cardTheme === 'mint' ? 'btn-primary' : 'btn-ghost'} theme-pick" data-theme="mint">Midnight Mint</button>
            <button type="button" class="btn btn-small ${state.cardTheme === 'paper' ? 'btn-primary' : 'btn-ghost'} theme-pick" data-theme="paper">Editorial Paper</button>
          </div>
          <div class="theme-pills">
            <button id="copySvgBtn" type="button" class="btn btn-small btn-ghost">Copy SVG</button>
            <button id="downloadSvgBtn" type="button" class="btn btn-small btn-accent">Download .svg</button>
          </div>
        </div>
        <div class="svg-frame">${shareCardSvg}</div>`;

      el.tabContent.querySelectorAll('.theme-pick').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.cardTheme = btn.dataset.theme;
          refreshLivePreview();
        });
      });

      document.getElementById('copySvgBtn')?.addEventListener('click', () => {
        copyText(shareCardSvg, 'SVG markup copied!');
      });

      document.getElementById('downloadSvgBtn')?.addEventListener('click', () => {
        const blob = new Blob([shareCardSvg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const slug = (el.projectName.value || 'shiplog-card')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        a.download = `${slug || 'shiplog'}-share-card.svg`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Downloaded 1200x630 SVG card!');
      });
    }
  }

  function renderStreakAndLogs() {
    const s = state.streak;
    if (s) {
      el.headerStreakBadge.textContent = `${s.currentStreak}-Day Streak`;
      el.kpiCurrentStreak.textContent = `${s.currentStreak} ${s.currentStreak === 1 ? 'day' : 'days'}`;
      el.kpiLongestStreak.textContent = `${s.longestStreak} ${s.longestStreak === 1 ? 'day' : 'days'}`;
      el.kpiPublished.textContent = String(s.publishedCount);
      el.kpiTopScore.textContent = `${s.topHookScore}/100`;

      el.badgesRow.innerHTML = (s.badges || []).length
        ? s.badges.map((b) => `<span class="badge-chip">${escapeHtml(b.label)}</span>`).join('')
        : '<span class="panel-desc">Publish your first log to unlock creator badges</span>';

      el.heatmapGrid.innerHTML = (s.dailyActivity || [])
        .map((day) => {
          const cls = day.published > 0 ? 'has-pub' : day.total > 0 ? 'has-draft' : '';
          const label = day.date.slice(5);
          return `<div class="heat-cell ${cls}" title="${day.date}: ${day.published} posted, ${day.total} logged">${label.slice(3)}</div>`;
        })
        .join('');
    }

    if (state.logs.length === 0) {
      el.logsTimeline.innerHTML = '<p class="panel-desc">No saved build logs yet. Compose your first milestone above!</p>';
      return;
    }

    el.logsTimeline.innerHTML = state.logs
      .map((log) => {
        const selectedCls = log.id === state.selectedLogId ? 'is-selected' : '';
        const statusText = log.published
          ? `Posted (${(log.postedPlatforms || ['x']).join(', ').toUpperCase()})`
          : 'Draft';
        const statusCls = log.published ? 'status-mint' : 'status-muted';
        return `
          <article class="log-card ${selectedCls}" data-id="${escapeHtml(log.id)}">
            <div>
              <div class="log-top">
                <span class="log-hour">${escapeHtml(log.projectName)} · ${escapeHtml(log.hourMark)}</span>
                <span class="status-pill ${statusCls}" style="padding:2px 8px;font-size:11px;">${escapeHtml(statusText)}</span>
              </div>
              <h3 class="log-title">${escapeHtml(log.title)}</h3>
              <p class="log-metric">${escapeHtml(log.metric)} · Hook ${log.hookScore?.total ?? 0}/100</p>
            </div>
            <div class="log-footer">
              <div class="log-actions">
                <button type="button" class="btn btn-small btn-ghost load-log-btn" data-id="${escapeHtml(log.id)}">Open</button>
                <button type="button" class="btn btn-small btn-mint toggle-pub-btn" data-id="${escapeHtml(log.id)}">${log.published ? 'Posted ✓' : 'Post'}</button>
              </div>
              <button type="button" class="btn btn-small btn-danger delete-log-btn" data-id="${escapeHtml(log.id)}">Delete</button>
            </div>
          </article>`;
      })
      .join('');

    el.logsTimeline.querySelectorAll('.load-log-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = state.logs.find((l) => l.id === btn.dataset.id);
        if (!found) return;
        state.selectedLogId = found.id;
        populateForm(found);
        el.saveLogBtn.textContent = 'Update ShipLog';
        el.editingIndicator.textContent = `Editing "${found.projectName} · ${found.hourMark}"`;
        refreshLivePreview();
        renderStreakAndLogs();
      });
    });

    el.logsTimeline.querySelectorAll('.toggle-pub-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const found = state.logs.find((l) => l.id === btn.dataset.id);
        if (!found) return;
        try {
          const res = await api(`/api/logs/${encodeURIComponent(found.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({
              published: !found.published,
              postedPlatforms: !found.published ? ['x', 'linkedin'] : []
            })
          });
          await loadLogs(false);
          showToast(res.log.published ? 'Marked as posted — streak updated!' : 'Moved back to draft');
        } catch (err) {
          showToast(err.message);
        }
      });
    });

    el.logsTimeline.querySelectorAll('.delete-log-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        try {
          await api(`/api/logs/${encodeURIComponent(id)}`, { method: 'DELETE' });
          if (state.selectedLogId === id) {
            state.selectedLogId = null;
            el.saveLogBtn.textContent = 'Save to ShipLog';
            el.editingIndicator.textContent = 'Live draft preview — save to persist & track streak.';
          }
          await loadLogs(false);
          showToast('Build log deleted');
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  async function refreshLivePreview() {
    try {
      const payload = getFormPayload();
      const data = await api('/api/generate', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      state.previewData = data;
      renderHookScore(data.hookScore);
      renderPreviewTab();
    } catch (err) {
      showToast(err.message);
    }
  }

  function schedulePreviewRefresh() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(refreshLivePreview, 180);
  }

  async function loadLogs(selectFirst = false) {
    const data = await api('/api/logs');
    state.logs = data.logs || [];
    state.streak = data.streak || null;
    if (selectFirst && state.logs.length > 0 && !state.selectedLogId) {
      const first = state.logs[0];
      state.selectedLogId = first.id;
      populateForm(first);
      el.saveLogBtn.textContent = 'Update ShipLog';
      el.editingIndicator.textContent = `Editing "${first.projectName} · ${first.hourMark}"`;
    }
    renderStreakAndLogs();
    await refreshLivePreview();
  }

  async function loadHealth() {
    try {
      const health = await api('/api/health');
      if (health.sarvamConfigured) {
        el.engineStatusBadge.textContent = 'Sarvam AI Connected';
        el.engineStatusBadge.className = 'status-pill status-mint';
      } else {
        el.engineStatusBadge.textContent = 'Template Engine Ready';
        el.engineStatusBadge.className = 'status-pill status-muted';
      }
    } catch {
      el.engineStatusBadge.textContent = 'Offline Mode';
    }
  }

  function clearDraft() {
    state.selectedLogId = null;
    populateForm({
      projectName: '',
      hourMark: 'Hour 01',
      tone: 'builder',
      title: '',
      milestone: '',
      challenge: '',
      breakthrough: '',
      metric: '',
      tags: 'BuildInPublic, Hackathon',
      cta: ''
    });
    el.saveLogBtn.textContent = 'Save to ShipLog';
    el.editingIndicator.textContent = 'Live draft preview — save to persist & track streak.';
    el.polishBanner.classList.add('hidden');
    renderStreakAndLogs();
    refreshLivePreview();
  }

  function bindEvents() {
    el.form.addEventListener('input', schedulePreviewRefresh);
    el.tone.addEventListener('change', schedulePreviewRefresh);

    el.form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = getFormPayload();
      try {
        if (state.selectedLogId) {
          const res = await api(`/api/logs/${encodeURIComponent(state.selectedLogId)}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          state.selectedLogId = res.log.id;
          showToast('Build log updated!');
        } else {
          const res = await api('/api/logs', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          state.selectedLogId = res.log.id;
          el.saveLogBtn.textContent = 'Update ShipLog';
          showToast('Saved to ShipLog!');
        }
        await loadLogs(false);
      } catch (err) {
        showToast(err.message);
      }
    });

    el.polishBtn.addEventListener('click', async () => {
      const targetPlatform = state.activeTab === 'shareCard' ? 'xThread' : state.activeTab;
      el.polishBtn.disabled = true;
      el.polishBtn.textContent = 'Polishing…';
      try {
        const res = await api('/api/polish', {
          method: 'POST',
          body: JSON.stringify({ ...getFormPayload(), platform: targetPlatform })
        });
        state.polishData = res;
        el.polishBanner.classList.remove('hidden');
        el.polishModePill.textContent =
          res.mode === 'sarvam'
            ? `Sarvam AI (105B${res.prismEvaluation ? ' + Prism' : ''})`
            : 'Viral Template Engine';
        el.polishModePill.className = `status-pill ${res.mode === 'sarvam' ? 'status-mint' : 'status-accent'}`;
        const prismText = res.prismEvaluation ? ` · Prism ${res.prismEvaluation.viralityScore}/5 (${res.prismEvaluation.bestPlatform})` : '';
        el.polishScorePill.textContent = `Hook ${res.hookScore?.total ?? 0}/100 (${res.hookScore?.grade || 'A'})${prismText}`;
        el.polishNote.textContent = res.note || '';
        el.polishOutput.textContent = res.polished || '';
        showToast('Viral polish ready!');
      } catch (err) {
        showToast(err.message);
      } finally {
        el.polishBtn.disabled = false;
        el.polishBtn.textContent = 'Viral Polish ✨';
      }
    });

    const speakPreviewBtn = document.getElementById('speakPreviewBtn');
    if (speakPreviewBtn) {
      speakPreviewBtn.addEventListener('click', async () => {
        if (!state.previewData) return;
        const { posts } = state.previewData;
        const text =
          state.polishData?.polished ||
          (state.activeTab === 'linkedin'
            ? posts.linkedin
            : state.activeTab === 'demoScript'
            ? posts.demoScript.joined
            : posts.xThread.joined);
        speakPreviewBtn.disabled = true;
        speakPreviewBtn.textContent = 'Voicing...';
        try {
          const res = await api('/api/sarvam/tts', {
            method: 'POST',
            body: JSON.stringify({
              text: String(text).slice(0, 900),
              languageCode: 'en-IN',
              speaker: 'shubh_enhi_ads'
            })
          });
          if (res.audioBase64) {
            const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
            await audio.play();
            showToast('Playing Bulbul v4 demo voiceover');
          } else if ('speechSynthesis' in window) {
            window.speechSynthesis.speak(new SpeechSynthesisUtterance(String(text).slice(0, 500)));
            showToast('Playing browser speech preview');
          }
        } catch (err) {
          showToast(err.message);
        } finally {
          speakPreviewBtn.disabled = false;
          speakPreviewBtn.textContent = 'Voiceover (Bulbul v4)';
        }
      });
    }

    const translatePolishBtn = document.getElementById('translatePolishBtn');
    if (translatePolishBtn) {
      translatePolishBtn.addEventListener('click', async () => {
        const text = el.polishOutput.textContent.trim();
        const lang = document.getElementById('polishLangSelect')?.value || 'hi-IN';
        if (!text || lang === 'en-IN') {
          showToast('Select a regional language to translate.');
          return;
        }
        translatePolishBtn.disabled = true;
        translatePolishBtn.textContent = 'Translating...';
        try {
          const res = await api('/api/sarvam/translate', {
            method: 'POST',
            body: JSON.stringify({ input: text.slice(0, 1200), sourceLanguageCode: 'en-IN', targetLanguageCode: lang })
          });
          if (res.translatedText) {
            el.polishOutput.textContent = res.translatedText;
            showToast(`Translated post to ${lang}`);
          }
        } catch (err) {
          showToast(err.message);
        } finally {
          translatePolishBtn.disabled = false;
          translatePolishBtn.textContent = 'Translate';
        }
      });
    }

    el.copyPolishedBtn.addEventListener('click', () => {
      if (state.polishData?.polished) {
        copyText(state.polishData.polished, 'Copied polished post!');
      }
    });

    el.dismissPolishBtn.addEventListener('click', () => {
      el.polishBanner.classList.add('hidden');
    });

    el.tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.tab;
        el.tabBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        renderPreviewTab();
      });
    });

    el.copyActiveBtn.addEventListener('click', () => {
      if (!state.previewData) return;
      const { posts, shareCardSvg } = state.previewData;
      if (state.activeTab === 'xThread') {
        copyText(posts.xThread.joined, 'Copied full X thread!');
      } else if (state.activeTab === 'linkedin') {
        copyText(posts.linkedin, 'Copied LinkedIn post!');
      } else if (state.activeTab === 'demoScript') {
        copyText(posts.demoScript.joined, 'Copied 45s demo script!');
      } else {
        copyText(shareCardSvg, 'Copied SVG share card!');
      }
    });

    el.markPostedBtn.addEventListener('click', async () => {
      const payload = getFormPayload();
      const platformCode =
        state.activeTab === 'linkedin'
          ? 'linkedin'
          : state.activeTab === 'demoScript'
          ? 'video'
          : 'x';

      try {
        if (state.selectedLogId) {
          const existing = state.logs.find((l) => l.id === state.selectedLogId);
          const mergedPlatforms = [...new Set([...(existing?.postedPlatforms || []), platformCode])];
          await api(`/api/logs/${encodeURIComponent(state.selectedLogId)}`, {
            method: 'PATCH',
            body: JSON.stringify({
              ...payload,
              published: true,
              postedPlatforms: mergedPlatforms
            })
          });
        } else {
          const res = await api('/api/logs', {
            method: 'POST',
            body: JSON.stringify({
              ...payload,
              published: true,
              postedPlatforms: [platformCode]
            })
          });
          state.selectedLogId = res.log.id;
          el.saveLogBtn.textContent = 'Update ShipLog';
        }
        await loadLogs(false);
        showToast(`Marked posted on ${platformCode.toUpperCase()} — streak updated!`);
      } catch (err) {
        showToast(err.message);
      }
    });

    el.loadExampleBtn.addEventListener('click', () => {
      state.selectedLogId = null;
      populateForm(SAMPLE_DRAFT);
      el.saveLogBtn.textContent = 'Save to ShipLog';
      el.editingIndicator.textContent = 'Loaded sample draft — save to add to ShipLog.';
      refreshLivePreview();
      renderStreakAndLogs();
    });

    el.resetFormBtn.addEventListener('click', clearDraft);
    el.newDraftBtn.addEventListener('click', clearDraft);
  }

  async function init() {
    bindEvents();
    await Promise.all([loadHealth(), loadLogs(true)]);
  }

  init();
})();
