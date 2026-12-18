// North Pole Nashville Holiday Feud — Big Screen TV Theater Controller
// Integrates seamlessly into Gingerbread Lane / Langtry & Friends TV Stage!

window.HolidayFeudStage = (function () {
  let ctx = {
    villageSlug: 'langtry-and-friends',
    isEmbed: false,
    openQrModal: () => {},
    spawnSparkles: () => {},
    getCharacters: () => [],
  };

  let state = null;
  let lastEventId = null;
  let strikeTimer = null;
  let fmClockInterval = null;
  let lastTickSec = null;

  // DOM Elements (initialized in init)
  let els = {};

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  async function api(path, body = {}) {
    const res = await fetch(`/api/feud/${path}?village=${encodeURIComponent(ctx.villageSlug)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ village: ctx.villageSlug, ...body }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Action failed');
    if (data.feud) onSync(data.feud);
    return data;
  }

  function showStrikeFlash(count = 1) {
    const el = els.strikeFlash;
    if (!el) return;
    const n = Math.max(1, Math.min(3, Number(count) || 1));
    el.innerHTML = Array.from({ length: n }, () => '<div class="feud-big-x">✕</div>').join('');
    el.classList.add('is-showing');
    if (strikeTimer) clearTimeout(strikeTimer);
    strikeTimer = setTimeout(() => el.classList.remove('is-showing'), 1250);
  }

  function cheerTeam(teamId) {
    const wrap = teamId === 'team-1' ? els.castLeft : els.castRight;
    if (!wrap) return;
    wrap.querySelectorAll('.feud-cast-member').forEach((m) => {
      m.classList.remove('is-cheering');
      void m.offsetWidth;
      m.classList.add('is-cheering');
      setTimeout(() => m.classList.remove('is-cheering'), 2400);
    });
  }

  function shakeTeam(teamId) {
    const wrap = teamId === 'team-1' ? els.castLeft : els.castRight;
    if (!wrap) return;
    wrap.querySelectorAll('.feud-cast-member').forEach((m) => {
      m.classList.remove('is-struck');
      void m.offsetWidth;
      m.classList.add('is-struck');
      setTimeout(() => m.classList.remove('is-struck'), 600);
    });
  }

  function handleEventEffects(evt) {
    if (!evt || !evt.id || evt.id === lastEventId) return;
    lastEventId = evt.id;

    const audio = window.HolidayAudio;
    const k = evt.kind;

    if (k === 'buzz') {
      if (audio) audio.playFeudBuzz();
      ctx.spawnSparkles(50, 74, 24, ['#ffe291', '#fff7e8', '#ff6961']);
    } else if (k === 'answer-hit' || k === 'faceoff-rebuttal' || k === 'faceoff-win' || k === 'faceoff-top' || k === 'reveal-missed') {
      if (audio) audio.playFeudDing(evt.answerIndex === 0 || k === 'faceoff-top');
      if (evt.teamId) cheerTeam(evt.teamId);
      ctx.spawnSparkles(50, 38, evt.answerIndex === 0 ? 34 : 20, ['#ffe291', '#fffaf0', '#8de8b0']);
    } else if (k === 'strike' || k === 'strike-three' || k === 'steal-failed') {
      if (audio) audio.playFeudStrike();
      showStrikeFlash(evt.strikeCount || 1);
      if (evt.teamId) shakeTeam(evt.teamId);
    } else if (k === 'steal-success' || k === 'board-cleared' || k === 'round-awarded') {
      if (audio) audio.playFeudRoundWin();
      if (evt.teamId) cheerTeam(evt.teamId);
      ctx.spawnSparkles(evt.teamId === 'team-1' ? 20 : 80, 52, 42, ['#ffe291', '#ff7b72', '#7de0a6', '#ffffff']);
    } else if (k === 'fm-duplicate') {
      if (audio) audio.playFeudDuplicate();
      showStrikeFlash(1);
    } else if (k === 'fm-point-hit') {
      if (audio) audio.playFeudDing((evt.points || 0) >= 30);
    } else if (k === 'fm-point-zero') {
      if (audio) audio.playFeudStrike();
    } else if (k === 'fm-grand-win' || k === 'victory') {
      if (audio) audio.playFeudVictory();
      cheerTeam(evt.teamId || 'team-1');
      if (k === 'victory' || k === 'fm-grand-win') {
        for (let i = 0; i < 4; i++) {
          setTimeout(() => ctx.spawnSparkles(20 + i * 20, 30 + (i % 2) * 18, 36), i * 320);
        }
      }
    }
  }

  function renderCastLineup(container, team, isBuzzedTeam) {
    if (!container || !team) return;
    const villageChars = ctx.getCharacters() || [];
    const members = team.members || [];
    const buzzedCharId = state?.faceoff?.buzzedPlayer?.charId;
    const buzzedName = state?.faceoff?.buzzedPlayer?.name;

    container.innerHTML = '';
    if (!members.length) {
      const placeholder = document.createElement('div');
      placeholder.className = 'feud-cast-member';
      placeholder.innerHTML = `
        <div class="feud-cast-avatar-fallback">${esc(team.emoji)}</div>
        <div class="feud-cast-tag">Join on Phone!</div>
      `;
      container.appendChild(placeholder);
      return;
    }

    members.slice(0, 5).forEach((m) => {
      const liveChar = m.charId ? villageChars.find((c) => c.id === m.charId) : null;
      const imgUrl = (liveChar?.frames && liveChar.frames.idle) || liveChar?.heroUrl || m.heroUrl;
      const isBuzzed =
        state?.phase === 'faceoff' &&
        isBuzzedTeam &&
        ((buzzedCharId && m.charId === buzzedCharId) || (buzzedName && m.name === buzzedName));

      const node = document.createElement('div');
      node.className = `feud-cast-member${isBuzzed ? ' is-buzzed' : ''}`;
      node.dataset.charId = m.charId || '';
      node.dataset.playerName = m.name || '';
      if (imgUrl) {
        node.innerHTML = `<img src="${esc(imgUrl)}" alt="${esc(m.name)}" /><div class="feud-cast-tag">${esc(m.name)}</div>`;
      } else {
        node.innerHTML = `<div class="feud-cast-avatar-fallback">${m.subjectType === 'pet' ? '🐾' : esc(team.emoji)}</div><div class="feud-cast-tag">${esc(m.name)}</div>`;
      }
      container.appendChild(node);
    });
  }

  function renderTopBar() {
    const [t1, t2] = state.teams;
    const activeTeamId =
      state.phase === 'playing'
        ? state.controllingTeamId
        : state.phase === 'steal'
          ? state.stealingTeamId
          : state.phase === 'faceoff'
            ? state.faceoff.buzzedTeamId
            : state.phase === 'play-or-pass'
              ? state.faceoff.winnerTeamId
              : null;

    els.t1Card.classList.toggle('is-turn', activeTeamId === t1.id);
    els.t2Card.classList.toggle('is-turn', activeTeamId === t2.id);
    els.t1Name.textContent = `${t1.emoji} ${t1.name}`;
    els.t2Name.textContent = `${t2.name} ${t2.emoji}`;
    els.t1Sub.textContent = `${t1.members.length} ${t1.members.length === 1 ? 'player' : 'players'}`;
    els.t2Sub.textContent = `${t2.members.length} ${t2.members.length === 1 ? 'player' : 'players'}`;
    els.t1Score.textContent = String(t1.score);
    els.t2Score.textContent = String(t2.score);

    // Center Round / Pot Pill
    if (state.phase === 'lobby') {
      els.roundPill.className = 'feud-round-pill';
      els.roundPill.textContent = '★ STUDIO LOBBY ★';
      els.potValue.textContent = 'FEUD';
      els.potLabel.textContent = 'North Pole Opry';
    } else if (state.phase === 'fast-money') {
      els.roundPill.className = 'feud-round-pill is-triple';
      els.roundPill.textContent = '⚡ FAST MONEY';
      els.potValue.textContent = String(state.fastMoney?.totalScore || 0);
      els.potLabel.textContent = 'Goal: 200 pts';
    } else if (state.phase === 'victory') {
      els.roundPill.className = 'feud-round-pill is-triple';
      els.roundPill.textContent = '🏆 CHAMPIONS';
      els.potValue.textContent = 'GG!';
      els.potLabel.textContent = 'Holiday Trophy';
    } else {
      const m = state.multiplier || 1;
      els.roundPill.className = `feud-round-pill${m === 3 ? ' is-triple' : m === 2 ? ' is-double' : ''}`;
      els.roundPill.textContent = `RD ${state.roundNumber}/${state.totalRounds}${m === 3 ? ' • 3X' : m === 2 ? ' • 2X' : ''}`;
      els.potValue.textContent = String(state.roundPot || 0);
      els.potLabel.textContent = 'Round Bank';
    }
  }

  function renderLobbyBoard() {
    const [t1, t2] = state.teams;
    const cats = state.availableCategories || [];
    const selectedCats = new Set(state.categories || ['all']);

    els.boardFrame.innerHTML = `
      <div class="feud-lobby-title">
        <h2>★ North Pole Nashville Holiday Feud ★</h2>
        <p>Christmas Chaos • Pop Culture • Nashville • Sports • Hot Takes (Teens &amp; Adults!)</p>
      </div>

      <div class="feud-lobby-teams-edit">
        <input id="feud-edit-t1" class="feud-team-input" value="${esc(t1.name)}" maxlength="22" aria-label="Team 1 Name" />
        <input id="feud-edit-t2" class="feud-team-input" value="${esc(t2.name)}" maxlength="22" aria-label="Team 2 Name" />
      </div>

      <div class="feud-cat-grid" id="feud-lobby-cats">
        ${cats
          .map(
            (c) => `
          <button type="button" class="feud-cat-pill${selectedCats.has(c.id) ? ' is-selected' : ''}" data-cat="${esc(c.id)}">
            ${c.emoji} ${esc(c.name)}
          </button>`
          )
          .join('')}
      </div>

      <div class="feud-lobby-options">
        <select id="feud-opt-rounds" class="feud-opt-select" aria-label="Number of rounds">
          <option value="3"${state.totalRounds === 3 ? ' selected' : ''}>3 Rounds (Quick)</option>
          <option value="4"${state.totalRounds === 4 ? ' selected' : ''}>4 Rounds (Classic + 2X &amp; 3X)</option>
          <option value="5"${state.totalRounds === 5 ? ' selected' : ''}>5 Rounds (Full Show)</option>
        </select>
        <select id="feud-opt-judge" class="feud-opt-select" aria-label="Judging mode">
          <option value="hybrid"${state.judgeMode === 'hybrid' ? ' selected' : ''}>🤖 Smart Auto-Judge (Everyone Plays!)</option>
          <option value="host"${state.judgeMode === 'host' ? ' selected' : ''}>🎤 Live Host MC Mode (Phone Cue Cards)</option>
        </select>
        <button id="feud-btn-draft" type="button" class="btn-festive btn-pine" style="padding:7px 14px;font-size:13px">
          🎲 Auto-Draft Cast
        </button>
      </div>

      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap">
        <button id="feud-btn-start" type="button" class="btn-festive btn-brass" style="padding:11px 28px;font-size:17px">
          🎬 Start Holiday Feud!
        </button>
      </div>
    `;

    // Wire lobby controls
    els.boardFrame.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.onclick = () => {
        const cid = btn.dataset.cat;
        let next;
        if (cid === 'all') {
          next = ['all'];
        } else {
          const cur = new Set((state.categories || []).filter((x) => x !== 'all'));
          if (cur.has(cid)) cur.delete(cid);
          else cur.add(cid);
          next = cur.size ? [...cur] : ['all'];
        }
        api('config', { categories: next }).catch(() => {});
      };
    });

    const saveNames = () => {
      const team1Name = document.getElementById('feud-edit-t1')?.value.trim();
      const team2Name = document.getElementById('feud-edit-t2')?.value.trim();
      api('config', { team1Name, team2Name }).catch(() => {});
    };
    document.getElementById('feud-edit-t1').onchange = saveNames;
    document.getElementById('feud-edit-t2').onchange = saveNames;

    document.getElementById('feud-opt-rounds').onchange = (e) => {
      api('config', { totalRounds: Number(e.target.value) }).catch(() => {});
    };
    document.getElementById('feud-opt-judge').onchange = (e) => {
      api('config', { judgeMode: e.target.value }).catch(() => {});
    };
    document.getElementById('feud-btn-draft').onclick = () => api('auto-draft').catch(() => {});
    document.getElementById('feud-btn-start').onclick = () => {
      const team1Name = document.getElementById('feud-edit-t1')?.value.trim();
      const team2Name = document.getElementById('feud-edit-t2')?.value.trim();
      api('start', { team1Name, team2Name }).catch(() => {});
    };
  }

  function renderSurveyBoard() {
    const q = state.currentQuestion;
    if (!q) return;

    const catMeta = q.categoryMeta || { emoji: '🎯', name: 'Survey' };
    const answers = q.answers || [];

    // Order in classic 2-column top-to-bottom layout: [0,4], [1,5], [2,6], [3,7]
    const half = Math.ceil(answers.length / 2);
    const ordered = [];
    for (let r = 0; r < half; r++) {
      if (answers[r]) ordered.push(answers[r]);
      if (answers[r + half]) ordered.push(answers[r + half]);
    }

    const statusLine =
      state.phase === 'faceoff'
        ? state.faceoff.buzzerOpen
          ? '🔔 Buzzers OPEN on phones!'
          : state.faceoff.awaitingRebuttal
            ? `⚡ Rebuttal shot for ${teamName(state.faceoff.rebuttalTeamId)}!`
            : `⚡ ${state.faceoff.buzzedPlayer?.name || teamName(state.faceoff.buzzedTeamId)} has the floor!`
        : state.phase === 'play-or-pass'
          ? `🎯 ${teamName(state.faceoff.winnerTeamId)} won the Face-Off!`
          : state.phase === 'steal'
            ? `🔥 ${teamName(state.stealingTeamId)} STEAL ATTEMPT!`
            : state.phase === 'round-end'
              ? state.roundSummaryText || 'Round Complete!'
              : `🔥 ${teamName(state.controllingTeamId)} controls the board!`;

    els.boardFrame.innerHTML = `
      <div class="feud-board-header">
        <div class="feud-cat-badge">${catMeta.emoji} ${esc(catMeta.name)}${q.aiGenerated ? ' • ✨ AI Custom' : ''}</div>
        <h2 class="feud-question-prompt">${esc(q.prompt)}</h2>
        ${q.hostQuip ? `<div class="feud-host-quip">“${esc(q.hostQuip)}”</div>` : ''}
      </div>

      <div class="feud-answers-grid" id="feud-answers-grid">
        ${ordered
          .map(
            (a) => `
          <button type="button" class="feud-tile${a.revealed ? ' is-revealed' : ''}" data-slot="${a.index}" title="Click to flip answer #${a.index + 1}">
            <div class="feud-tile-face feud-tile-front">
              <span class="feud-tile-num">${a.index + 1}</span>
            </div>
            <div class="feud-tile-face feud-tile-back">
              <span class="feud-tile-text">${esc(a.text || '')}</span>
              <span class="feud-tile-pts">${a.points ?? ''}</span>
            </div>
          </button>`
          )
          .join('')}
      </div>

      <div class="feud-board-footer">
        <div class="feud-strikes-row" aria-label="Strikes: ${state.strikes} of 3">
          ${[1, 2, 3]
            .map((n) => `<div class="feud-strike-slot${state.strikes >= n ? ' is-lit' : ''}">✕</div>`)
            .join('')}
        </div>
        <div class="feud-phase-status">${esc(statusLine)}</div>
      </div>
    `;

    // Clicking a hidden tile flips it directly (handy for TV host clicks or end-of-round reveals!)
    els.boardFrame.querySelectorAll('.feud-tile').forEach((tile) => {
      tile.onclick = () => {
        const idx = Number(tile.dataset.slot);
        if (!tile.classList.contains('is-revealed')) {
          api('reveal', { answerIndex: idx }).catch(() => {});
        }
      };
    });
  }

  function renderFastMoneyBoard() {
    const fm = state.fastMoney;
    if (!fm) return;
    const isRunning = fm.stage === 'p1-running' || fm.stage === 'p2-running';
    const activeQ = fm.questions[fm.activeIndex];

    els.boardFrame.innerHTML = `
      <div class="fm-header">
        <div>
          <div class="feud-cat-badge">⚡ FAST MONEY FINALE • ${esc(fm.teamName)}</div>
          <div style="font-size:12px;opacity:0.86">5 Rapid Questions • Hit <strong>200 Points</strong> for the Grand Trophy!</div>
        </div>
        <div id="fm-clock-display" class="fm-clock">${isRunning ? fm.timerDuration : fm.stage === 'intro' ? '20' : fm.stage === 'p2-ready' ? '25' : '00'}</div>
        <div class="fm-total-box"><span>${fm.totalScore}</span><small style="font-size:12px;opacity:0.75">/ 200</small></div>
      </div>

      ${
        isRunning && activeQ
          ? `<div class="fm-prompt-strip">Q${fm.activeIndex + 1}/5: ${esc(activeQ.prompt)}</div>`
          : `<div class="fm-prompt-strip">${esc(state.lastEvent?.message || 'Get ready for Fast Money!')}</div>`
      }

      <div class="fm-columns">
        <div>
          <div class="fm-col-head"><span>1. ${esc(fm.player1Name)}</span><span>${fm.p1Score} pts</span></div>
          ${fm.p1Entries
            .map(
              (e, i) => `
            <div class="fm-row${fm.stage === 'p1-running' && fm.activeIndex === i ? ' is-active' : ''}">
              <span>${i + 1}. ${esc(e.text || '…')}</span>
              <span class="fm-row-pts">${e.revealed ? e.points : '—'}</span>
            </div>`
            )
            .join('')}
        </div>
        <div>
          <div class="fm-col-head"><span>2. ${esc(fm.player2Name)}</span><span>${fm.p2Score} pts</span></div>
          ${fm.p2Entries
            .map(
              (e, i) => `
            <div class="fm-row${fm.stage === 'p2-running' && fm.activeIndex === i ? ' is-active' : ''}">
              <span>${i + 1}. ${esc(e.text || '…')}</span>
              <span class="fm-row-pts">${e.revealed ? e.points : '—'}</span>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;

    syncFastMoneyClock();
  }

  function syncFastMoneyClock() {
    if (fmClockInterval) {
      clearInterval(fmClockInterval);
      fmClockInterval = null;
    }
    const fm = state?.fastMoney;
    if (!fm || !fm.timerStartedAt || (fm.stage !== 'p1-running' && fm.stage !== 'p2-running')) return;

    lastTickSec = null;
    const tick = () => {
      const el = document.getElementById('fm-clock-display');
      if (!el || !state?.fastMoney?.timerStartedAt) {
        clearInterval(fmClockInterval);
        return;
      }
      const elapsed = (Date.now() - state.fastMoney.timerStartedAt) / 1000;
      const rem = Math.max(0, Math.ceil(state.fastMoney.timerDuration - elapsed));
      el.textContent = String(rem).padStart(2, '0');
      el.classList.toggle('is-urgent', rem <= 5 && rem > 0);

      if (rem !== lastTickSec && rem > 0 && rem <= 10) {
        lastTickSec = rem;
        if (window.HolidayAudio) window.HolidayAudio.playFeudTick(rem <= 5);
      }
      if (rem <= 0) {
        clearInterval(fmClockInterval);
        fmClockInterval = null;
        if (window.HolidayAudio) window.HolidayAudio.playFeudStrike();
        api('fast-money/finish-turn').catch(() => {});
      }
    };
    tick();
    fmClockInterval = setInterval(tick, 200);
  }

  function renderVictoryBoard() {
    const [t1, t2] = state.teams;
    const winner = t1.score >= t2.score ? t1 : t2;
    const fm = state.fastMoney;

    els.boardFrame.innerHTML = `
      <div class="feud-victory-box">
        <div class="feud-trophy">🏆</div>
        <h2>${winner.emoji} ${esc(winner.name)} Wins!</h2>
        <p style="margin:0 0 12px;font-size:16px;color:rgba(255,247,232,0.92)">
          Final Score: <strong>${t1.name} ${t1.score}</strong> — <strong>${t2.name} ${t2.score}</strong>
        </p>
        ${
          fm
            ? `<div class="feud-cat-badge" style="font-size:13px;padding:5px 14px;margin-bottom:14px">
                 ⚡ Fast Money: ${fm.totalScore} pts ${fm.wonGrandPrize ? '— GRAND HOLIDAY TROPHY! 🎉' : ''}
               </div>`
            : ''
        }
        <div class="feud-action-row">
          <button id="feud-vic-again" type="button" class="btn-festive btn-brass">🔄 Play Another Game</button>
          <button id="feud-vic-exit" type="button" class="btn-festive btn-cream">🎄 Back to Village</button>
        </div>
      </div>
    `;

    document.getElementById('feud-vic-again').onclick = () => api('reset').catch(() => {});
    document.getElementById('feud-vic-exit').onclick = () => close();
  }

  function renderPodiumBanner() {
    const p = state.phase;
    els.podiumBanner.innerHTML = '';

    if (p === 'lobby') {
      els.podiumBanner.innerHTML = `
        <div class="feud-callout-pill is-gold">📱 Guests: Open the 🎯 Feud tab on your phone to join a team &amp; grab your buzzer!</div>
      `;
      return;
    }

    if (p === 'faceoff') {
      const fo = state.faceoff;
      if (fo.buzzerOpen) {
        els.podiumBanner.innerHTML = `
          <div class="feud-callout-pill is-gold">🔔 FACE-OFF! Slam the Red Buzzer on your phone!</div>
          <div class="feud-action-row">
            <button class="btn-festive" style="padding:7px 14px;font-size:13px" id="podium-buzz-t1">🔔 ${esc(state.teams[0].name)} Buzzed</button>
            <button class="btn-festive btn-pine" style="padding:7px 14px;font-size:13px" id="podium-buzz-t2">🔔 ${esc(state.teams[1].name)} Buzzed</button>
          </div>
        `;
        document.getElementById('podium-buzz-t1').onclick = () => api('buzz', { teamId: 'team-1', playerName: state.teams[0].name }).catch(() => {});
        document.getElementById('podium-buzz-t2').onclick = () => api('buzz', { teamId: 'team-2', playerName: state.teams[1].name }).catch(() => {});
      } else {
        const who = fo.buzzedPlayer?.name || teamName(fo.buzzedTeamId);
        const pending = state.pendingGuess ? ` • Guessed: “${esc(state.pendingGuess.text)}”` : '';
        els.podiumBanner.innerHTML = `
          <div class="feud-callout-pill">⚡ ${esc(who)} has the floor!${pending}</div>
        `;
      }
      return;
    }

    if (p === 'play-or-pass') {
      const wName = teamName(state.faceoff.winnerTeamId);
      els.podiumBanner.innerHTML = `
        <div class="feud-callout-pill is-gold">🎯 ${esc(wName)} wins the Face-Off! Play or Pass?</div>
        <div class="feud-action-row">
          <button id="feud-btn-play" type="button" class="btn-festive btn-pine">🔥 PLAY THE BOARD</button>
          <button id="feud-btn-pass" type="button" class="btn-festive btn-brass">🎁 PASS</button>
        </div>
      `;
      document.getElementById('feud-btn-play').onclick = () => api('play-or-pass', { decision: 'play' }).catch(() => {});
      document.getElementById('feud-btn-pass').onclick = () => api('play-or-pass', { decision: 'pass' }).catch(() => {});
      return;
    }

    if (p === 'steal') {
      const sName = teamName(state.stealingTeamId);
      els.podiumBanner.innerHTML = `
        <div class="feud-callout-pill is-steal">🔥 ${esc(sName)} — ONE SHOT TO STEAL ${state.roundPot} POINTS!!</div>
      `;
      return;
    }

    if (p === 'playing' && state.pendingGuess) {
      els.podiumBanner.innerHTML = `
        <div class="feud-callout-pill">🎤 ${esc(state.pendingGuess.playerName)}: “${esc(state.pendingGuess.text)}” — Survey says…</div>
      `;
      return;
    }

    if (p === 'round-end') {
      const isFinalRegular = state.roundNumber >= state.totalRounds;
      const nextLabel = isFinalRegular
        ? state.fastMoneyEnabled
          ? '⚡ Start Fast Money Finale!'
          : '🏆 Crown Champions!'
        : `➡️ Start Round ${state.roundNumber + 1}`;
      els.podiumBanner.innerHTML = `
        <div class="feud-callout-pill is-gold">${esc(state.roundSummaryText || 'Round Over!')}</div>
        <div class="feud-action-row">
          ${!state.allRevealed ? '<button id="feud-btn-revall" type="button" class="btn-festive btn-cream">👀 Reveal Remaining</button>' : ''}
          <button id="feud-btn-next" type="button" class="btn-festive btn-brass">${nextLabel}</button>
        </div>
      `;
      const revBtn = document.getElementById('feud-btn-revall');
      if (revBtn) revBtn.onclick = () => api('reveal-all').catch(() => {});
      document.getElementById('feud-btn-next').onclick = () => api('next-round').catch(() => {});
      return;
    }

    if (p === 'fast-money' && state.fastMoney) {
      const fm = state.fastMoney;
      if (fm.stage === 'intro') {
        els.podiumBanner.innerHTML = `
          <div class="feud-action-row">
            <button id="fm-go-p1" type="button" class="btn-festive btn-brass">⏱️ Start ${esc(fm.player1Name)} (20s)</button>
            <button id="fm-skip-vic" type="button" class="btn-festive btn-cream">🏆 Skip to Trophy</button>
          </div>
        `;
        document.getElementById('fm-go-p1').onclick = () => api('fast-money/begin-turn', { playerNum: 1 }).catch(() => {});
        document.getElementById('fm-skip-vic').onclick = () => api('finish').catch(() => {});
      } else if (fm.stage === 'p1-running' || fm.stage === 'p2-running') {
        els.podiumBanner.innerHTML = `
          <form id="fm-tv-form" class="feud-action-row" style="background:rgba(14,20,34,0.9);padding:7px 12px;border-radius:999px;border:2px solid var(--brass-gold)">
            <input id="fm-tv-input" class="feud-tv-guess-input" style="width:240px" placeholder="Type Q${fm.activeIndex + 1} answer (or 'pass')..." autocomplete="off" />
            <button type="submit" class="btn-festive btn-brass" style="padding:7px 14px;font-size:13px">Lock In ↵</button>
            <button type="button" id="fm-tv-stop" class="btn-festive" style="padding:7px 12px;font-size:12px">⏹ End</button>
          </form>
        `;
        const inp = document.getElementById('fm-tv-input');
        if (inp) inp.focus();
        document.getElementById('fm-tv-form').onsubmit = (e) => {
          e.preventDefault();
          const val = inp.value.trim();
          if (!val) return;
          inp.value = '';
          api('fast-money/answer', { text: val }).catch(() => {});
        };
        document.getElementById('fm-tv-stop').onclick = () => api('fast-money/finish-turn').catch(() => {});
      } else if (fm.stage === 'p1-reveal' || fm.stage === 'p2-reveal') {
        els.podiumBanner.innerHTML = `
          <div class="feud-action-row">
            <button id="fm-rev-one" type="button" class="btn-festive btn-brass">✨ Reveal Next Score</button>
            <button id="fm-rev-all" type="button" class="btn-festive btn-cream">Reveal All</button>
          </div>
        `;
        document.getElementById('fm-rev-one').onclick = () => api('fast-money/reveal', { revealAll: false }).catch(() => {});
        document.getElementById('fm-rev-all').onclick = () => api('fast-money/reveal', { revealAll: true }).catch(() => {});
      } else if (fm.stage === 'p2-ready') {
        els.podiumBanner.innerHTML = `
          <div class="feud-action-row">
            <button id="fm-go-p2" type="button" class="btn-festive btn-brass">⏱️ Start ${esc(fm.player2Name)} (25s!)</button>
          </div>
        `;
        document.getElementById('fm-go-p2').onclick = () => api('fast-money/begin-turn', { playerNum: 2 }).catch(() => {});
      } else if (fm.stage === 'complete') {
        els.podiumBanner.innerHTML = `
          <div class="feud-action-row">
            <button id="fm-to-vic" type="button" class="btn-festive btn-brass">🏆 Present Holiday Trophy!</button>
          </div>
        `;
        document.getElementById('fm-to-vic').onclick = () => api('finish').catch(() => {});
      }
    }
  }

  function renderDock() {
    const inRound = ['faceoff', 'play-or-pass', 'playing', 'steal'].includes(state.phase);
    els.dockGuessForm.style.display = inRound ? 'inline-flex' : 'none';
    els.dockStrike.style.display = inRound ? 'inline-flex' : 'none';
    els.dockResetBuzz.style.display = state.phase === 'faceoff' ? 'inline-flex' : 'none';
    els.dockSkip.style.display = inRound || state.phase === 'round-end' ? 'inline-flex' : 'none';
    els.dockRevealAll.style.display = (inRound || state.phase === 'round-end') && !state.allRevealed ? 'inline-flex' : 'none';
    els.dockAiTopic.style.display = state.aiQuestionEnabled ? 'inline-flex' : 'none';
  }

  function teamName(teamId) {
    return state?.teams?.find((t) => t.id === teamId)?.name || 'Team';
  }

  function renderAll() {
    if (!state) return;
    const isActive = Boolean(state.active);
    els.theater.classList.toggle('is-active', isActive);
    els.viewport.classList.toggle('mode-feud', isActive);
    if (!isActive) {
      if (fmClockInterval) {
        clearInterval(fmClockInterval);
        fmClockInterval = null;
      }
      return;
    }

    renderTopBar();
    renderCastLineup(els.castLeft, state.teams[0], state.faceoff?.buzzedTeamId === 'team-1');
    renderCastLineup(els.castRight, state.teams[1], state.faceoff?.buzzedTeamId === 'team-2');

    if (state.phase === 'lobby') renderLobbyBoard();
    else if (state.phase === 'fast-money') renderFastMoneyBoard();
    else if (state.phase === 'victory') renderVictoryBoard();
    else renderSurveyBoard();

    renderPodiumBanner();
    renderDock();
  }

  let prevFeudActive = false;
  function onSync(feudState) {
    if (!feudState) return;
    state = feudState;
    const isActive = Boolean(state.active);
    if (isActive !== prevFeudActive) {
      prevFeudActive = isActive;
      if (window.HolidayAudio && typeof window.HolidayAudio.duckMusic === 'function') {
        window.HolidayAudio.duckMusic(isActive);
      }
    }
    renderAll();
    if (isActive) {
      handleEventEffects(state.lastEvent);
    }
  }

  function onReaction(msg) {
    if (!state?.active) return;
    const targetWrap = msg.teamId === 'team-2' ? els.castRight : els.castLeft;
    if (!targetWrap) return;

    let memberEl = null;
    if (msg.charId) {
      memberEl = targetWrap.querySelector(`[data-char-id="${CSS.escape(msg.charId)}"]`);
    }
    if (!memberEl && msg.playerName) {
      memberEl = targetWrap.querySelector(`[data-player-name="${CSS.escape(msg.playerName)}"]`);
    }
    if (!memberEl) memberEl = targetWrap.querySelector('.feud-cast-member');
    if (!memberEl) return;

    const existing = memberEl.querySelector('.feud-cast-bubble');
    if (existing) existing.remove();
    const b = document.createElement('div');
    b.className = 'feud-cast-bubble';
    b.textContent = msg.text;
    memberEl.appendChild(b);
    if (window.HolidayAudio) window.HolidayAudio.playGiggleChime();
    setTimeout(() => b.remove(), 3000);
  }

  async function open() {
    await api('open');
  }

  async function close() {
    await api('close');
  }

  function wireControls() {
    els.dockExit.onclick = () => close().catch(() => {});
    els.dockQr.onclick = () => ctx.openQrModal();
    els.dockStrike.onclick = () => api('strike').catch(() => {});
    els.dockResetBuzz.onclick = () => api('reset-buzzer').catch(() => {});
    els.dockSkip.onclick = () => api('skip-question').catch(() => {});
    els.dockRevealAll.onclick = () => api('reveal-all').catch(() => {});
    els.dockLobby.onclick = () => api('reset').catch(() => {});

    els.dockGuessForm.onsubmit = async (e) => {
      e.preventDefault();
      const text = els.dockGuessInput.value.trim();
      if (!text) return;
      els.dockGuessInput.value = '';
      try {
        await api('guess', { text, playerName: 'Stage' });
      } catch (err) {
        console.warn('Guess error:', err.message);
      }
    };

    // AI Custom Question Modal
    els.dockAiTopic.onclick = () => {
      document.getElementById('feud-ai-status').textContent = '';
      document.getElementById('modal-feud-ai').classList.remove('is-hidden');
      document.getElementById('input-feud-ai-topic').focus();
    };

    document.getElementById('btn-feud-ai-generate').onclick = async () => {
      const topic = document.getElementById('input-feud-ai-topic').value.trim();
      const statusEl = document.getElementById('feud-ai-status');
      const btn = document.getElementById('btn-feud-ai-generate');
      if (!topic) {
        statusEl.textContent = 'Type a topic first (e.g. "Nashville Predators" or "Our Family Road Trips")!';
        return;
      }
      btn.disabled = true;
      statusEl.textContent = '✨ Gemini is surveying 100 elves & crafting your custom board (~3s)...';
      try {
        await api('custom-question', { topic });
        document.getElementById('input-feud-ai-topic').value = '';
        document.getElementById('modal-feud-ai').classList.add('is-hidden');
      } catch (err) {
        statusEl.textContent = `⚠️ ${err.message}`;
      } finally {
        btn.disabled = false;
      }
    };

    // TV Host Keyboard Shortcuts (when not typing in an input!)
    window.addEventListener('keydown', (e) => {
      if (!state?.active) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key >= '1' && e.key <= '8' && state.currentQuestion) {
        const idx = Number(e.key) - 1;
        if (idx < state.currentQuestion.answers.length) {
          api('reveal', { answerIndex: idx }).catch(() => {});
        }
      } else if (e.key.toLowerCase() === 'x') {
        api('strike').catch(() => {});
      } else if (e.key.toLowerCase() === 'r' && state.phase === 'faceoff') {
        api('reset-buzzer').catch(() => {});
      } else if (e.key.toLowerCase() === 'a' && state.currentQuestion) {
        api('reveal-all').catch(() => {});
      } else if (e.key.toLowerCase() === 'n' && state.phase === 'round-end') {
        api('next-round').catch(() => {});
      }
    });
  }

  function init(options) {
    ctx = { ...ctx, ...options };
    els = {
      viewport: document.getElementById('stage-viewport'),
      theater: document.getElementById('feud-theater'),
      t1Card: document.getElementById('feud-t1-card'),
      t2Card: document.getElementById('feud-t2-card'),
      t1Name: document.getElementById('feud-t1-name'),
      t2Name: document.getElementById('feud-t2-name'),
      t1Sub: document.getElementById('feud-t1-sub'),
      t2Sub: document.getElementById('feud-t2-sub'),
      t1Score: document.getElementById('feud-t1-score'),
      t2Score: document.getElementById('feud-t2-score'),
      roundPill: document.getElementById('feud-round-pill'),
      potValue: document.getElementById('feud-pot-value'),
      potLabel: document.getElementById('feud-pot-label'),
      castLeft: document.getElementById('feud-cast-left'),
      castRight: document.getElementById('feud-cast-right'),
      boardFrame: document.getElementById('feud-board-frame'),
      podiumBanner: document.getElementById('feud-podium-banner'),
      strikeFlash: document.getElementById('feud-strike-flash'),
      dockGuessForm: document.getElementById('feud-dock-guess-form'),
      dockGuessInput: document.getElementById('feud-dock-guess-input'),
      dockStrike: document.getElementById('feud-dock-strike'),
      dockResetBuzz: document.getElementById('feud-dock-reset-buzz'),
      dockSkip: document.getElementById('feud-dock-skip'),
      dockRevealAll: document.getElementById('feud-dock-reveal-all'),
      dockAiTopic: document.getElementById('feud-dock-ai-topic'),
      dockLobby: document.getElementById('feud-dock-lobby'),
      dockQr: document.getElementById('feud-dock-qr'),
      dockExit: document.getElementById('feud-dock-exit'),
    };
    wireControls();
  }

  function refreshCast() {
    if (!state?.active) return;
    renderCastLineup(els.castLeft, state.teams[0], state.faceoff?.buzzedTeamId === 'team-1');
    renderCastLineup(els.castRight, state.teams[1], state.faceoff?.buzzedTeamId === 'team-2');
  }

  return { init, onSync, onReaction, refreshCast, open, close, isActive: () => Boolean(state?.active) };
})();
