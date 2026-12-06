/* ==========================================================================
   CODE BREAKER // Terminal UI, Matrix Rain & Visual FX Renderer
   ========================================================================== */

window.CodeBreaker = window.CodeBreaker || {};

window.CodeBreaker.UI = (function () {
  const { AIEngine } = window.CodeBreaker;

  let bootTimer = null;

  /* Matrix / Hex Rain Background Canvas */
  function initMatrixCanvas() {
    const canvas = document.getElementById('bg-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    const chars = '0123456789ABCDEF◈▲●■★◆⬡❖$#@*';
    const fontSize = 14;
    let columns = Math.floor(width / fontSize);
    let drops = Array.from({ length: columns }, () => Math.random() * -40);

    window.addEventListener('resize', () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      columns = Math.floor(width / fontSize);
      drops = Array.from({ length: columns }, () => Math.random() * -40);
    });

    setInterval(() => {
      ctx.fillStyle = 'rgba(3, 6, 9, 0.09)';
      ctx.fillRect(0, 0, width, height);
      ctx.font = `${fontSize}px JetBrains Mono, monospace`;

      for (let i = 0; i < drops.length; i++) {
        const ch = chars[Math.floor(Math.random() * chars.length)];
        const isCyan = i % 5 === 0;
        ctx.fillStyle = isCyan ? 'rgba(0, 229, 255, 0.52)' : 'rgba(0, 255, 136, 0.45)';
        ctx.fillText(ch, i * fontSize, drops[i] * fontSize);

        if (drops[i] * fontSize > height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i] += 0.65;
      }
    }, 55);
  }

  function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
    const target = document.getElementById(screenId);
    if (target) target.classList.add('active');
  }

  function setConnStatus(text) {
    const el = document.getElementById('hud-conn-status');
    if (el) el.textContent = text;
  }

  /* Animated Boot Console on Start Screen */
  function runBootAnimation() {
    const container = document.getElementById('boot-log-lines');
    if (!container) return;
    if (bootTimer) clearTimeout(bootTimer);
    container.innerHTML = '';

    const lines = [
      '> INITIALIZING NEURAL CRYPTOGRAPHY ENGINE v4.2...',
      '> LOADING EXHAUSTIVE CONSTRAINT SOLVER [UNIQUE_SOLUTION === 1]... OK',
      '> MOUNTING ADAPTIVE AI BEHAVIOR ANALYZER... OK',
      '> VERIFYING NON-DUPLICATE CIPHER VAULT... READY',
      '> AWAITING OPERATIVE AUTHENTICATION. SELECT BREACH PROTOCOL.'
    ];

    let lineIdx = 0;
    let charIdx = 0;
    let currentEl = null;

    function step() {
      if (lineIdx >= lines.length) return;
      if (!currentEl) {
        currentEl = document.createElement('div');
        currentEl.className = 'boot-line';
        container.appendChild(currentEl);
      }
      const fullLine = lines[lineIdx];
      charIdx += 2;
      currentEl.textContent = fullLine.slice(0, charIdx);

      if (charIdx >= fullLine.length) {
        lineIdx++;
        charIdx = 0;
        currentEl = null;
        bootTimer = setTimeout(step, 140);
      } else {
        bootTimer = setTimeout(step, 18);
      }
    }
    step();
  }

  function updateHUD(data) {
    const rank = AIEngine.getRankInfo(data.rating, data.bossWins);
    const hudRank = document.getElementById('hud-rank');
    hudRank.textContent = rank.title;
    hudRank.className = `chip-val ${rank.color}`;

    document.getElementById('hud-rating').textContent = data.rating;
    document.getElementById('hud-streak').textContent = data.currentStreak;
    document.getElementById('hud-highscore').textContent = data.highScore.toLocaleString();

    const soundBtn = document.getElementById('btn-sound-toggle');
    const soundIcon = document.getElementById('sound-icon');
    const soundLabel = document.getElementById('sound-label');
    if (data.soundEnabled) {
      soundBtn.classList.add('active');
      soundIcon.textContent = '🔊';
      soundLabel.textContent = 'SFX ON';
    } else {
      soundBtn.classList.remove('active');
      soundIcon.textContent = '🔇';
      soundLabel.textContent = 'SFX OFF';
    }
  }

  function renderStartScreen(data) {
    updateHUD(data);
    const rank = AIEngine.getRankInfo(data.rating, data.bossWins);
    document.getElementById('start-tier-tag').textContent = rank.tier;
    document.getElementById('start-best-score').textContent = data.highScore.toLocaleString();
    document.getElementById('start-best-streak').textContent = `${data.bestStreak}연승`;

    const totalPlayed = Object.values(data.modeStats).reduce((a, s) => a + s.played, 0);
    const totalWins = Object.values(data.modeStats).reduce((a, s) => a + s.wins, 0);
    const winRate = totalPlayed > 0 ? Math.round((totalWins / totalPlayed) * 100) : 0;
    document.getElementById('start-win-rate').textContent = `${winRate}%`;
    document.getElementById('start-boss-wins').textContent = `${data.bossWins}회`;

    const rec = AIEngine.getModeRecommendation(data);
    const topErr = AIEngine.getTopErrorSignature(data);
    const summaryEl = document.getElementById('start-ai-summary');
    summaryEl.innerHTML = `
      <p>${rec.reason}</p>
      <div class="ai-chip-row">
        <span class="ai-tag">추천: ${AIEngine.MODE_META[rec.recommendedMode].name}</span>
        <span class="ai-tag warn">주요 패턴: ${topErr.count > 0 ? topErr.label : '측정 대기'}</span>
      </div>
    `;
  }

  function renderModeSelect(data, onSelectMode) {
    const grid = document.getElementById('mode-cards-grid');
    const rec = AIEngine.getModeRecommendation(data);
    grid.innerHTML = '';

    document.querySelectorAll('.diff-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === (data.difficultyMode || 'adaptive'));
    });

    const modes = ['numeric', 'alpha', 'symbol', 'math', 'boss'];
    modes.forEach((modeKey) => {
      const meta = AIEngine.MODE_META[modeKey];
      const stat = data.modeStats[modeKey];
      const profile = AIEngine.getDifficultyProfile(data, modeKey, 1);
      const weakness = modeKey !== 'boss' ? AIEngine.computeModeWeakness(data, modeKey) : null;

      let badgeHtml = '';
      if (modeKey === 'boss') {
        badgeHtml = `<span class="mode-ai-badge boss">3-CORE BOSS</span>`;
      } else if (rec.recommendedMode === modeKey) {
        badgeHtml = `<span class="mode-ai-badge rec">AI 추천</span>`;
      } else if (weakness && weakness.played > 0 && weakness.weaknessScore >= 55) {
        badgeHtml = `<span class="mode-ai-badge weak">약점 주의</span>`;
      }

      const winRateText = stat.played > 0 ? `${Math.round((stat.wins / stat.played) * 100)}%` : '미도전';
      const bestStageText = stat.bestStage > 0 ? `STAGE ${stat.bestStage}` : '-';

      const card = document.createElement('article');
      card.className = `mode-card ${modeKey === 'boss' ? 'boss-card' : ''}`;
      card.innerHTML = `
        <div>
          <div class="mode-card-top">
            <span class="mode-icon">[${meta.icon}]</span>
            ${badgeHtml}
          </div>
          <h3 class="mode-name">${meta.name}</h3>
          <div class="mode-code-sub">${meta.codeName} // Lv.${profile.level}</div>
          <p class="mode-desc">${meta.desc}</p>
        </div>
        <div>
          <div class="mode-meta-row">
            <span>성공률: <strong>${winRateText}</strong></span>
            <span>최고: <strong>${bestStageText}</strong></span>
            <span>배율: <strong>×${profile.scoreMultiplier}</strong></span>
          </div>
          <button class="cyber-btn ${modeKey === 'boss' ? 'danger' : 'primary'} full">
            <span>${modeKey === 'boss' ? '⚠ 보스 코어 침투' : '▶ 프로토콜 접속'}</span>
            <span>→</span>
          </button>
        </div>
      `;
      card.querySelector('button').addEventListener('click', () => onSelectMode(modeKey));
      grid.appendChild(card);
    });
  }

  function renderGameHeader(state, data) {
    const meta = AIEngine.MODE_META[state.mode];
    const modeBadge = document.getElementById('game-mode-badge');
    modeBadge.textContent = meta.codeName;
    modeBadge.className = `mode-badge ${state.mode === 'boss' ? 'boss' : ''}`;

    document.getElementById('game-stage-badge').textContent =
      state.mode === 'boss' ? `BOSS CORE ${state.bossPhase}/3` : `STAGE ${String(state.stage).padStart(2, '0')}`;

    const solverBadge = document.getElementById('game-solver-badge');
    solverBadge.textContent = state.puzzle.verification.valid
      ? `✓ UNIQUE KEY VERIFIED (1/${state.puzzle.universeSize})`
      : '✓ VERIFIED';

    const bossBar = document.getElementById('boss-phase-bar');
    const directiveEl = document.getElementById('boss-directive-banner');
    if (state.mode === 'boss') {
      bossBar.classList.remove('hidden');
      bossBar.querySelectorAll('.phase-pip').forEach((pip) => {
        const p = Number(pip.dataset.phase);
        pip.classList.toggle('active', p === state.bossPhase);
        pip.classList.toggle('done', p < state.bossPhase);
      });
      directiveEl.classList.remove('hidden');
      directiveEl.innerHTML = `<strong>${state.puzzle.bossTitle}</strong><br/>${state.puzzle.bossDirective}`;
    } else {
      bossBar.classList.add('hidden');
      directiveEl.classList.add('hidden');
    }

    updateGameCounters(state);
    renderAIMonitor(state, data);
  }

  function updateGameCounters(state) {
    const remAttempts = state.maxAttempts - state.attempts.length;
    document.getElementById('game-attempts-text').textContent = `${remAttempts} / ${state.maxAttempts}`;
    document.getElementById('game-score-text').textContent = state.totalRunScore.toLocaleString();
    document.getElementById('game-streak-text').textContent = state.streak;

    const hintBtn = document.getElementById('btn-request-hint');
    const costBadge = document.getElementById('hint-cost-badge');
    const remHints = state.puzzle.extraHints.length;
    hintBtn.disabled = remHints === 0 || state.isOver;
    costBadge.textContent = remHints > 0 ? `잔여 ${remHints}회 · -150 PTS` : '추가 힌트 소진';
  }

  function updateTimerDisplay(remainingSec, totalSec) {
    const mins = Math.floor(Math.max(0, remainingSec) / 60);
    const secs = Math.floor(Math.max(0, remainingSec) % 60);
    const digitsEl = document.getElementById('game-timer-text');
    const fillEl = document.getElementById('game-timer-fill');

    digitsEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const pct = Math.max(0, Math.min(100, (remainingSec / Math.max(1, totalSec)) * 100));
    fillEl.style.width = `${pct}%`;

    digitsEl.classList.toggle('danger', remainingSec <= 15);
    fillEl.classList.toggle('danger', pct <= 20);
    fillEl.classList.toggle('warn', pct > 20 && pct <= 45);
  }

  function renderClues(puzzle) {
    const refBar = document.getElementById('mode-reference-bar');
    if (puzzle.referenceText) {
      refBar.classList.remove('hidden');
      refBar.textContent = puzzle.referenceText;
    } else {
      refBar.classList.add('hidden');
    }

    const list = document.getElementById('clues-list');
    list.innerHTML = '';
    puzzle.clues.forEach((clue) => {
      const card = document.createElement('div');
      card.className = `clue-card ${clue.type || 'rule'}`;
      card.innerHTML = `
        <div class="clue-type-tag">${clue.tag || '[SECURITY RULE]'}</div>
        <div class="clue-text">${clue.text}</div>
      `;
      list.appendChild(card);
    });

    document.getElementById('clue-count-tag').textContent = `${puzzle.clues.length} CLUES`;
  }

  function appendUnlockedHint(hint) {
    const list = document.getElementById('clues-list');
    const card = document.createElement('div');
    card.className = 'clue-card extra-hint';
    card.innerHTML = `
      <div class="clue-type-tag">${hint.tag}</div>
      <div class="clue-text">${hint.text}</div>
    `;
    list.appendChild(card);
    list.scrollTop = list.scrollHeight;
  }

  function renderInputSlots(currentInput, isError = false) {
    const wrap = document.getElementById('cipher-slots');
    wrap.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const slot = document.createElement('div');
      const val = currentInput[i] || '';
      const isActive = i === currentInput.length && !isError;
      slot.className = `cipher-slot ${val ? 'filled' : ''} ${isActive ? 'active' : ''} ${isError ? 'error-flash' : ''}`;
      slot.textContent = val || '_';
      wrap.appendChild(slot);
    }
  }

  function setInputFeedback(msg, tone = '') {
    const el = document.getElementById('input-feedback-banner');
    el.textContent = msg;
    el.className = `input-feedback-banner ${tone}`;
  }

  function renderKeypad(puzzle, currentInput, onTokenPress) {
    const pad = document.getElementById('virtual-keypad');
    pad.innerHTML = '';
    pad.className = `virtual-keypad ${puzzle.inputType === 'symbol' ? 'symbol-grid' : ''}`;

    const usedSet = new Set(currentInput);

    if (puzzle.inputType === 'symbol') {
      puzzle.keypadTokens.forEach((sym) => {
        const btn = document.createElement('button');
        btn.className = 'key-btn';
        btn.disabled = !puzzle.allowRepeats && usedSet.has(sym.char);
        btn.innerHTML = `<span>${sym.char}</span><span class="key-sub">W:${sym.weight}</span>`;
        btn.addEventListener('click', () => onTokenPress(sym.char));
        pad.appendChild(btn);
      });
    } else {
      puzzle.keypadTokens.forEach((tok) => {
        const btn = document.createElement('button');
        btn.className = 'key-btn';
        btn.disabled = !puzzle.allowRepeats && usedSet.has(tok);
        btn.textContent = tok;
        btn.addEventListener('click', () => onTokenPress(tok));
        pad.appendChild(btn);
      });
    }

    document.getElementById('input-rule-hint').textContent =
      puzzle.allowRepeats ? '4슬롯 (중복 가능)' : '4슬롯 (중복 불가)';
  }

  function renderAttemptHistory(attempts) {
    const list = document.getElementById('attempt-history-list');
    if (attempts.length === 0) {
      list.innerHTML = '<div class="empty-history">아직 입력된 해독 시도가 없습니다.</div>';
      return;
    }

    list.innerHTML = '';
    attempts
      .slice()
      .reverse()
      .forEach((item, revIdx) => {
        const num = attempts.length - revIdx;
        const row = document.createElement('div');
        row.className = 'attempt-row';

        const tokensHtml = item.guess
          .map((t) => `<span class="attempt-token">${t}</span>`)
          .join('');

        let badgesHtml = '';
        if (item.strikes === 0 && item.balls === 0) {
          badgesHtml = '<span class="badge-miss">OUT</span>';
        } else {
          if (item.strikes > 0) badgesHtml += `<span class="badge-strike">${item.strikes}S</span>`;
          if (item.balls > 0) badgesHtml += `<span class="badge-ball">${item.balls}B</span>`;
        }
        if (item.extraNote) {
          badgesHtml += `<span class="badge-extra">${item.extraNote}</span>`;
        }

        row.innerHTML = `
          <span class="attempt-idx">#${num}</span>
          <div class="attempt-tokens">${tokensHtml}</div>
          <div class="attempt-badges">${badgesHtml}</div>
        `;
        list.appendChild(row);
      });
  }

  function appendSystemLog(message, level = 'info') {
    const stream = document.getElementById('terminal-log-stream');
    if (!stream) return;
    const now = new Date();
    const ts = now.toTimeString().slice(0, 8);
    const entry = document.createElement('div');
    entry.className = `log-entry ${level}`;
    entry.innerHTML = `<span class="log-ts">[${ts}]</span><span>${message}</span>`;
    stream.appendChild(entry);
    stream.scrollTop = stream.scrollHeight;
  }

  function clearSystemLog() {
    const stream = document.getElementById('terminal-log-stream');
    if (stream) stream.innerHTML = '';
  }

  function renderAIMonitor(state, data) {
    const pill = document.getElementById('ai-difficulty-pill');
    pill.textContent = `Lv.${state.profile.level} · ×${state.profile.scoreMultiplier}`;

    const topErr = AIEngine.getTopErrorSignature(data);
    const body = document.getElementById('ai-live-body');
    body.innerHTML = `
      <div class="ai-stat-line"><span>위협 등급</span><strong class="neon-amber">${state.profile.threatLabel}</strong></div>
      <div class="ai-stat-line"><span>레이팅 / 연승</span><strong>${data.rating} / ${data.currentStreak}연승</strong></div>
      <div class="ai-stat-line"><span>추적 취약 패턴</span><strong class="neon-cyan">${topErr.count > 0 ? topErr.label : '학습 중'}</strong></div>
    `;
  }

  function triggerErrorFX() {
    const vig = document.getElementById('alert-vignette');
    vig.classList.remove('active');
    void vig.offsetWidth;
    vig.classList.add('active');

    document.body.classList.remove('screen-shake');
    void document.body.offsetWidth;
    document.body.classList.add('screen-shake');
    setTimeout(() => document.body.classList.remove('screen-shake'), 420);
  }

  function triggerUnlockFX() {
    document.body.classList.remove('unlock-flash');
    void document.body.offsetWidth;
    document.body.classList.add('unlock-flash');
    setTimeout(() => document.body.classList.remove('unlock-flash'), 800);
  }

  function renderSuccessScreen(summary) {
    const { title, secret, breakdown, aiNote, nextLabel } = summary;
    document.getElementById('success-title').textContent = title;

    const codeRow = document.getElementById('success-code-reveal');
    codeRow.innerHTML = secret.map((ch) => `<div class="reveal-cell">${ch}</div>`).join('');

    const bd = document.getElementById('success-breakdown');
    bd.innerHTML = `
      <div class="score-row"><span>기본 해독 보상 (난이도 ×${breakdown.multiplier})</span><span>+${breakdown.base}</span></div>
      <div class="score-row"><span>시간 단축 보너스 (${breakdown.remainingSec}초 잔여)</span><span>+${breakdown.timeBonus}</span></div>
      <div class="score-row"><span>시도 효율 보너스 (${breakdown.attemptsUsed}/${breakdown.maxAttempts}회)</span><span>+${breakdown.attemptBonus}</span></div>
      <div class="score-row"><span>연속 해독 보너스 (${breakdown.streak}연승)</span><span>+${breakdown.streakBonus}</span></div>
      ${breakdown.hintPenalty > 0 ? `<div class="score-row neon-amber"><span>정밀 힌트 차감</span><span>-${breakdown.hintPenalty}</span></div>` : ''}
      <div class="score-row total"><span>획득 점수</span><span>+${breakdown.total} PTS</span></div>
    `;

    document.getElementById('success-ai-note').textContent = aiNote;
    document.querySelector('#btn-next-stage span').textContent = nextLabel;
  }

  function renderFailScreen(summary) {
    const { reason, secret, clues, aiNote } = summary;
    document.getElementById('fail-reason').textContent = reason;

    const codeRow = document.getElementById('fail-code-reveal');
    codeRow.innerHTML = secret.map((ch) => `<div class="reveal-cell">${ch}</div>`).join('');

    const proofBox = document.getElementById('fail-proof-box');
    proofBox.innerHTML = `
      <strong class="neon-cyan">[솔버 검증 조건 요약]</strong><br/>
      ${clues.map((c) => `• ${c.text}`).join('<br/>')}
    `;

    document.getElementById('fail-ai-diagnosis').textContent = aiNote;
  }

  function renderStatsScreen(data) {
    const totalPlayed = Object.values(data.modeStats).reduce((a, s) => a + s.played, 0);
    const totalWins = Object.values(data.modeStats).reduce((a, s) => a + s.wins, 0);
    const winRate = totalPlayed > 0 ? Math.round((totalWins / totalPlayed) * 100) : 0;
    const rank = AIEngine.getRankInfo(data.rating, data.bossWins);

    document.getElementById('stats-kpi-grid').innerHTML = `
      <div class="kpi-card"><div class="kpi-label">해커 등급 / 레이팅</div><div class="kpi-val ${rank.color}">${rank.title} (${data.rating})</div></div>
      <div class="kpi-card"><div class="kpi-label">최고 점수</div><div class="kpi-val neon-green">${data.highScore.toLocaleString()}</div></div>
      <div class="kpi-card"><div class="kpi-label">전체 성공률 (${totalWins}/${totalPlayed})</div><div class="kpi-val neon-cyan">${winRate}%</div></div>
      <div class="kpi-card"><div class="kpi-label">최장 연승 / 보스 격파</div><div class="kpi-val neon-amber">${data.bestStreak}연승 / ${data.bossWins}회</div></div>
    `;

    const barsContainer = document.getElementById('stats-mode-bars');
    barsContainer.innerHTML = '';
    ['numeric', 'alpha', 'symbol', 'math', 'boss'].forEach((m) => {
      const meta = AIEngine.MODE_META[m];
      const w = AIEngine.computeModeWeakness(data, m);
      const pct = w.winRate !== null ? w.winRate : 0;
      const isWeak = w.played > 0 && w.weaknessScore >= 55;
      barsContainer.innerHTML += `
        <div class="mode-bar-item">
          <div class="mode-bar-top">
            <span>${meta.name} (${w.played}전)</span>
            <span>${w.played > 0 ? `승률 ${pct}% · 평균 ${w.avgAttempts}회 · ${w.avgTime}초` : '기록 없음'}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${isWeak ? 'weak' : ''}" style="width: ${w.played > 0 ? pct : 0}%"></div>
          </div>
        </div>
      `;
    });

    const bossPlan = AIEngine.buildBossStrategy(data);
    const sigEntries = Object.entries(data.errorSignatures || {}).sort((a, b) => b[1] - a[1]);
    document.getElementById('stats-ai-profile').innerHTML = `
      <p><strong>AI 보스 타겟팅 브리핑:</strong><br/>${bossPlan.analysisBasis}</p>
      <p style="margin-top:8px;"><strong>예상 보스 대응책:</strong> <span class="neon-amber">${bossPlan.countermeasure}</span></p>
      <div class="err-sig-list">
        ${sigEntries.slice(0, 5).map(([k, v]) => `
          <div class="err-sig-row">
            <span>${AIEngine.ERROR_LABELS[k] || k}</span>
            <strong class="${v > 0 ? 'neon-amber' : ''}">${v}회</strong>
          </div>
        `).join('')}
      </div>
    `;

    document.getElementById('stats-log-count').textContent = `${data.recentGames.length} RECORDS`;
    const tbody = document.getElementById('stats-history-tbody');
    if (data.recentGames.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-dim);">기록된 침투 로그가 없습니다.</td></tr>';
      return;
    }

    tbody.innerHTML = data.recentGames
      .slice(0, 20)
      .map((g) => {
        const dt = new Date(g.timestamp);
        const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        const mName = AIEngine.MODE_META[g.mode]?.name || g.mode;
        return `
          <tr>
            <td>${timeStr}</td>
            <td>${mName}</td>
            <td>STG ${g.stage}</td>
            <td class="${g.won ? 'neon-green' : 'neon-red'}">${g.won ? 'SUCCESS' : 'LOCKDOWN'}</td>
            <td>${g.code}</td>
            <td>${g.attemptsUsed}/${g.maxAttempts}</td>
            <td>${g.elapsedSec}s</td>
            <td>${g.score.toLocaleString()}</td>
          </tr>
        `;
      })
      .join('');
  }

  return {
    initMatrixCanvas,
    showScreen,
    setConnStatus,
    runBootAnimation,
    updateHUD,
    renderStartScreen,
    renderModeSelect,
    renderGameHeader,
    updateGameCounters,
    updateTimerDisplay,
    renderClues,
    appendUnlockedHint,
    renderInputSlots,
    setInputFeedback,
    renderKeypad,
    renderAttemptHistory,
    appendSystemLog,
    clearSystemLog,
    triggerErrorFX,
    triggerUnlockFX,
    renderSuccessScreen,
    renderFailScreen,
    renderStatsScreen
  };
})();
