/* ==========================================================================
   CODE BREAKER // Adaptive AI Analytics & Boss Strategy Engine
   ========================================================================== */

window.CodeBreaker = window.CodeBreaker || {};

window.CodeBreaker.AIEngine = (function () {
  const CORE_MODES = ['numeric', 'alpha', 'symbol', 'math'];

  const MODE_META = {
    numeric: {
      id: 'numeric',
      name: '숫자 암호',
      codeName: 'NUMERIC CIPHER',
      icon: '01',
      desc: '4자리 숫자의 합·패리티·위치 비교와 탐침 결과를 분석해 해독합니다.'
    },
    alpha: {
      id: 'alpha',
      name: '문자 암호',
      codeName: 'ALPHA MATRIX',
      icon: 'AZ',
      desc: '허용 알파벳 집합에서 모음/자음, 알파벳 순서, 간격 규칙을 추적합니다.'
    },
    symbol: {
      id: 'symbol',
      name: '기호 암호',
      codeName: 'SYMBOL PROTOCOL',
      icon: '◈★',
      desc: '보안 기호의 가중치, 도형 속성(각진/곡선), 대칭 구조를 해독합니다.'
    },
    math: {
      id: 'math',
      name: '수학 암호',
      codeName: 'MATH SEQUENCE',
      icon: '∑fx',
      desc: '수열 점화식과 4자리 연립 방정식 해시 제약 조건을 풀어냅니다.'
    },
    boss: {
      id: 'boss',
      name: 'AI 보스',
      codeName: 'APEX AI CORE',
      icon: '⚠',
      desc: '플레이어의 오답 패턴과 취약 모드를 분석해 3단계 복합 암호를 생성합니다.'
    }
  };

  const ERROR_LABELS = {
    position_error: '위치 배열 추론 오류 (BALL 다발)',
    value_error: '후보 값 필터링 오류 (MISS 다발)',
    math_logic_error: '수열/연산 규칙 오해석',
    symbol_pattern_error: '기호 속성/가중치 혼동',
    alpha_order_error: '알파벳 순서/간격 오판',
    time_pressure: '시간 압박 구간 판단 저하',
    hint_dependency: '고난이도 추가 힌트 의존'
  };

  function getRankInfo(rating, bossWins) {
    if (rating >= 1650 && bossWins >= 3) {
      return { title: 'APEX BREAKER', tier: 'TIER S', color: 'neon-red' };
    }
    if (rating >= 1450) {
      return { title: 'ROOT PHANTOM', tier: 'TIER A', color: 'neon-green' };
    }
    if (rating >= 1250) {
      return { title: 'GHOST INTRUDER', tier: 'TIER B', color: 'neon-cyan' };
    }
    if (rating >= 1080) {
      return { title: 'CIPHER ANALYST', tier: 'TIER C', color: 'neon-cyan' };
    }
    return { title: 'SCRIPT KIDDIE', tier: 'TIER D', color: 'neon-amber' };
  }

  function computeModeWeakness(data, mode) {
    const stat = data.modeStats[mode];
    if (!stat || stat.played === 0) {
      return {
        mode,
        played: 0,
        winRate: null,
        avgAttempts: 0,
        avgTime: 0,
        weaknessScore: 35, // neutral baseline prior
        label: '데이터 수집 전'
      };
    }

    const winRate = stat.wins / stat.played;
    const avgAttempts = stat.totalAttempts / stat.played;
    const avgTime = stat.totalTimeSec / stat.played;

    // Higher score = weaker performance (0..100)
    const lossPenalty = (1 - winRate) * 58;
    const attemptPenalty = Math.min(24, Math.max(0, (avgAttempts - 1.8) * 6));
    const hintPenalty = Math.min(18, (stat.hintsUsed / stat.played) * 9);
    const weaknessScore = Math.round(Math.min(100, Math.max(5, lossPenalty + attemptPenalty + hintPenalty)));

    let label = '안정적';
    if (weaknessScore >= 65) label = '고위험 취약';
    else if (weaknessScore >= 45) label = '주의 필요';
    else if (weaknessScore <= 22) label = '마스터 수준';

    return {
      mode,
      played: stat.played,
      wins: stat.wins,
      losses: stat.losses,
      winRate: Math.round(winRate * 100),
      avgAttempts: Number(avgAttempts.toFixed(1)),
      avgTime: Math.round(avgTime),
      weaknessScore,
      label
    };
  }

  function getTopErrorSignature(data) {
    const entries = Object.entries(data.errorSignatures || {});
    entries.sort((a, b) => b[1] - a[1]);
    const [topKey, topCount] = entries[0] || ['position_error', 0];
    return {
      key: topKey,
      count: topCount,
      label: ERROR_LABELS[topKey] || topKey
    };
  }

  function getModeRecommendation(data) {
    const analyses = CORE_MODES.map((m) => computeModeWeakness(data, m));
    // Pick unplayed first or highest weakness for training, or balanced recommendation
    const playedAny = analyses.some((a) => a.played > 0);
    if (!playedAny) {
      return {
        recommendedMode: 'numeric',
        weakestMode: 'math',
        secondWeakestMode: 'symbol',
        analyses,
        reason: '초기 침투 세션: 숫자 암호(NUMERIC)로 기본 해독 패턴을 측정하는 것을 권장합니다.'
      };
    }

    const sortedByWeakness = [...analyses].sort((a, b) => b.weaknessScore - a.weaknessScore);
    const weakest = sortedByWeakness[0];
    const secondWeakest = sortedByWeakness[1];

    // Recommend practicing weakest if played >=1, or unplayed mode to broaden AI profile
    const unplayed = analyses.find((a) => a.played === 0);
    const recommended = unplayed || weakest;

    return {
      recommendedMode: recommended.mode,
      weakestMode: weakest.mode,
      secondWeakestMode: secondWeakest.mode,
      analyses,
      reason: unplayed
        ? `미탐색 프로토콜 [${MODE_META[unplayed.mode].name}] 데이터 수집이 필요합니다.`
        : `[${MODE_META[weakest.mode].name}] 취약 지수(${weakest.weaknessScore})가 가장 높습니다. 집중 보완을 권장합니다.`
    };
  }

  function getDifficultyProfile(data, mode, stage) {
    const diffSetting = data.difficultyMode || 'adaptive';
    const stat = data.modeStats[mode] || { played: 0, wins: 0 };
    const winRate = stat.played > 0 ? stat.wins / stat.played : 0.55;

    // Base difficulty from stage (1..N)
    let skillOffset = 0;
    if (diffSetting === 'adaptive') {
      const ratingDelta = (data.rating - 1000) / 220; // -1.8 to +6.8
      const streakBonus = Math.min(1.5, data.currentStreak * 0.25);
      const perfDelta = stat.played >= 2 ? (winRate - 0.5) * 1.4 : 0;
      skillOffset = ratingDelta + streakBonus + perfDelta;
    } else if (diffSetting === 'hardcore') {
      skillOffset = 2.2;
    } else {
      skillOffset = -0.3;
    }

    const rawLevel = Math.round(Math.max(1, Math.min(5, stage + skillOffset * 0.65)));
    const level = mode === 'boss' ? Math.max(3, rawLevel) : rawLevel;

    // Time & Attempts scale cleanly with level and mode
    const baseTimeByMode = {
      numeric: 115,
      alpha: 125,
      symbol: 125,
      math: 140,
      boss: 155
    };
    const baseTime = baseTimeByMode[mode] || 120;
    const timePenalty = (level - 1) * 12 + Math.max(0, stage - 1) * 5;
    const timeLimitSec = Math.max(65, baseTime - timePenalty);

    const maxAttempts = level >= 4 ? 6 : level >= 2 ? 7 : 8;
    const allowRepeats = level >= 4 || stage >= 4;
    const initialClueRichness = level >= 4 ? 'minimal' : level >= 2 ? 'balanced' : 'guided';
    const scoreMultiplier = Number((1 + (level - 1) * 0.25 + (stage - 1) * 0.15).toFixed(2));

    return {
      level,
      diffSetting,
      timeLimitSec,
      maxAttempts,
      allowRepeats,
      initialClueRichness,
      scoreMultiplier,
      threatLabel:
        level >= 5 ? 'CRITICAL // OMEGA' :
        level >= 4 ? 'HIGH // HARDENED' :
        level >= 3 ? 'ELEVATED // ACTIVE' :
        level >= 2 ? 'MODERATE // GUARDED' : 'STANDARD // ENTRY'
    };
  }

  function analyzeAttemptError(mode, guessResult, remainingRatio) {
    const observed = {};
    const { strikes, balls } = guessResult;

    if (balls >= 2 && strikes === 0) {
      observed.position_error = 2;
    } else if (balls >= 1 && strikes <= 1) {
      observed.position_error = 1;
    }

    if (strikes + balls <= 1) {
      observed.value_error = 1;
    }

    if (mode === 'math') observed.math_logic_error = 1;
    if (mode === 'symbol') observed.symbol_pattern_error = 1;
    if (mode === 'alpha') observed.alpha_order_error = 1;
    if (remainingRatio < 0.28) observed.time_pressure = 1;

    return observed;
  }

  function buildBossStrategy(data) {
    const rec = getModeRecommendation(data);
    const topErr = getTopErrorSignature(data);
    const totalPlayed = CORE_MODES.reduce((acc, m) => acc + (data.modeStats[m]?.played || 0), 0);

    const primaryTarget = rec.weakestMode;
    const secondaryTarget = rec.secondWeakestMode;

    const primaryMeta = MODE_META[primaryTarget];
    const secondaryMeta = MODE_META[secondaryTarget];

    let countermeasure = '표준 다중 방화벽 가동';
    if (topErr.key === 'position_error') {
      countermeasure = '위치 치환 함정 강화 (순서·대칭 제약 우선 배치)';
    } else if (topErr.key === 'value_error') {
      countermeasure = '후보군 교란 프로토콜 (탐침 힌트 축소 및 복합 규칙)';
    } else if (topErr.key === 'math_logic_error') {
      countermeasure = '고차 수열·모듈러 해시 방정식 투입';
    } else if (topErr.key === 'symbol_pattern_error') {
      countermeasure = '기호 가중치 역산 및 복합 도형 제약 투입';
    } else if (topErr.key === 'time_pressure') {
      countermeasure = '고속 카운트다운 압박 방어벽 전개';
    }

    const analysisBasis = totalPlayed > 0
      ? `누적 ${totalPlayed}회 침투 기록 분석 완료: 최다 취약 모드 [${primaryMeta.name}], 차순위 [${secondaryMeta.name}], 주요 오류 [${topErr.label}]`
      : '사전 침투 기록 부족: 기본 고위험 프로파일(수학·기호 복합 코어)을 기준으로 보스 방어벽을 구성했습니다.';

    return {
      phases: [
        {
          phase: 1,
          targetMode: primaryTarget,
          title: `NODE 1 // 취약점 표적: ${primaryMeta.name}`,
          directive: `AI 분석 결과 가장 취약한 [${primaryMeta.name}] 보안 코어를 강화 배치했습니다.`
        },
        {
          phase: 2,
          targetMode: secondaryTarget,
          title: `NODE 2 // 복합 압박: ${secondaryMeta.name}`,
          directive: `2차 방어선 [${secondaryMeta.name}] + 대응책: ${countermeasure}`
        },
        {
          phase: 3,
          targetMode: 'hybrid',
          title: 'NODE 3 // OMEGA HYBRID CORE',
          directive: `최종 코어: 기호 가중치 + 수학 방정식 + 위치 탐침 규칙이 결합된 융합 암호입니다.`
        }
      ],
      primaryTarget,
      secondaryTarget,
      topError: topErr,
      countermeasure,
      analysisBasis
    };
  }

  function buildPostMortem(data, sessionResult) {
    const { won, mode, attemptsUsed, maxAttempts, elapsedSec, timeLimitSec, errorsObserved } = sessionResult;
    const topErr = getTopErrorSignature(data);

    if (won) {
      const speedPct = Math.round((1 - elapsedSec / Math.max(1, timeLimitSec)) * 100);
      return `AI 평가: ${attemptsUsed}/${maxAttempts}회 시도, 잔여 시간 ${Math.max(0, speedPct)}%로 해독 완료. ` +
        (attemptsUsed <= 2
          ? '논리 추론 정밀도가 매우 높아 다음 침투 시 보안 난이도가 상향 조정됩니다.'
          : `주요 주의 패턴은 [${topErr.label}]입니다.`);
    }

    if (elapsedSec >= timeLimitSec - 1) {
      return `AI 진단: 제한 시간(${timeLimitSec}초) 초과로 차단되었습니다. 초반 규칙 교차 검증 속도를 높이고 탐침 횟수를 줄여야 합니다.`;
    }
    if ((errorsObserved?.position_error || 0) >= 2) {
      return 'AI 진단: 올바른 구성 요소를 찾고도 위치(STRIKE) 확정 단계에서 오류가 반복되었습니다. 자리 비교 조건을 먼저 고정하세요.';
    }
    return `AI 진단: [${MODE_META[mode]?.name || mode}] 제약 해석 실패. 누적 취약 패턴(${topErr.label})을 반영해 난이도 밸런스를 재조정했습니다.`;
  }

  return {
    CORE_MODES,
    MODE_META,
    ERROR_LABELS,
    getRankInfo,
    computeModeWeakness,
    getTopErrorSignature,
    getModeRecommendation,
    getDifficultyProfile,
    analyzeAttemptError,
    buildBossStrategy,
    buildPostMortem
  };
})();
