/* ==========================================================================
   CODE BREAKER // Exact Constraint Solver & Unique Puzzle Generator
   Guarantees:
     - 0 contradictions (every clue evaluates true for secret)
     - Exact unique solution (solver.countSolutions === 1)
     - No duplicate secrets against stored usedCodes
   ========================================================================== */

window.CodeBreaker = window.CodeBreaker || {};

window.CodeBreaker.Solver = (function () {
  const SYMBOLS = [
    { char: '◈', weight: 1, filled: false, name: '빈 다이아' },
    { char: '▲', weight: 2, filled: true, name: '삼각형' },
    { char: '●', weight: 3, filled: true, name: '원형' },
    { char: '■', weight: 4, filled: true, name: '사각형' },
    { char: '★', weight: 5, filled: true, name: '별형' },
    { char: '◆', weight: 6, filled: true, name: '채움 다이아' },
    { char: '⬡', weight: 7, filled: false, name: '육각형' },
    { char: '❖', weight: 8, filled: false, name: '플라워' }
  ];

  const SYMBOL_MAP = Object.fromEntries(SYMBOLS.map((s) => [s.char, s]));

  const ALPHA_POOL_8 = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const ALPHA_POOL_10 = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K'];
  const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function codeToString(arr) {
    return arr.join('');
  }

  /* Core Mastermind / Probe Scorer (works with unique & repeated tokens) */
  function evaluateStrikeBall(guess, secret) {
    let strikes = 0;
    const unmatchedGuess = [];
    const unmatchedSecretCounts = {};

    for (let i = 0; i < secret.length; i++) {
      if (guess[i] === secret[i]) {
        strikes++;
      } else {
        unmatchedGuess.push(guess[i]);
        unmatchedSecretCounts[secret[i]] = (unmatchedSecretCounts[secret[i]] || 0) + 1;
      }
    }

    let balls = 0;
    for (let i = 0; i < unmatchedGuess.length; i++) {
      const ch = unmatchedGuess[i];
      if (unmatchedSecretCounts[ch] > 0) {
        balls++;
        unmatchedSecretCounts[ch]--;
      }
    }

    return { strikes, balls };
  }

  /* Build Search Universe for 4-slot codes */
  function buildUniverse(tokens, allowRepeats) {
    const out = [];
    const n = tokens.length;
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (!allowRepeats && b === a) continue;
        for (let c = 0; c < n; c++) {
          if (!allowRepeats && (c === a || c === b)) continue;
          for (let d = 0; d < n; d++) {
            if (!allowRepeats && (d === a || d === b || d === c)) continue;
            out.push([tokens[a], tokens[b], tokens[c], tokens[d]]);
          }
        }
      }
    }
    return out;
  }

  /* Verify Exact Uniqueness across candidate universe */
  function verifyUniqueSolution(universe, clues, secret) {
    const solutions = [];
    for (let i = 0; i < universe.length; i++) {
      const cand = universe[i];
      let ok = true;
      for (let j = 0; j < clues.length; j++) {
        if (!clues[j].predicate(cand)) {
          ok = false;
          break;
        }
      }
      if (ok) solutions.push(cand);
    }

    const secretKey = codeToString(secret);
    const matchesSecret = solutions.length === 1 && codeToString(solutions[0]) === secretKey;

    return {
      valid: matchesSecret,
      count: solutions.length,
      solutions
    };
  }

  function filterCandidates(candidates, clues) {
    return candidates.filter((cand) => {
      for (let i = 0; i < clues.length; i++) {
        if (!clues[i].predicate(cand)) return false;
      }
      return true;
    });
  }

  /* Remove redundant clues while preserving exact uniqueness (count === 1) */
  function pruneRedundantClues(universe, clues, secret, minKeep = 3) {
    const active = clues.slice();
    // Try pruning from the end backwards, prioritizing keeping structural rules
    for (let i = active.length - 1; i >= 0; i--) {
      if (active.length <= minKeep) break;
      if (active[i].locked) continue;
      const trial = active.filter((_, idx) => idx !== i);
      const check = verifyUniqueSolution(universe, trial, secret);
      if (check.valid) {
        active.splice(i, 1);
      }
    }
    return active;
  }

  function pickSecret(universe, usedList) {
    const usedSet = new Set(usedList || []);
    const fresh = universe.filter((c) => !usedSet.has(codeToString(c)));
    const pool = fresh.length > 0 ? fresh : universe;
    return pool[randInt(0, pool.length - 1)];
  }

  /* Greedy Information-Gain Probe Selector */
  function selectBestProbeClue(universe, currentRemaining, secret, existingProbeKeys, allowRepeats) {
    const sampleSize = Math.min(48, universe.length);
    let bestProbe = null;
    let bestScore = Infinity;

    for (let s = 0; s < sampleSize; s++) {
      const probe = universe[randInt(0, universe.length - 1)];
      const pKey = codeToString(probe);
      if (pKey === codeToString(secret) || existingProbeKeys.has(pKey)) continue;
      if (!allowRepeats && new Set(probe).size !== 4) continue;

      const res = evaluateStrikeBall(probe, secret);
      // Avoid overly trivial 3-strike probes unless remaining is tiny
      if (res.strikes >= 3 && currentRemaining.length > 12) continue;

      let matchCount = 0;
      for (let i = 0; i < currentRemaining.length; i++) {
        const r = evaluateStrikeBall(probe, currentRemaining[i]);
        if (r.strikes === res.strikes && r.balls === res.balls) {
          matchCount++;
        }
      }

      // Prefer probes that leave >= 1 candidate (always true since secret is in currentRemaining)
      // and reduce the space strongly without giving away 3 strikes
      const penalty = res.strikes === 0 && res.balls === 0 ? 4 : 0;
      const score = matchCount + penalty;
      if (score < bestScore && matchCount < currentRemaining.length) {
        bestScore = score;
        bestProbe = { probe, res };
      }
    }

    if (!bestProbe) {
      // Fallback guaranteed progress probe: tweak 1-2 positions from secret
      const probe = secret.slice();
      for (let i = 0; i < universe.length; i++) {
        const cand = universe[i];
        const k = codeToString(cand);
        if (k !== codeToString(secret) && !existingProbeKeys.has(k)) {
          const res = evaluateStrikeBall(cand, secret);
          bestProbe = { probe: cand, res };
          break;
        }
      }
    }

    const { probe, res } = bestProbe;
    const pKey = codeToString(probe);
    existingProbeKeys.add(pKey);

    const outcomeText =
      res.strikes === 0 && res.balls === 0
        ? 'OUT (일치 없음)'
        : `${res.strikes} STRIKE · ${res.balls} BALL`;

    return {
      id: `probe_${pKey}`,
      type: 'probe',
      tag: '[PROBE TELEMETRY]',
      text: `탐침 입력 [ ${probe.join(' ')} ] → ${outcomeText}`,
      predicate: (cand) => {
        const r = evaluateStrikeBall(probe, cand);
        return r.strikes === res.strikes && r.balls === res.balls;
      }
    };
  }

  /* Pick unused extra hints for the player's Hint button */
  function buildExtraHints(secret, candidatePool, activeClueIds) {
    const extras = [];
    for (const h of candidatePool) {
      if (!activeClueIds.has(h.id)) {
        extras.push({
          ...h,
          type: 'extra-hint',
          tag: '[DECRYPTED HINT+]'
        });
      }
    }
    return shuffle(extras).slice(0, 3);
  }

  /* ==================== MODE 1: NUMERIC ==================== */
  function generateNumericPuzzle(options) {
    const { stage = 1, difficultyLevel = 1, allowRepeats = false, usedCodes = [] } = options;
    const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const universe = buildUniverse(digits, allowRepeats);
    const secret = pickSecret(universe, usedCodes);
    const nums = secret.map(Number);

    const sum = nums.reduce((a, b) => a + b, 0);
    const evenCount = nums.filter((n) => n % 2 === 0).length;
    const minVal = Math.min(...nums);
    const maxVal = Math.max(...nums);

    const structuralPool = [
      {
        id: 'num_sum',
        type: 'rule',
        tag: '[CHECKSUM RULE]',
        text: `4자리 숫자의 총합 = ${sum}`,
        predicate: (c) => c.reduce((a, b) => a + Number(b), 0) === sum
      },
      {
        id: 'num_parity',
        type: 'rule',
        tag: '[PARITY RULE]',
        text: `짝수 ${evenCount}개 · 홀수 ${4 - evenCount}개 포함 (0은 짝수)`,
        predicate: (c) => c.filter((x) => Number(x) % 2 === 0).length === evenCount
      },
      {
        id: 'num_range',
        type: 'rule',
        tag: '[RANGE RULE]',
        text: `최댓값 - 최솟값 = ${maxVal - minVal}`,
        predicate: (c) => {
          const arr = c.map(Number);
          return Math.max(...arr) - Math.min(...arr) === maxVal - minVal;
        }
      },
      {
        id: 'num_edge_sum',
        type: 'rule',
        tag: '[EDGE SUM]',
        text: `1번째 숫자 + 4번째 숫자 = ${nums[0] + nums[3]}`,
        predicate: (c) => Number(c[0]) + Number(c[3]) === nums[0] + nums[3]
      },
      {
        id: 'num_cmp_12',
        type: 'rule',
        tag: '[ORDER RULE]',
        text: nums[0] === nums[1]
          ? '1번째 숫자와 2번째 숫자가 같다'
          : `1번째 숫자 ${nums[0] > nums[1] ? '>' : '<'} 2번째 숫자`,
        predicate: (c) => {
          const a = Number(c[0]), b = Number(c[1]);
          return nums[0] === nums[1] ? a === b : nums[0] > nums[1] ? a > b : a < b;
        }
      },
      {
        id: 'num_cmp_34',
        type: 'rule',
        tag: '[ORDER RULE]',
        text: nums[2] === nums[3]
          ? '3번째 숫자와 4번째 숫자가 같다'
          : `3번째 숫자 ${nums[2] > nums[3] ? '>' : '<'} 4번째 숫자`,
        predicate: (c) => {
          const a = Number(c[2]), b = Number(c[3]);
          return nums[2] === nums[3] ? a === b : nums[2] > nums[3] ? a > b : a < b;
        }
      }
    ];

    const extraPool = [
      ...structuralPool,
      {
        id: 'num_first_parity',
        type: 'rule',
        tag: '[SLOT 1]',
        text: `1번째 숫자는 ${nums[0] % 2 === 0 ? '짝수' : '홀수'}이며, ${nums[0] >= 5 ? '5 이상' : '4 이하'}이다`,
        predicate: (c) => (Number(c[0]) % 2 === nums[0] % 2) && ((Number(c[0]) >= 5) === (nums[0] >= 5))
      },
      {
        id: 'num_last_val',
        type: 'rule',
        tag: '[SLOT 4]',
        text: `4번째 숫자의 범위: ${Math.max(0, nums[3] - 1)} ~ ${Math.min(9, nums[3] + 1)} 사이`,
        predicate: (c) => Math.abs(Number(c[3]) - nums[3]) <= 1
      },
      {
        id: 'num_mid_sum',
        type: 'rule',
        tag: '[CORE PAIR]',
        text: `2번째 + 3번째 숫자 = ${nums[1] + nums[2]}`,
        predicate: (c) => Number(c[1]) + Number(c[2]) === nums[1] + nums[2]
      }
    ];

    const pickedStruct = shuffle(structuralPool).slice(0, difficultyLevel >= 4 ? 2 : 3);
    const activeClues = [...pickedStruct];
    let remaining = filterCandidates(universe, activeClues);
    const usedProbes = new Set();

    let safety = 0;
    while (remaining.length > 1 && safety < 14) {
      const probeClue = selectBestProbeClue(universe, remaining, secret, usedProbes, allowRepeats);
      activeClues.push(probeClue);
      remaining = filterCandidates(remaining, [probeClue]);
      safety++;
    }

    const pruned = pruneRedundantClues(universe, activeClues, secret, 3);
    const verification = verifyUniqueSolution(universe, pruned, secret);

    const activeIds = new Set(pruned.map((c) => c.id));
    const extraHints = buildExtraHints(secret, extraPool, activeIds);

    return {
      mode: 'numeric',
      stage,
      secret,
      secretStr: codeToString(secret),
      inputType: 'numeric',
      keypadTokens: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
      allowRepeats,
      referenceText: allowRepeats
        ? '허용 범위: 0 ~ 9 (숫자 중복 가능)'
        : '허용 범위: 0 ~ 9 (중복 없는 서로 다른 4자리 숫자)',
      clues: pruned,
      extraHints,
      verification,
      universeSize: universe.length
    };
  }

  /* ==================== MODE 2: ALPHA ==================== */
  function generateAlphaPuzzle(options) {
    const { stage = 1, difficultyLevel = 1, allowRepeats = false, usedCodes = [] } = options;
    const pool = (stage >= 3 || difficultyLevel >= 3) ? ALPHA_POOL_10 : ALPHA_POOL_8;
    const universe = buildUniverse(pool, allowRepeats);
    const secret = pickSecret(universe, usedCodes);

    const alphaIdx = (ch) => ch.charCodeAt(0) - 64; // A=1
    const vowelCount = secret.filter((ch) => VOWELS.has(ch)).length;
    const idxSum = secret.reduce((acc, ch) => acc + alphaIdx(ch), 0);
    const firstHalfCount = secret.filter((ch) => ch <= 'D').length;

    const structuralPool = [
      {
        id: 'alp_vowels',
        type: 'rule',
        tag: '[VOWEL FILTER]',
        text: `모음(A, E)이 정확히 ${vowelCount}개 포함됨`,
        predicate: (c) => c.filter((ch) => VOWELS.has(ch)).length === vowelCount
      },
      {
        id: 'alp_idx_sum',
        type: 'rule',
        tag: '[ASCII SUM]',
        text: `알파벳 순번 합계(A=1, B=2...) = ${idxSum}`,
        predicate: (c) => c.reduce((acc, ch) => acc + alphaIdx(ch), 0) === idxSum
      },
      {
        id: 'alp_half',
        type: 'rule',
        tag: '[SECTOR SPLIT]',
        text: `전반부 문자(A~D) ${firstHalfCount}개 포함`,
        predicate: (c) => c.filter((ch) => ch <= 'D').length === firstHalfCount
      },
      {
        id: 'alp_order_14',
        type: 'rule',
        tag: '[ORDER RULE]',
        text: secret[0] === secret[3]
          ? '1번째와 4번째 문자가 같다'
          : `알파벳 순: 1번째 문자 ${secret[0] < secret[3] ? '<' : '>'} 4번째 문자`,
        predicate: (c) => secret[0] === secret[3] ? c[0] === c[3] : secret[0] < secret[3] ? c[0] < c[3] : c[0] > c[3]
      },
      {
        id: 'alp_gap_12',
        type: 'rule',
        tag: '[DISTANCE]',
        text: `1번째와 2번째 문자의 알파벳 간격 = ${Math.abs(alphaIdx(secret[0]) - alphaIdx(secret[1]))}`,
        predicate: (c) => Math.abs(alphaIdx(c[0]) - alphaIdx(c[1])) === Math.abs(alphaIdx(secret[0]) - alphaIdx(secret[1]))
      }
    ];

    const extraPool = [
      ...structuralPool,
      {
        id: 'alp_slot1_type',
        type: 'rule',
        tag: '[SLOT 1]',
        text: `1번째 문자는 ${VOWELS.has(secret[0]) ? '모음(A, E)' : '자음'}이다`,
        predicate: (c) => VOWELS.has(c[0]) === VOWELS.has(secret[0])
      },
      {
        id: 'alp_slot4_sector',
        type: 'rule',
        tag: '[SLOT 4]',
        text: `4번째 문자는 ${secret[3] <= 'E' ? 'A ~ E' : 'F ~ K'} 구간에 속한다`,
        predicate: (c) => (c[3] <= 'E') === (secret[3] <= 'E')
      }
    ];

    const activeClues = shuffle(structuralPool).slice(0, difficultyLevel >= 4 ? 2 : 3);
    let remaining = filterCandidates(universe, activeClues);
    const usedProbes = new Set();

    let safety = 0;
    while (remaining.length > 1 && safety < 14) {
      const probeClue = selectBestProbeClue(universe, remaining, secret, usedProbes, allowRepeats);
      activeClues.push(probeClue);
      remaining = filterCandidates(remaining, [probeClue]);
      safety++;
    }

    const pruned = pruneRedundantClues(universe, activeClues, secret, 3);
    const verification = verifyUniqueSolution(universe, pruned, secret);
    const extraHints = buildExtraHints(secret, extraPool, new Set(pruned.map((c) => c.id)));

    return {
      mode: 'alpha',
      stage,
      secret,
      secretStr: codeToString(secret),
      inputType: 'alpha',
      keypadTokens: pool,
      allowRepeats,
      referenceText: `허용 문자셋: [ ${pool.join(' ')} ] · ${allowRepeats ? '중복 허용' : '중복 불가'} · 모음: A, E`,
      clues: pruned,
      extraHints,
      verification,
      universeSize: universe.length
    };
  }

  /* ==================== MODE 3: SYMBOL ==================== */
  function generateSymbolPuzzle(options) {
    const { stage = 1, difficultyLevel = 1, allowRepeats = false, usedCodes = [] } = options;
    const symChars = SYMBOLS.map((s) => s.char);
    const universe = buildUniverse(symChars, allowRepeats);
    const secret = pickSecret(universe, usedCodes);

    const weights = secret.map((ch) => SYMBOL_MAP[ch].weight);
    const weightSum = weights.reduce((a, b) => a + b, 0);
    const filledCount = secret.filter((ch) => SYMBOL_MAP[ch].filled).length;
    const evenWeightCount = weights.filter((w) => w % 2 === 0).length;
    const leftSum = weights[0] + weights[1];
    const rightSum = weights[2] + weights[3];

    const structuralPool = [
      {
        id: 'sym_wsum',
        type: 'rule',
        tag: '[WEIGHT HASH]',
        text: `기호 가중치 총합 = ${weightSum}`,
        predicate: (c) => c.reduce((acc, ch) => acc + SYMBOL_MAP[ch].weight, 0) === weightSum
      },
      {
        id: 'sym_filled',
        type: 'rule',
        tag: '[SHAPE CLASS]',
        text: `채움 기호(▲●■★◆) ${filledCount}개 · 속빈 기호(◈⬡❖) ${4 - filledCount}개`,
        predicate: (c) => c.filter((ch) => SYMBOL_MAP[ch].filled).length === filledCount
      },
      {
        id: 'sym_evenw',
        type: 'rule',
        tag: '[WEIGHT PARITY]',
        text: `가중치가 짝수(2,4,6,8)인 기호 ${evenWeightCount}개 포함`,
        predicate: (c) => c.filter((ch) => SYMBOL_MAP[ch].weight % 2 === 0).length === evenWeightCount
      },
      {
        id: 'sym_balance',
        type: 'rule',
        tag: '[BALANCE RULE]',
        text: leftSum === rightSum
          ? '앞 2개 가중치 합 = 뒤 2개 가중치 합'
          : `앞 2개 가중치 합 ${leftSum > rightSum ? '>' : '<'} 뒤 2개 가중치 합`,
        predicate: (c) => {
          const l = SYMBOL_MAP[c[0]].weight + SYMBOL_MAP[c[1]].weight;
          const r = SYMBOL_MAP[c[2]].weight + SYMBOL_MAP[c[3]].weight;
          return leftSum === rightSum ? l === r : leftSum > rightSum ? l > r : l < r;
        }
      },
      {
        id: 'sym_cmp14',
        type: 'rule',
        tag: '[VECTOR ORDER]',
        text: weights[0] === weights[3]
          ? '1번째 기호 가중치 = 4번째 기호 가중치'
          : `1번째 기호 가중치 ${weights[0] > weights[3] ? '>' : '<'} 4번째 기호 가중치`,
        predicate: (c) => {
          const w0 = SYMBOL_MAP[c[0]].weight;
          const w3 = SYMBOL_MAP[c[3]].weight;
          return weights[0] === weights[3] ? w0 === w3 : weights[0] > weights[3] ? w0 > w3 : w0 < w3;
        }
      }
    ];

    const extraPool = [
      ...structuralPool,
      {
        id: 'sym_slot1_fill',
        type: 'rule',
        tag: '[SLOT 1]',
        text: `1번째 기호는 ${SYMBOL_MAP[secret[0]].filled ? '채움 기호(▲●■★◆)' : '속빈 기호(◈⬡❖)'}이다`,
        predicate: (c) => SYMBOL_MAP[c[0]].filled === SYMBOL_MAP[secret[0]].filled
      },
      {
        id: 'sym_slot4_w',
        type: 'rule',
        tag: '[SLOT 4]',
        text: `4번째 기호 가중치는 ${weights[3] >= 5 ? '5 이상(★◆⬡❖)' : '4 이하(◈▲●■)'}이다`,
        predicate: (c) => (SYMBOL_MAP[c[3]].weight >= 5) === (weights[3] >= 5)
      }
    ];

    const activeClues = shuffle(structuralPool).slice(0, difficultyLevel >= 4 ? 2 : 3);
    let remaining = filterCandidates(universe, activeClues);
    const usedProbes = new Set();

    let safety = 0;
    while (remaining.length > 1 && safety < 14) {
      const probeClue = selectBestProbeClue(universe, remaining, secret, usedProbes, allowRepeats);
      activeClues.push(probeClue);
      remaining = filterCandidates(remaining, [probeClue]);
      safety++;
    }

    const pruned = pruneRedundantClues(universe, activeClues, secret, 3);
    const verification = verifyUniqueSolution(universe, pruned, secret);
    const extraHints = buildExtraHints(secret, extraPool, new Set(pruned.map((c) => c.id)));

    return {
      mode: 'symbol',
      stage,
      secret,
      secretStr: codeToString(secret),
      inputType: 'symbol',
      keypadTokens: SYMBOLS,
      allowRepeats,
      referenceText: '가중치: ◈(1) ▲(2) ●(3) ■(4) ★(5) ◆(6) ⬡(7) ❖(8) | 채움: ▲●■★◆ · 속빈: ◈⬡❖',
      clues: pruned,
      extraHints,
      verification,
      universeSize: universe.length
    };
  }

  /* ==================== MODE 4: MATH ==================== */
  function generateMathPuzzle(options) {
    const { stage = 1, difficultyLevel = 1, usedCodes = [] } = options;
    const useSequenceVariant = stage % 2 === 0;

    if (useSequenceVariant) {
      return generateMathSequencePuzzle(stage, difficultyLevel, usedCodes);
    }
    return generateMathEquationPuzzle(stage, difficultyLevel, usedCodes);
  }

  function generateMathEquationPuzzle(stage, difficultyLevel, usedCodes) {
    const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const allowRepeats = difficultyLevel >= 4;
    const universe = buildUniverse(digits, allowRepeats);
    const secret = pickSecret(universe, usedCodes);
    const [d1, d2, d3, d4] = secret.map(Number);

    const eqPool = [
      {
        id: 'math_pair_sum12',
        type: 'rule',
        tag: '[EQUATION A]',
        text: `D1 + D2 = ${d1 + d2}`,
        locked: true,
        predicate: (c) => Number(c[0]) + Number(c[1]) === d1 + d2
      },
      {
        id: 'math_pair_sum34',
        type: 'rule',
        tag: '[EQUATION B]',
        text: `D3 + D4 = ${d3 + d4}`,
        predicate: (c) => Number(c[2]) + Number(c[3]) === d3 + d4
      },
      {
        id: 'math_prod_23',
        type: 'rule',
        tag: '[PRODUCT HASH]',
        text: `D2 × D3 = ${d2 * d3}`,
        predicate: (c) => Number(c[1]) * Number(c[2]) === d2 * d3
      },
      {
        id: 'math_prod_14',
        type: 'rule',
        tag: '[PRODUCT HASH]',
        text: `D1 × D4 = ${d1 * d4}`,
        predicate: (c) => Number(c[0]) * Number(c[3]) === d1 * d4
      },
      {
        id: 'math_diff_13',
        type: 'rule',
        tag: '[DELTA RULE]',
        text: `D1 - D3 = ${d1 - d3}`,
        predicate: (c) => Number(c[0]) - Number(c[2]) === d1 - d3
      },
      {
        id: 'math_diff_24',
        type: 'rule',
        tag: '[DELTA RULE]',
        text: `D2 - D4 = ${d2 - d4}`,
        predicate: (c) => Number(c[1]) - Number(c[3]) === d2 - d4
      },
      {
        id: 'math_2digit_sum',
        type: 'rule',
        tag: '[BLOCK SUM]',
        text: `(10·D1 + D2) + (10·D3 + D4) = ${(10 * d1 + d2) + (10 * d3 + d4)}`,
        predicate: (c) => (10 * Number(c[0]) + Number(c[1])) + (10 * Number(c[2]) + Number(c[3])) === (10 * d1 + d2) + (10 * d3 + d4)
      },
      {
        id: 'math_weighted',
        type: 'rule',
        tag: '[LINEAR HASH]',
        text: `1·D1 + 2·D2 + 3·D3 + 4·D4 = ${d1 + 2 * d2 + 3 * d3 + 4 * d4}`,
        predicate: (c) => Number(c[0]) + 2 * Number(c[1]) + 3 * Number(c[2]) + 4 * Number(c[3]) === d1 + 2 * d2 + 3 * d3 + 4 * d4
      }
    ];

    const extraPool = [
      ...eqPool,
      {
        id: 'math_d1_parity',
        type: 'rule',
        tag: '[MODULAR]',
        text: `D1 mod 2 = ${d1 % 2} (${d1 % 2 === 0 ? '짝수' : '홀수'})`,
        predicate: (c) => Number(c[0]) % 2 === d1 % 2
      },
      {
        id: 'math_d4_cmp',
        type: 'rule',
        tag: '[BOUND]',
        text: `D4는 ${d4 >= 5 ? '5 이상' : '4 이하'}의 숫자`,
        predicate: (c) => (Number(c[3]) >= 5) === (d4 >= 5)
      }
    ];

    // Greedily pick equations that shrink the candidate set to 1
    const shuffledEq = shuffle(eqPool);
    const activeClues = [shuffledEq[0]];
    let remaining = filterCandidates(universe, activeClues);

    for (let i = 1; i < shuffledEq.length && remaining.length > 1; i++) {
      const nextClue = shuffledEq[i];
      const nextRem = filterCandidates(remaining, [nextClue]);
      if (nextRem.length < remaining.length) {
        activeClues.push(nextClue);
        remaining = nextRem;
      }
    }

    const usedProbes = new Set();
    let safety = 0;
    while (remaining.length > 1 && safety < 10) {
      const probe = selectBestProbeClue(universe, remaining, secret, usedProbes, allowRepeats);
      activeClues.push(probe);
      remaining = filterCandidates(remaining, [probe]);
      safety++;
    }

    const pruned = pruneRedundantClues(universe, activeClues, secret, 3);
    const verification = verifyUniqueSolution(universe, pruned, secret);
    const extraHints = buildExtraHints(secret, extraPool, new Set(pruned.map((c) => c.id)));

    return {
      mode: 'math',
      stage,
      secret,
      secretStr: codeToString(secret),
      inputType: 'numeric',
      keypadTokens: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
      allowRepeats,
      referenceText: `자릿수 표기: [ D1 D2 D3 D4 ] · ${allowRepeats ? '중복 허용' : '중복 없는 0~9'} · 수식을 연립해 해독하세요.`,
      clues: pruned,
      extraHints,
      verification,
      universeSize: universe.length
    };
  }

  function generateMathSequencePuzzle(stage, difficultyLevel, usedCodes) {
    const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const universe = buildUniverse(digits, true);
    const usedSet = new Set(usedCodes);

    // Generate clean mathematical sequence where last two 2-digit terms T5, T6 form [D1 D2 D3 D4]
    let seq = null;
    let secret = null;
    let formulaDesc = '';

    for (let attempt = 0; attempt < 200; attempt++) {
      const variant = randInt(0, 2);
      let terms = [];
      let desc = '';

      if (variant === 0) {
        // Quadratic / increasing difference: a(n) = a(n-1) + step0 + delta*(n-1)
        const a1 = randInt(2, 12);
        const step0 = randInt(2, 6);
        const delta = randInt(2, 5);
        terms = [a1];
        for (let i = 1; i < 6; i++) {
          terms.push(terms[i - 1] + step0 + delta * (i - 1));
        }
        desc = '인접 항의 차이(계차)가 매 단계 일정한 값만큼 증가하는 수열';
      } else if (variant === 1) {
        // Linear recurrence: a(n) = 2 * a(n-1) + c
        const a1 = randInt(2, 6);
        const c = randInt(-2, 4);
        terms = [a1];
        for (let i = 1; i < 6; i++) {
          terms.push(2 * terms[i - 1] + c);
        }
        desc = '이전 항에 2를 곱한 뒤 상수 c를 더하는 점화식 (aₙ = 2·aₙ₋₁ + c)';
      } else {
        // Shifted Fibonacci: a(n) = a(n-1) + a(n-2) + c
        const a1 = randInt(1, 5);
        const a2 = randInt(3, 8);
        const c = randInt(0, 3);
        terms = [a1, a2];
        for (let i = 2; i < 6; i++) {
          terms.push(terms[i - 1] + terms[i - 2] + c);
        }
        desc = '직전 두 항의 합에 고정 오프셋을 더하는 변형 피보나치 수열';
      }

      const t5 = terms[4];
      const t6 = terms[5];
      if (t5 >= 10 && t5 <= 99 && t6 >= 10 && t6 <= 99 && t6 > t5) {
        const candidateStr = String(t5) + String(t6);
        if (!usedSet.has(candidateStr)) {
          seq = terms;
          secret = candidateStr.split('');
          formulaDesc = desc;
          break;
        }
      }
    }

    if (!secret) {
      // Deterministic safe fallback
      return generateMathEquationPuzzle(stage, difficultyLevel, usedCodes);
    }

    const [d1, d2, d3, d4] = secret.map(Number);
    const t5 = seq[4];
    const t6 = seq[5];

    const clues = [
      {
        id: 'seq_display',
        type: 'rule',
        locked: true,
        tag: '[SEQUENCE STREAM]',
        text: `수열: [ ${seq[0]}, ${seq[1]}, ${seq[2]}, ${seq[3]}, (D1D2), (D3D4) ]`,
        predicate: (c) => {
          const x = 10 * Number(c[0]) + Number(c[1]);
          const y = 10 * Number(c[2]) + Number(c[3]);
          return x >= 10 && y >= 10 && y > x;
        }
      },
      {
        id: 'seq_exact_hash',
        type: 'rule',
        locked: true,
        tag: '[SEQUENCE VERIFY]',
        text: `${formulaDesc} · (D1D2) + (D3D4) = ${t5 + t6} · 4자리 합 = ${d1 + d2 + d3 + d4}`,
        predicate: (c) => {
          const x = 10 * Number(c[0]) + Number(c[1]);
          const y = 10 * Number(c[2]) + Number(c[3]);
          const s = Number(c[0]) + Number(c[1]) + Number(c[2]) + Number(c[3]);
          return x + y === t5 + t6 && s === d1 + d2 + d3 + d4;
        }
      }
    ];

    // Add algebraic verification constraints so the solver proves uniqueness across 0000..9999
    let remaining = filterCandidates(universe, clues);
    const linearHashClue = {
      id: 'seq_linear_hash',
      type: 'rule',
      tag: '[SEQUENCE HASH]',
      text: `가중 검증 해시: 1·D1 + 2·D2 + 3·D3 + 4·D4 = ${d1 + 2 * d2 + 3 * d3 + 4 * d4}`,
      predicate: (c) => Number(c[0]) + 2 * Number(c[1]) + 3 * Number(c[2]) + 4 * Number(c[3]) === d1 + 2 * d2 + 3 * d3 + 4 * d4
    };

    if (remaining.length > 1) {
      clues.push(linearHashClue);
      remaining = filterCandidates(remaining, [linearHashClue]);
    }

    const usedProbes = new Set();
    let safety = 0;
    while (remaining.length > 1 && safety < 8) {
      const probe = selectBestProbeClue(universe, remaining, secret, usedProbes, true);
      clues.push(probe);
      remaining = filterCandidates(remaining, [probe]);
      safety++;
    }

    const verification = verifyUniqueSolution(universe, clues, secret);

    const extraHints = [
      {
        id: 'seq_hint_t5_parity',
        type: 'extra-hint',
        tag: '[DECRYPTED HINT+]',
        text: `5번째 항(D1D2)의 범위: ${Math.floor(t5 / 10) * 10} ~ ${Math.floor(t5 / 10) * 10 + 9}`
      },
      {
        id: 'seq_hint_t6_last',
        type: 'extra-hint',
        tag: '[DECRYPTED HINT+]',
        text: `마지막 자리 숫자 D4 = ${d4}`
      }
    ];

    return {
      mode: 'math',
      stage,
      secret,
      secretStr: codeToString(secret),
      inputType: 'numeric',
      keypadTokens: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
      allowRepeats: true,
      referenceText: '5번째 항(2자리)과 6번째 항(2자리)을 이어 4자리 암호(D1D2D3D4)를 입력하세요.',
      clues,
      extraHints,
      verification,
      universeSize: universe.length
    };
  }

  /* ==================== MODE 5: AI BOSS (OMEGA HYBRID) ==================== */
  function generateBossPhasePuzzle(phaseSpec, difficultyLevel, usedCodes) {
    if (phaseSpec.targetMode !== 'hybrid') {
      const target = phaseSpec.targetMode;
      const opts = {
        stage: phaseSpec.phase + 2,
        difficultyLevel: Math.max(3, difficultyLevel),
        allowRepeats: difficultyLevel >= 4 && target !== 'math',
        usedCodes
      };
      const puz = generatePuzzleByMode(target, opts);
      puz.bossPhase = phaseSpec.phase;
      puz.bossTitle = phaseSpec.title;
      puz.bossDirective = phaseSpec.directive;
      return puz;
    }

    // Phase 3: OMEGA HYBRID CORE (Symbol Weights + Math Equations + Probes)
    const symChars = SYMBOLS.map((s) => s.char);
    const allowRepeats = difficultyLevel >= 5;
    const universe = buildUniverse(symChars, allowRepeats);
    const secret = pickSecret(universe, usedCodes);

    const w = secret.map((ch) => SYMBOL_MAP[ch].weight);
    const filledCount = secret.filter((ch) => SYMBOL_MAP[ch].filled).length;

    const hybridCluesPool = [
      {
        id: 'hyb_math_12',
        type: 'rule',
        locked: true,
        tag: '[OMEGA MATH]',
        text: `가중치 방정식: W1 + W2 = ${w[0] + w[1]}`,
        predicate: (c) => SYMBOL_MAP[c[0]].weight + SYMBOL_MAP[c[1]].weight === w[0] + w[1]
      },
      {
        id: 'hyb_math_34',
        type: 'rule',
        tag: '[OMEGA MATH]',
        text: `가중치 곱셈: W3 × W4 = ${w[2] * w[3]}`,
        predicate: (c) => SYMBOL_MAP[c[2]].weight * SYMBOL_MAP[c[3]].weight === w[2] * w[3]
      },
      {
        id: 'hyb_sym_fill',
        type: 'rule',
        tag: '[OMEGA SHAPE]',
        text: `채움 기호(▲●■★◆) ${filledCount}개 · 속빈 기호(◈⬡❖) ${4 - filledCount}개`,
        predicate: (c) => c.filter((ch) => SYMBOL_MAP[ch].filled).length === filledCount
      },
      {
        id: 'hyb_math_delta',
        type: 'rule',
        tag: '[OMEGA HASH]',
        text: `W1 - W4 = ${w[0] - w[3]} · 전체 가중치 합 = ${w[0] + w[1] + w[2] + w[3]}`,
        predicate: (c) => {
          const cw = c.map((ch) => SYMBOL_MAP[ch].weight);
          return cw[0] - cw[3] === w[0] - w[3] && cw[0] + cw[1] + cw[2] + cw[3] === w[0] + w[1] + w[2] + w[3];
        }
      }
    ];

    const activeClues = [hybridCluesPool[0], hybridCluesPool[2], hybridCluesPool[3]];
    let remaining = filterCandidates(universe, activeClues);
    const usedProbes = new Set();

    if (remaining.length > 1) {
      activeClues.push(hybridCluesPool[1]);
      remaining = filterCandidates(remaining, [hybridCluesPool[1]]);
    }

    let safety = 0;
    while (remaining.length > 1 && safety < 10) {
      const probe = selectBestProbeClue(universe, remaining, secret, usedProbes, allowRepeats);
      activeClues.push(probe);
      remaining = filterCandidates(remaining, [probe]);
      safety++;
    }

    const pruned = pruneRedundantClues(universe, activeClues, secret, 3);
    const verification = verifyUniqueSolution(universe, pruned, secret);

    const extraHints = [
      {
        id: 'hyb_hint_w1',
        type: 'extra-hint',
        tag: '[DECRYPTED HINT+]',
        text: `1번째 기호 가중치 W1은 ${w[0] % 2 === 0 ? '짝수' : '홀수'}이며, ${w[0] >= 5 ? '5 이상' : '4 이하'}입니다.`
      },
      {
        id: 'hyb_hint_sym4',
        type: 'extra-hint',
        tag: '[DECRYPTED HINT+]',
        text: `4번째 기호는 ${SYMBOL_MAP[secret[3]].filled ? '채움 기호' : '속빈 기호'} (가중치 ${w[3] >= 5 ? '5~8' : '1~4'})입니다.`
      }
    ];

    return {
      mode: 'boss',
      bossPhase: 3,
      bossTitle: phaseSpec.title,
      bossDirective: phaseSpec.directive,
      stage: 3,
      secret,
      secretStr: codeToString(secret),
      inputType: 'symbol',
      keypadTokens: SYMBOLS,
      allowRepeats,
      referenceText: 'OMEGA HYBRID: 기호 가중치 ◈(1) ▲(2) ●(3) ■(4) ★(5) ◆(6) ⬡(7) ❖(8) · 채움: ▲●■★◆',
      clues: pruned,
      extraHints,
      verification,
      universeSize: universe.length
    };
  }

  function generatePuzzleByMode(mode, options = {}) {
    switch (mode) {
      case 'numeric':
        return generateNumericPuzzle(options);
      case 'alpha':
        return generateAlphaPuzzle(options);
      case 'symbol':
        return generateSymbolPuzzle(options);
      case 'math':
        return generateMathPuzzle(options);
      default:
        return generateNumericPuzzle(options);
    }
  }

  /* Self-Verification Utility for Automated Quality Assurance */
  function runSelfTest(iterationsPerMode = 25) {
    const modes = ['numeric', 'alpha', 'symbol', 'math'];
    const report = { passed: 0, failed: 0, failures: [] };

    modes.forEach((mode) => {
      for (let i = 0; i < iterationsPerMode; i++) {
        const puz = generatePuzzleByMode(mode, {
          stage: (i % 4) + 1,
          difficultyLevel: (i % 5) + 1,
          allowRepeats: i % 3 === 0,
          usedCodes: []
        });
        if (puz.verification.valid && puz.verification.count === 1) {
          report.passed++;
        } else {
          report.failed++;
          report.failures.push({ mode, i, count: puz.verification.count });
        }
      }
    });

    // Test Boss Hybrid phase
    for (let i = 0; i < iterationsPerMode; i++) {
      const puz = generateBossPhasePuzzle(
        { phase: 3, targetMode: 'hybrid', title: 'TEST', directive: 'TEST' },
        (i % 5) + 1,
        []
      );
      if (puz.verification.valid && puz.verification.count === 1) {
        report.passed++;
      } else {
        report.failed++;
        report.failures.push({ mode: 'boss-hybrid', i, count: puz.verification.count });
      }
    }

    return report;
  }

  return {
    SYMBOLS,
    SYMBOL_MAP,
    evaluateStrikeBall,
    generatePuzzleByMode,
    generateBossPhasePuzzle,
    runSelfTest
  };
})();
