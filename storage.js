/* ==========================================================================
   CODE BREAKER // Persistent Storage & History Manager
   ========================================================================== */

window.CodeBreaker = window.CodeBreaker || {};

window.CodeBreaker.Storage = (function () {
  const STORAGE_KEY = 'code_breaker_ai_save_v4';
  const MAX_HISTORY = 120;
  const MAX_USED_CODES = 500;

  function createEmptyModeStat() {
    return {
      played: 0,
      wins: 0,
      losses: 0,
      totalAttempts: 0,
      totalTimeSec: 0,
      bestStage: 0,
      hintsUsed: 0
    };
  }

  function createDefaultData() {
    return {
      highScore: 0,
      bestStreak: 0,
      currentStreak: 0,
      rating: 1000,
      bossWins: 0,
      soundEnabled: true,
      difficultyMode: 'adaptive',
      usedCodes: {
        numeric: [],
        alpha: [],
        symbol: [],
        math: [],
        boss: []
      },
      modeStats: {
        numeric: createEmptyModeStat(),
        alpha: createEmptyModeStat(),
        symbol: createEmptyModeStat(),
        math: createEmptyModeStat(),
        boss: createEmptyModeStat()
      },
      errorSignatures: {
        position_error: 0,
        value_error: 0,
        math_logic_error: 0,
        symbol_pattern_error: 0,
        alpha_order_error: 0,
        time_pressure: 0,
        hint_dependency: 0
      },
      recentGames: []
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultData();
      const parsed = JSON.parse(raw);
      const def = createDefaultData();
      return {
        ...def,
        ...parsed,
        usedCodes: { ...def.usedCodes, ...(parsed.usedCodes || {}) },
        modeStats: {
          numeric: { ...createEmptyModeStat(), ...(parsed.modeStats?.numeric || {}) },
          alpha: { ...createEmptyModeStat(), ...(parsed.modeStats?.alpha || {}) },
          symbol: { ...createEmptyModeStat(), ...(parsed.modeStats?.symbol || {}) },
          math: { ...createEmptyModeStat(), ...(parsed.modeStats?.math || {}) },
          boss: { ...createEmptyModeStat(), ...(parsed.modeStats?.boss || {}) }
        },
        errorSignatures: { ...def.errorSignatures, ...(parsed.errorSignatures || {}) },
        recentGames: Array.isArray(parsed.recentGames) ? parsed.recentGames : []
      };
    } catch (_) {
      return createDefaultData();
    }
  }

  function save(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {
      // Ignore quota errors cleanly
    }
  }

  function resetAll() {
    const fresh = createDefaultData();
    save(fresh);
    return fresh;
  }

  function markCodeUsed(data, mode, codeStr) {
    if (!data.usedCodes[mode]) data.usedCodes[mode] = [];
    if (!data.usedCodes[mode].includes(codeStr)) {
      data.usedCodes[mode].push(codeStr);
      if (data.usedCodes[mode].length > MAX_USED_CODES) {
        data.usedCodes[mode] = data.usedCodes[mode].slice(-MAX_USED_CODES);
      }
    }
    save(data);
  }

  function isCodeUsed(data, mode, codeStr) {
    return Array.isArray(data.usedCodes[mode]) && data.usedCodes[mode].includes(codeStr);
  }

  function recordGameResult(data, record) {
    const {
      mode,
      stage,
      won,
      code,
      attemptsUsed,
      maxAttempts,
      elapsedSec,
      timeLimitSec,
      scoreEarned,
      hintsUsed,
      errorsObserved
    } = record;

    const ms = data.modeStats[mode] || createEmptyModeStat();
    ms.played += 1;
    if (won) {
      ms.wins += 1;
      ms.bestStage = Math.max(ms.bestStage, stage);
    } else {
      ms.losses += 1;
    }
    ms.totalAttempts += attemptsUsed;
    ms.totalTimeSec += elapsedSec;
    ms.hintsUsed += hintsUsed;
    data.modeStats[mode] = ms;

    if (won) {
      data.currentStreak += 1;
      data.bestStreak = Math.max(data.bestStreak, data.currentStreak);
      if (mode === 'boss') data.bossWins += 1;
    } else {
      data.currentStreak = 0;
    }

    if (scoreEarned > data.highScore) {
      data.highScore = scoreEarned;
    }

    // Update error signatures based on actual gameplay telemetry
    if (errorsObserved) {
      Object.keys(errorsObserved).forEach((sig) => {
        if (typeof data.errorSignatures[sig] === 'number') {
          data.errorSignatures[sig] += errorsObserved[sig];
        }
      });
    }
    if (!won && elapsedSec >= timeLimitSec - 1) {
      data.errorSignatures.time_pressure += 2;
    }
    if (hintsUsed >= 2) {
      data.errorSignatures.hint_dependency += 1;
    }

    // Rating adjustment (ELO-inspired adaptive skill rating)
    const speedRatio = Math.max(0, 1 - elapsedSec / Math.max(1, timeLimitSec));
    const attemptEfficiency = Math.max(0, 1 - (attemptsUsed - 1) / Math.max(1, maxAttempts));
    if (won) {
      const gain = Math.round(18 + stage * 4 + speedRatio * 14 + attemptEfficiency * 12 - hintsUsed * 5);
      data.rating = Math.min(2500, data.rating + Math.max(6, gain));
    } else {
      const drop = Math.round(16 + (mode === 'boss' ? 4 : 8));
      data.rating = Math.max(600, data.rating - drop);
    }

    data.recentGames.unshift({
      timestamp: Date.now(),
      mode,
      stage,
      won,
      code,
      attemptsUsed,
      maxAttempts,
      elapsedSec: Math.round(elapsedSec),
      score: scoreEarned
    });
    if (data.recentGames.length > MAX_HISTORY) {
      data.recentGames = data.recentGames.slice(0, MAX_HISTORY);
    }

    save(data);
    return data;
  }

  return {
    load,
    save,
    resetAll,
    markCodeUsed,
    isCodeUsed,
    recordGameResult
  };
})();
