/* ==========================================================================
   CODE BREAKER // Main Game Controller & State Machine
   ========================================================================== */

(function () {
  const { Audio, Storage, AIEngine, Solver, UI } = window.CodeBreaker;

  let saveData = Storage.load();
  let timerInterval = null;
  let activeScreen = 'screen-start';

  let gameState = null;

  function init() {
    Audio.setEnabled(saveData.soundEnabled);
    UI.initMatrixCanvas();
    UI.renderStartScreen(saveData);
    UI.runBootAnimation();
    bindGlobalEvents();

    if (window.location.search.includes('selftest=1')) {
      const report = Solver.runSelfTest(40);
      const box = document.getElementById('boot-log-lines');
      if (box) {
        const el = document.createElement('div');
        el.id = 'selftest-report';
        el.className = 'boot-line neon-cyan';
        el.textContent = `SELFTEST_RESULT: ${JSON.stringify(report)}`;
        box.appendChild(el);
      }
    }
  }

  function navigateTo(screenId) {
    stopTimer();
    activeScreen = screenId;
    UI.showScreen(screenId);

    if (screenId === 'screen-start') {
      UI.setConnStatus('SYS.LINK // READY');
      UI.renderStartScreen(saveData);
    } else if (screenId === 'screen-modes') {
      UI.setConnStatus('SYS.LINK // TARGETING');
      UI.renderModeSelect(saveData, (mode) => startNewRun(mode));
    } else if (screenId === 'screen-stats') {
      UI.setConnStatus('SYS.LINK // TELEMETRY');
      UI.renderStatsScreen(saveData);
    }
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startNewRun(mode) {
    gameState = {
      mode,
      stage: 1,
      bossPhase: 1,
      bossStrategy: mode === 'boss' ? AIEngine.buildBossStrategy(saveData) : null,
      totalRunScore: 0,
      streak: saveData.currentStreak,
      isOver: false
    };

    if (mode === 'boss') {
      Audio.bossAlert();
    } else {
      Audio.keyClick();
    }

    launchStage();
  }

  function launchStage() {
    stopTimer();
    const { mode, stage, bossPhase, bossStrategy } = gameState;
    const profile = AIEngine.getDifficultyProfile(saveData, mode, mode === 'boss' ? bossPhase + 1 : stage);

    let puzzle;
    if (mode === 'boss') {
      const phaseSpec = bossStrategy.phases[bossPhase - 1];
      const usedKey = phaseSpec.targetMode === 'hybrid' ? 'boss' : phaseSpec.targetMode;
      puzzle = Solver.generateBossPhasePuzzle(
        phaseSpec,
        profile.level,
        saveData.usedCodes[usedKey] || []
      );
      Storage.markCodeUsed(saveData, usedKey, puzzle.secretStr);
    } else {
      puzzle = Solver.generatePuzzleByMode(mode, {
        stage,
        difficultyLevel: profile.level,
        allowRepeats: profile.allowRepeats,
        usedCodes: saveData.usedCodes[mode] || []
      });
      Storage.markCodeUsed(saveData, mode, puzzle.secretStr);
    }

    gameState.profile = profile;
    gameState.puzzle = puzzle;
    gameState.currentInput = [];
    gameState.attempts = [];
    gameState.hintsUsed = 0;
    gameState.maxAttempts = profile.maxAttempts;
    gameState.timeLimitSec = profile.timeLimitSec;
    gameState.startTimeMs = Date.now();
    gameState.remainingSec = profile.timeLimitSec;
    gameState.errorsObserved = {};
    gameState.isOver = false;

    activeScreen = 'screen-game';
    UI.showScreen('screen-game');
    UI.setConnStatus(mode === 'boss' ? 'SYS.LINK // BOSS BREACH' : 'SYS.LINK // INFILTRATING');

    UI.clearSystemLog();
    UI.renderGameHeader(gameState, saveData);
    UI.renderClues(puzzle);
    UI.renderInputSlots(gameState.currentInput);
    UI.renderKeypad(puzzle, gameState.currentInput, handleTokenInput);
    UI.renderAttemptHistory(gameState.attempts);
    UI.updateTimerDisplay(gameState.remainingSec, gameState.timeLimitSec);
    UI.setInputFeedback('보안 규칙을 분석하고 4자리 해독 키를 입력하십시오.');

    // Stream realistic boot/solver logs
    UI.appendSystemLog(`TARGET LOCKED: ${AIEngine.MODE_META[mode].codeName} (STAGE ${stage})`, 'ai');
    UI.appendSystemLog(`SOLVER CHECK: ${puzzle.universeSize}개 후보 전수 검증 → 유일해 1개 확정`, 'ok');
    if (mode === 'boss') {
      UI.appendSystemLog(`AI PROFILER: ${bossStrategy.analysisBasis}`, 'warn');
    }
    if (puzzle.inputType === 'symbol') {
      UI.appendSystemLog('TIP: 화면 키패드 또는 키보드 숫자 1~8 키로 기호 입력 가능', 'info');
    }

    startCountdown();
  }

  function startCountdown() {
    let lastBeepSec = -1;
    timerInterval = setInterval(() => {
      if (!gameState || gameState.isOver) return;
      const elapsed = (Date.now() - gameState.startTimeMs) / 1000;
      const rem = Math.max(0, gameState.timeLimitSec - elapsed);
      gameState.remainingSec = rem;
      UI.updateTimerDisplay(rem, gameState.timeLimitSec);

      const ceilSec = Math.ceil(rem);
      if (ceilSec <= 10 && ceilSec > 0 && ceilSec !== lastBeepSec) {
        lastBeepSec = ceilSec;
        Audio.tick();
      }

      if (rem <= 0) {
        handleLoss('제한 시간이 초과되어 시스템이 세션을 강제 차단했습니다.');
      }
    }, 200);
  }

  function handleTokenInput(token) {
    if (!gameState || gameState.isOver || activeScreen !== 'screen-game') return;
    if (gameState.currentInput.length >= 4) return;
    if (!gameState.puzzle.allowRepeats && gameState.currentInput.includes(token)) {
      UI.setInputFeedback('중복 입력이 비허용된 보안 모드입니다.', 'error');
      return;
    }

    gameState.currentInput.push(token);
    Audio.keyClick();
    UI.renderInputSlots(gameState.currentInput);
    UI.renderKeypad(gameState.puzzle, gameState.currentInput, handleTokenInput);
    UI.setInputFeedback(`입력 진행 중 (${gameState.currentInput.length}/4)...`);
  }

  function handleBackspace() {
    if (!gameState || gameState.isOver || activeScreen !== 'screen-game') return;
    if (gameState.currentInput.length === 0) return;

    gameState.currentInput.pop();
    Audio.keyDelete();
    UI.renderInputSlots(gameState.currentInput);
    UI.renderKeypad(gameState.puzzle, gameState.currentInput, handleTokenInput);
  }

  function handleClearInput() {
    if (!gameState || gameState.isOver || activeScreen !== 'screen-game') return;
    if (gameState.currentInput.length === 0) return;

    gameState.currentInput = [];
    Audio.keyDelete();
    UI.renderInputSlots(gameState.currentInput);
    UI.renderKeypad(gameState.puzzle, gameState.currentInput, handleTokenInput);
    UI.setInputFeedback('입력 버퍼가 초기화되었습니다.');
  }

  function handleRequestHint() {
    if (!gameState || gameState.isOver || activeScreen !== 'screen-game') return;
    const extras = gameState.puzzle.extraHints;
    if (!extras || extras.length === 0) return;

    const hint = extras.shift();
    gameState.hintsUsed += 1;
    Audio.hintScan();
    UI.appendUnlockedHint(hint);
    UI.updateGameCounters(gameState);
    UI.appendSystemLog(`EXTRA HINT DECRYPTED: ${hint.text}`, 'warn');
    UI.setInputFeedback('정밀 힌트 1개가 해독되었습니다 (-150 PTS 패널티).');
  }

  function buildAttemptContextualNote(guess, secret, puzzle) {
    if (puzzle.inputType === 'symbol') {
      const gSum = guess.reduce((acc, ch) => acc + Solver.SYMBOL_MAP[ch].weight, 0);
      const sSum = secret.reduce((acc, ch) => acc + Solver.SYMBOL_MAP[ch].weight, 0);
      const diff = gSum - sSum;
      return diff === 0 ? '가중치합 일치' : `가중치합 ${diff > 0 ? `+${diff}` : diff}`;
    }
    if (puzzle.mode === 'math') {
      const gSum = guess.reduce((acc, ch) => acc + Number(ch), 0);
      const sSum = secret.reduce((acc, ch) => acc + Number(ch), 0);
      const diff = gSum - sSum;
      return diff === 0 ? '자릿수합 일치' : `합계차 ${diff > 0 ? `+${diff}` : diff}`;
    }
    return '';
  }

  function handleSubmitGuess() {
    if (!gameState || gameState.isOver || activeScreen !== 'screen-game') return;
    if (gameState.currentInput.length < 4) {
      Audio.errorAlert();
      UI.renderInputSlots(gameState.currentInput, true);
      UI.setInputFeedback('4자리 암호를 모두 입력해야 실행할 수 있습니다.', 'error');
      setTimeout(() => {
        if (gameState && !gameState.isOver) UI.renderInputSlots(gameState.currentInput, false);
      }, 350);
      return;
    }

    const guess = gameState.currentInput.slice();
    const { secret } = gameState.puzzle;
    const evalRes = Solver.evaluateStrikeBall(guess, secret);
    const extraNote = buildAttemptContextualNote(guess, secret, gameState.puzzle);

    gameState.attempts.push({
      guess,
      strikes: evalRes.strikes,
      balls: evalRes.balls,
      extraNote
    });

    UI.renderAttemptHistory(gameState.attempts);
    UI.updateGameCounters(gameState);

    if (evalRes.strikes === 4) {
      handleWin();
      return;
    }

    // Wrong guess feedback & AI error analysis
    Audio.errorAlert();
    UI.triggerErrorFX();
    UI.renderInputSlots(guess, true);

    const remainingRatio = gameState.remainingSec / Math.max(1, gameState.timeLimitSec);
    const errObs = AIEngine.analyzeAttemptError(
      gameState.mode === 'boss' ? gameState.bossStrategy.phases[gameState.bossPhase - 1].targetMode : gameState.mode,
      evalRes,
      remainingRatio
    );
    Object.keys(errObs).forEach((k) => {
      gameState.errorsObserved[k] = (gameState.errorsObserved[k] || 0) + errObs[k];
    });

    const outcomeLabel =
      evalRes.strikes === 0 && evalRes.balls === 0
        ? 'OUT (일치 없음)'
        : `${evalRes.strikes} STRIKE · ${evalRes.balls} BALL`;

    UI.appendSystemLog(`PROBE [${guess.join(' ')}] → ${outcomeLabel}`, 'err');
    UI.setInputFeedback(`접근 거부: ${outcomeLabel}`, 'error');

    setTimeout(() => {
      if (!gameState || gameState.isOver) return;
      gameState.currentInput = [];
      UI.renderInputSlots(gameState.currentInput);
      UI.renderKeypad(gameState.puzzle, gameState.currentInput, handleTokenInput);
      UI.updateGameCounters(gameState);
    }, 340);

    if (gameState.attempts.length >= gameState.maxAttempts) {
      handleLoss('허용된 시도 횟수를 모두 소진했습니다.');
    }
  }

  function handleWin() {
    stopTimer();
    gameState.isOver = true;
    Audio.unlockSuccess();
    UI.triggerUnlockFX();

    const elapsedSec = Math.max(1, (Date.now() - gameState.startTimeMs) / 1000);
    const remainingSec = Math.max(0, Math.round(gameState.remainingSec));
    const attemptsUsed = gameState.attempts.length;
    const { maxAttempts, profile, mode, stage, bossPhase, hintsUsed } = gameState;

    const base = Math.round((mode === 'boss' ? 750 : 500) * profile.scoreMultiplier);
    const timeBonus = Math.round(remainingSec * 6 * profile.scoreMultiplier);
    const attemptBonus = Math.round((maxAttempts - attemptsUsed) * 110 * profile.scoreMultiplier);
    const streakCount = saveData.currentStreak + 1;
    const streakBonus = Math.min(800, streakCount * 75);
    const hintPenalty = hintsUsed * 150;
    const roundScore = Math.max(150, base + timeBonus + attemptBonus + streakBonus - hintPenalty);

    gameState.totalRunScore += roundScore;

    // Only finalize full boss victory record on phase 3 (or record individual non-boss stage)
    const isBossIntermediate = mode === 'boss' && bossPhase < 3;

    if (!isBossIntermediate) {
      saveData = Storage.recordGameResult(saveData, {
        mode,
        stage: mode === 'boss' ? 3 : stage,
        won: true,
        code: gameState.puzzle.secretStr,
        attemptsUsed,
        maxAttempts,
        elapsedSec,
        timeLimitSec: gameState.timeLimitSec,
        scoreEarned: gameState.totalRunScore,
        hintsUsed,
        errorsObserved: gameState.errorsObserved
      });
      gameState.streak = saveData.currentStreak;
    }

    UI.updateHUD(saveData);
    UI.appendSystemLog(`ACCESS GRANTED! KEY [${gameState.puzzle.secret.join(' ')}] UNLOCKED`, 'ok');

    const aiNote = AIEngine.buildPostMortem(saveData, {
      won: true,
      mode,
      attemptsUsed,
      maxAttempts,
      elapsedSec,
      timeLimitSec: gameState.timeLimitSec,
      errorsObserved: gameState.errorsObserved
    });

    let title = `STAGE ${String(stage).padStart(2, '0')} 해독 완료`;
    let nextLabel = `▶ STAGE ${String(stage + 1).padStart(2, '0')} 침투`;
    if (mode === 'boss') {
      if (bossPhase < 3) {
        title = `APEX NODE ${bossPhase}/3 돌파 성공`;
        nextLabel = `▶ NODE ${bossPhase + 1}/3 코어 진입`;
      } else {
        title = 'APEX AI 보스 완전 격파!';
        nextLabel = '▶ 새로운 보스전 개시';
      }
    }

    UI.renderSuccessScreen({
      title,
      secret: gameState.puzzle.secret,
      breakdown: {
        multiplier: profile.scoreMultiplier,
        base,
        remainingSec,
        timeBonus,
        attemptsUsed,
        maxAttempts,
        attemptBonus,
        streak: isBossIntermediate ? saveData.currentStreak + 1 : saveData.currentStreak,
        streakBonus,
        hintPenalty,
        total: roundScore
      },
      aiNote,
      nextLabel
    });

    activeScreen = 'screen-success';
    UI.showScreen('screen-success');
    UI.setConnStatus('SYS.LINK // UNLOCKED');
  }

  function handleLoss(reason) {
    stopTimer();
    gameState.isOver = true;
    Audio.errorAlert();
    UI.triggerErrorFX();

    const elapsedSec = Math.max(1, (Date.now() - gameState.startTimeMs) / 1000);
    const { mode, stage, bossPhase, maxAttempts, hintsUsed, totalRunScore } = gameState;

    saveData = Storage.recordGameResult(saveData, {
      mode,
      stage: mode === 'boss' ? bossPhase : stage,
      won: false,
      code: gameState.puzzle.secretStr,
      attemptsUsed: gameState.attempts.length,
      maxAttempts,
      elapsedSec,
      timeLimitSec: gameState.timeLimitSec,
      scoreEarned: totalRunScore,
      hintsUsed,
      errorsObserved: gameState.errorsObserved
    });

    UI.updateHUD(saveData);

    const aiNote = AIEngine.buildPostMortem(saveData, {
      won: false,
      mode,
      attemptsUsed: gameState.attempts.length,
      maxAttempts,
      elapsedSec,
      timeLimitSec: gameState.timeLimitSec,
      errorsObserved: gameState.errorsObserved
    });

    UI.renderFailScreen({
      reason,
      secret: gameState.puzzle.secret,
      clues: gameState.puzzle.clues,
      aiNote
    });

    activeScreen = 'screen-fail';
    UI.showScreen('screen-fail');
    UI.setConnStatus('SYS.LINK // LOCKDOWN');
  }

  function handleNextStage() {
    if (!gameState) return;
    if (gameState.mode === 'boss') {
      if (gameState.bossPhase < 3) {
        gameState.bossPhase += 1;
      } else {
        startNewRun('boss');
        return;
      }
    } else {
      gameState.stage += 1;
    }
    launchStage();
  }

  function handleKeyboardDown(e) {
    // Modal Escape
    const guideModal = document.getElementById('modal-guide');
    if (!guideModal.classList.contains('hidden')) {
      if (e.key === 'Escape') guideModal.classList.add('hidden');
      return;
    }

    if (activeScreen !== 'screen-game' || !gameState || gameState.isOver) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const { inputType, keypadTokens } = gameState.puzzle;

    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmitGuess();
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      handleBackspace();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      handleClearInput();
      return;
    }

    if (inputType === 'numeric' && /^[0-9]$/.test(e.key)) {
      e.preventDefault();
      handleTokenInput(e.key);
    } else if (inputType === 'alpha' && /^[a-zA-Z]$/.test(e.key)) {
      const upper = e.key.toUpperCase();
      if (keypadTokens.includes(upper)) {
        e.preventDefault();
        handleTokenInput(upper);
      }
    } else if (inputType === 'symbol' && /^[1-8]$/.test(e.key)) {
      e.preventDefault();
      const idx = Number(e.key) - 1;
      if (keypadTokens[idx]) {
        handleTokenInput(keypadTokens[idx].char);
      }
    }
  }

  function bindGlobalEvents() {
    document.getElementById('btn-hud-home').addEventListener('click', () => navigateTo('screen-start'));
    document.getElementById('btn-hud-stats').addEventListener('click', () => navigateTo('screen-stats'));

    document.getElementById('btn-sound-toggle').addEventListener('click', () => {
      saveData.soundEnabled = !saveData.soundEnabled;
      Audio.setEnabled(saveData.soundEnabled);
      Storage.save(saveData);
      UI.updateHUD(saveData);
      if (saveData.soundEnabled) Audio.keyClick();
    });

    // Guide Modal
    const guideModal = document.getElementById('modal-guide');
    document.getElementById('btn-guide').addEventListener('click', () => {
      Audio.keyClick();
      guideModal.classList.remove('hidden');
    });
    document.getElementById('btn-close-guide').addEventListener('click', () => guideModal.classList.add('hidden'));
    guideModal.addEventListener('click', (e) => {
      if (e.target === guideModal) guideModal.classList.add('hidden');
    });

    // Start Screen
    document.getElementById('btn-start-modes').addEventListener('click', () => {
      Audio.keyClick();
      navigateTo('screen-modes');
    });
    document.getElementById('btn-start-quick').addEventListener('click', () => {
      const rec = AIEngine.getModeRecommendation(saveData);
      startNewRun(rec.recommendedMode);
    });
    document.getElementById('btn-start-stats').addEventListener('click', () => {
      Audio.keyClick();
      navigateTo('screen-stats');
    });

    // Mode Select
    document.getElementById('btn-modes-back').addEventListener('click', () => navigateTo('screen-start'));
    document.querySelectorAll('.diff-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        saveData.difficultyMode = pill.dataset.diff;
        Storage.save(saveData);
        Audio.keyClick();
        UI.renderModeSelect(saveData, (mode) => startNewRun(mode));
      });
    });

    // Game Terminal Controls
    document.getElementById('btn-abort-mission').addEventListener('click', () => {
      Audio.keyDelete();
      navigateTo('screen-modes');
    });
    document.getElementById('btn-request-hint').addEventListener('click', handleRequestHint);
    document.getElementById('btn-key-clear').addEventListener('click', handleClearInput);
    document.getElementById('btn-key-back').addEventListener('click', handleBackspace);
    document.getElementById('btn-key-submit').addEventListener('click', handleSubmitGuess);

    // Success & Fail Screens
    document.getElementById('btn-next-stage').addEventListener('click', handleNextStage);
    document.getElementById('btn-success-modes').addEventListener('click', () => navigateTo('screen-modes'));
    document.getElementById('btn-success-stats').addEventListener('click', () => navigateTo('screen-stats'));

    document.getElementById('btn-retry-mode').addEventListener('click', () => {
      if (gameState) startNewRun(gameState.mode);
    });
    document.getElementById('btn-fail-modes').addEventListener('click', () => navigateTo('screen-modes'));
    document.getElementById('btn-fail-stats').addEventListener('click', () => navigateTo('screen-stats'));

    // Stats Screen
    document.getElementById('btn-stats-back').addEventListener('click', () => navigateTo('screen-start'));
    document.getElementById('btn-reset-stats').addEventListener('click', () => {
      if (window.confirm('모든 점수, 연승, AI 분석 기록을 초기화하시겠습니까?')) {
        saveData = Storage.resetAll();
        Audio.keyDelete();
        UI.updateHUD(saveData);
        UI.renderStatsScreen(saveData);
      }
    });

    document.addEventListener('keydown', handleKeyboardDown);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
