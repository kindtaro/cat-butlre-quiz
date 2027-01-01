/* 삼냥이 집사 레벨업 — 앱 로직
   localStorage 키: quiz_xp · quiz_streak · quiz_best_streak · quiz_correct_ids · quiz_wrong_ids · quiz_total · quiz_correct_total · life_check_{stageId}_{index}
   페이지 로드 시에는 저장값을 읽기만 하고 절대 덮어쓰지 않는다. 저장은 사용자가 누를 때만. */
(function () {
  'use strict';
  var D = window.CAT_DATA;

  /* ──────────────────────────────────────────────────────────────
     홍보 슬롯 — 실장님이 링크를 채워 넣는 곳!
     아래 배열에 항목을 1줄씩 추가하면 추천템 탭 '사료·영양제·장난감' 카테고리에 바로 카드가 뜹니다.
     예) { cat: 'food', name: '로얄캐닌 키튼 2kg', price: '32,000원', rating: '4.8', desc: '고단백·DHA 키튼 사료', link: 'https://link.coupang.com/a/xxxx', review: 'https://taro-lifehack.tistory.com/00' },
     cat 은 'food'(사료) · 'supp'(영양제) · 'toy'(장난감) 중 하나. link 가 비어 있으면 티스토리 리뷰만 보여요.
     ────────────────────────────────────────────────────────────── */
  var PROMO_PRODUCTS = [
    // { cat: 'food', name: '', price: '', rating: '', desc: '', link: '', review: '' },
  ];

  /* ── 저장소 ── */
  var K = {
    xp: 'quiz_xp', streak: 'quiz_streak', best: 'quiz_best_streak',
    correct: 'quiz_correct_ids', wrong: 'quiz_wrong_ids',
    total: 'quiz_total', ctotal: 'quiz_correct_total'
  };
  function lsGet(key, def) {
    try {
      var v = localStorage.getItem(key);
      if (v === null || v === undefined) return def;
      return JSON.parse(v);
    } catch (e) { return def; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 저장 불가 환경에서는 메모리만 */ }
  }
  function lsDel(key) { try { localStorage.removeItem(key); } catch (e) {} }

  var state = {
    xp: Number(lsGet(K.xp, 0)) || 0,
    streak: Number(lsGet(K.streak, 0)) || 0,
    best: Number(lsGet(K.best, 0)) || 0,
    correctIds: lsGet(K.correct, []),
    wrongIds: lsGet(K.wrong, []),
    total: Number(lsGet(K.total, 0)) || 0,
    ctotal: Number(lsGet(K.ctotal, 0)) || 0
  };
  if (!Array.isArray(state.correctIds)) state.correctIds = [];
  if (!Array.isArray(state.wrongIds)) state.wrongIds = [];
  /* 저장값 정리 — 실제 문항 ID만 남기고 중복 제거 (예전 저장값에 중복이 쌓여 있어도 안전) */
  var VALID_QUIZ_IDS = {};
  D.quizzes.forEach(function (q) { VALID_QUIZ_IDS[q.id] = true; });
  function dedupeIds(list) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(function (id) {
      if (VALID_QUIZ_IDS[id] && !seen[id]) { seen[id] = true; out.push(id); }
    });
    return out;
  }
  state.correctIds = dedupeIds(state.correctIds);
  state.wrongIds = dedupeIds(state.wrongIds);
  function learnedCount() {
    var set = new Set();
    state.correctIds.forEach(function (id) { if (VALID_QUIZ_IDS[id]) set.add(id); });
    return set.size;
  }

  var LEVELS = [
    { lv: 1, title: '갓 입문 집사', min: 0 },
    { lv: 2, title: '초보 집사', min: 120 },
    { lv: 3, title: '성묘 집사', min: 300 },
    { lv: 4, title: '노하우 집사', min: 540 },
    { lv: 5, title: '10년차 마스터 집사', min: 840 }
  ];

  /* ── 유틸 ── */
  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function levelOf(xp) {
    var cur = LEVELS[0], next = null;
    for (var i = 0; i < LEVELS.length; i++) {
      if (xp >= LEVELS[i].min) cur = LEVELS[i];
    }
    for (var j = 0; j < LEVELS.length; j++) {
      if (LEVELS[j].min > cur.min) { next = LEVELS[j]; break; }
    }
    return { cur: cur, next: next };
  }
  function quizById(id) {
    for (var i = 0; i < D.quizzes.length; i++) if (D.quizzes[i].id === id) return D.quizzes[i];
    return null;
  }
  var CAT_LABEL = {
    fountain: '급수기', litter: '모래', scratching: '스크래쳐·캣타워', feeder: '급식기',
    toilet: '화장실', carrier: '이동장', food: '사료·영양제·장난감', general: '일반'
  };
  var CAT_EMOJI = {
    fountain: '💧', litter: '🏖️', scratching: '🪵', feeder: '🍚', toilet: '🚽', carrier: '🧳', food: '🍽️'
  };
  var LEVEL_NAMES = ['', 'Lv.1 갓 입문', 'Lv.2 초보', 'Lv.3 성묘', 'Lv.4 노하우', 'Lv.5 마스터'];
  var STAGE_NAMES = {};
  D.stages.forEach(function (s) { STAGE_NAMES[s.id] = s.name; });
  function stageById(id) {
    for (var i = 0; i < D.stages.length; i++) if (D.stages[i].id === id) return D.stages[i];
    return D.stages[0];
  }

  /* ── 헤더 ── */
  function renderHeader() {
    var lo = levelOf(state.xp);
    $('#level-stamp').textContent = 'Lv.' + lo.cur.lv + ' ' + lo.cur.title;
    var fill = 0, txt = '';
    if (lo.next) {
      var span = lo.next.min - lo.cur.min;
      fill = Math.max(0, Math.min(100, Math.round((state.xp - lo.cur.min) / span * 100)));
      txt = state.xp + ' XP · 다음 레벨까지 ' + (lo.next.min - state.xp) + ' XP';
    } else {
      fill = 100;
      txt = state.xp + ' XP · MAX';
    }
    $('#xp-fill').style.width = fill + '%';
    $('#xp-bar').setAttribute('aria-valuenow', String(fill));
    $('#xp-text').textContent = txt;
    $('#stat-streak').textContent = state.streak;
    $('#stat-acc').textContent = state.total > 0 ? Math.round(state.ctotal / state.total * 100) + '%' : '-';
    $('#stat-learned').textContent = learnedCount() + '/' + D.quizzes.length;
  }

  function renderSide() {
    var lo = levelOf(state.xp);
    var box = $('#level-box');
    var h = '<p style="margin:0 0 8px;font-size:.92rem"><strong>현재 등급</strong> · Lv.' + lo.cur.lv + ' ' + esc(lo.cur.title) + '</p>';
    h += '<div class="exam-list">';
    LEVELS.forEach(function (L) {
      var on = L.lv === lo.cur.lv;
      var done = state.xp >= L.min;
      h += '<div class="exam-item" style="' + (on ? 'border-color:var(--apricot);background:var(--apricot-soft);' : '') + 'opacity:' + (done || on ? 1 : .6) + '">' +
        '<div class="exam-top"><strong>' + (done ? '✅' : '🔒') + ' Lv.' + L.lv + ' ' + esc(L.title) + '</strong><span class="exam-period">' + L.min + ' XP~</span></div></div>';
    });
    h += '</div>';
    h += '<div class="learned-row" style="margin-top:10px">';
    for (var i = 1; i <= 5; i++) {
      var all = D.quizzes.filter(function (q) { return q.level === i; });
      var got = all.filter(function (q) { return state.correctIds.indexOf(q.id) >= 0; }).length;
      h += '<span class="stat-chip">' + LEVEL_NAMES[i] + ' <strong>' + got + '/' + all.length + '</strong></span>';
    }
    h += '</div>';
    box.innerHTML = h;

    var lr = $('#learned-row');
    var lh = '';
    D.stages.forEach(function (st) {
      var qs = D.quizzes.filter(function (q) { return q.stage === st.id; });
      var ok = qs.filter(function (q) { return state.correctIds.indexOf(q.id) >= 0; }).length;
      lh += '<span class="stat-chip">' + st.emoji + ' ' + esc(st.name) + ' <strong>' + ok + '/' + qs.length + '</strong></span>';
    });
    lr.innerHTML = lh;
    $('#wrong-summary').textContent = state.wrongIds.length > 0
      ? '오답노트에 ' + state.wrongIds.length + '문제가 담겨 있어요. 다시 맞히면 오답노트에서 빠져요.'
      : (state.total > 0 ? '오답노트가 비어 있어요. 멋져요! 🎉' : '아직 푼 문제가 없어요. 첫 문제를 골라 볼까요?');
  }

  /* ── 퀴즈 ── */
  var quizSession = null; // { mode, queue:[ids], idx, answered, chosen, lastGain }
  var currentMode = 'random';

  function modesList() {
    return [
      { key: 'random', label: '🎲 전체 랜덤' },
      { key: '1', label: 'Lv.1 갓 입문' },
      { key: '2', label: 'Lv.2 초보' },
      { key: '3', label: 'Lv.3 성묘' },
      { key: '4', label: 'Lv.4 노하우' },
      { key: '5', label: 'Lv.5 마스터' },
      { key: 'wrong', label: '🔁 오답 복습 (' + state.wrongIds.length + ')' }
    ];
  }
  function renderModes() {
    var wrap = $('#quiz-modes');
    var h = '';
    modesList().forEach(function (m) {
      h += '<button type="button" class="chip" role="button" aria-pressed="' + (m.key === currentMode ? 'true' : 'false') + '" data-mode="' + m.key + '">' + esc(m.label) + '</button>';
    });
    wrap.innerHTML = h;
  }
  function buildQueue(mode) {
    if (mode === 'random') return shuffle(D.quizzes.map(function (q) { return q.id; }));
    if (mode === 'wrong') {
      var ids = D.quizzes.filter(function (q) { return state.wrongIds.indexOf(q.id) >= 0; }).map(function (q) { return q.id; });
      return shuffle(ids);
    }
    var lv = Number(mode);
    return shuffle(D.quizzes.filter(function (q) { return q.level === lv; }).map(function (q) { return q.id; }));
  }
  function startMode(mode) {
    currentMode = mode;
    quizSession = { mode: mode, queue: buildQueue(mode), idx: 0, answered: false, chosen: -1, gain: 0 };
    renderModes();
    renderQuiz();
    scrollToQuestion($('#quiz-card'));
  }
  function renderQuiz() {
    var card = $('#quiz-card');
    if (!quizSession) {
      var ids = buildQueue(currentMode);
      quizSession = { mode: currentMode, queue: ids, idx: 0, answered: false, chosen: -1, gain: 0 };
    }
    var s = quizSession;
    if (s.queue.length === 0) {
      card.innerHTML = '<div class="quiz-empty"><div class="big">' + (s.mode === 'wrong' ? '🎉' : '🐾') + '</div>' +
        '<p><strong>' + (s.mode === 'wrong' ? '오답노트가 비어 있어요!' : '이 모드에는 문제가 없어요.') + '</strong></p>' +
        '<p class="mini">' + (s.mode === 'wrong' ? '모든 오답을 다시 맞혔어요. 다른 모드로 계속 도전해 보세요.' : '다른 모드를 골라 보세요.') + '</p>' +
        '<button type="button" class="btn primary" data-act="mode-random">🎲 전체 랜덤으로 풀기</button></div>';
      return;
    }
    if (s.idx >= s.queue.length) {
      card.innerHTML = '<div class="quiz-empty"><div class="big">🏆</div><p><strong>이 세션의 문제를 모두 풀었어요!</strong></p>' +
        '<p class="mini">연속 정답 최고 기록 ' + state.best + '회 · 누적 ' + state.xp + ' XP</p>' +
        '<button type="button" class="btn primary" data-act="restart">🔁 같은 모드로 한 번 더</button> ' +
        '<button type="button" class="btn" data-act="mode-random">🎲 전체 랜덤</button></div>';
      return;
    }
    var q = quizById(s.queue[s.idx]);
    if (!q) { s.idx++; renderQuiz(); return; }
    var st = null;
    D.stages.forEach(function (x) { if (x.id === q.stage) st = x; });

    var h = '<div class="q-meta">' +
      '<span class="badge lv">' + esc(LEVEL_NAMES[q.level]) + '</span>' +
      '<span class="badge type">' + (q.type === 'ox' ? 'O / X' : '4지선다') + '</span>' +
      (st ? '<span class="badge type">' + st.emoji + ' ' + esc(st.name) + '</span>' : '') +
      '<span class="q-progress">' + (s.idx + 1) + ' / ' + s.queue.length + '</span>' +
      '</div>' +
      '<h2 class="q-text">' + esc(q.question) + '</h2>' +
      '<div class="options" id="q-options">';
    var letters = ['A', 'B', 'C', 'D'];
    q.options.forEach(function (op, i) {
      var mark = q.type === 'ox' ? (op === 'O' ? '⭕' : '❌') : letters[i];
      h += '<button type="button" class="opt-btn" data-opt="' + i + '"><span class="opt-no">' + mark + '</span><span>' + esc(op) + '</span></button>';
    });
    h += '</div><div class="feedback" id="q-feedback"></div>';
    card.innerHTML = h;

    if (s.answered) {
      // 이미 답한 상태 복원(같은 문제 다시 그리기 시)
      revealAnswer(q, s.chosen, false);
    }
  }
  /* 정답 기록 공통 처리(정밀 진단·맛보기 공용) — 기존 저장 키와 규칙 그대로 */
  function recordAnswer(q, idx) {
    var correct = idx === q.answer;
    var gain = 0;
    if (correct) {
      if (state.correctIds.indexOf(q.id) < 0) state.correctIds.push(q.id);
      var wi = state.wrongIds.indexOf(q.id);
      if (wi >= 0) state.wrongIds.splice(wi, 1);
      state.streak += 1;
      if (state.streak > state.best) state.best = state.streak;
      var bonus = state.streak >= 3 ? 5 : 0;
      gain = 10 + bonus;
      state.xp += gain;
      state.ctotal += 1;
    } else {
      if (state.wrongIds.indexOf(q.id) < 0) state.wrongIds.push(q.id);
      state.streak = 0;
    }
    state.total += 1;
    // 한 항목씩만 저장
    lsSet(K.xp, state.xp); lsSet(K.streak, state.streak); lsSet(K.best, state.best);
    lsSet(K.correct, state.correctIds); lsSet(K.wrong, state.wrongIds);
    lsSet(K.total, state.total); lsSet(K.ctotal, state.ctotal);
    return { correct: correct, gain: gain };
  }
  function onOptionClick(idx) {
    var s = quizSession;
    if (!s || s.answered || s.idx >= s.queue.length) return;
    var q = quizById(s.queue[s.idx]);
    if (!q) return;
    s.answered = true;
    s.chosen = idx;
    var res = recordAnswer(q, idx);
    s.gain = res.gain;
    renderHeader(); renderSide(); renderModes();
    revealAnswer(q, idx, res.correct);
  }
  function revealAnswer(q, chosen, animate) {
    var card = $('#quiz-card');
    var correct = chosen === q.answer;
    var btns = card.querySelectorAll('.opt-btn');
    btns.forEach(function (b) {
      var i = Number(b.getAttribute('data-opt'));
      b.disabled = true;
      if (i === q.answer) b.classList.add('correct');
      else if (i === chosen) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    var fb = $('#q-feedback');
    var s = quizSession;
    fb.className = 'feedback show ' + (correct ? 'ok' : 'no');
    var head = correct
      ? '<span>✅ 정답이에요!</span><span class="fb-xp">+' + s.gain + ' XP' + (state.streak >= 3 ? ' 🔥연속 보너스' : '') + '</span>'
      : '<span>❌ 아쉬워요! 정답은 ' + (q.type === 'ox' ? q.options[q.answer] : ['A', 'B', 'C', 'D'][q.answer]) + ' · ' + esc(q.options[q.answer]) + '</span><span class="fb-xp">오답노트에 담았어요</span>';
    var stLabel = STAGE_NAMES[q.stage] || '';
    fb.innerHTML = '<div class="fb-head">' + head + '</div>' +
      '<p class="fb-exp"><strong>해설</strong> · ' + formatExplanation(q.explanation) + '</p>' +
      '<div class="fb-actions">' +
      '<button type="button" class="btn primary" data-act="next">' + (s.idx + 1 >= s.queue.length ? '🏁 결과 보기' : '다음 문제 →') + '</button>' +
      '<button type="button" class="btn" data-act="guide" data-stage="' + esc(q.stage) + '">📖 ' + esc(stLabel) + ' 가이드</button>' +
      '<button type="button" class="btn" data-act="promo" data-cat="' + esc(q.linkCat) + '">🛍️ ' + esc(CAT_LABEL[q.linkCat] || '추천템') + ' 보기</button>' +
      '</div>';

    if (animate !== false) {
      var oldStamp = card.querySelector('.stamp'); if (oldStamp) oldStamp.remove();
      var oldConf = card.querySelector('.confetti'); if (oldConf) oldConf.remove();
      var stamp = document.createElement('div');
      stamp.className = 'stamp' + (correct ? '' : ' no');
      stamp.textContent = correct ? '정답!' : '복습!';
      card.appendChild(stamp);
      if (correct) burstConfetti(card);
    }
  }
  /* 해설 끝의 "\n\n[참고: …]" 출처 줄을 새 줄로 분리해 표시 (.fb-exp white-space: pre-line) */
  function formatExplanation(text) {
    var raw = String(text === null || text === undefined ? '' : text);
    var idx = raw.indexOf('\n\n[참고');
    if (idx < 0) return esc(raw);
    var body = raw.slice(0, idx);
    var ref = raw.slice(idx + 2);
    return esc(body) + '\n\n<span class="fb-ref">' + esc(ref) + '</span>';
  }
  function burstConfetti(card) {
    var wrap = document.createElement('div');
    wrap.className = 'confetti';
    var colors = ['#F2A65A', '#6E8F72', '#F7C873', '#C65B4E', '#9CC49F', '#FCE1C4'];
    for (var i = 0; i < 18; i++) {
      var p = document.createElement('i');
      p.style.left = (5 + Math.random() * 90) + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.25) + 's';
      p.style.transform = 'rotate(' + (Math.random() * 90) + 'deg)';
      wrap.appendChild(p);
    }
    card.appendChild(wrap);
    setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 1500);
  }
  $('#quiz-card').addEventListener('click', function (e) {
    var opt = e.target.closest('.opt-btn');
    if (opt) { onOptionClick(Number(opt.getAttribute('data-opt'))); return; }
    var act = e.target.closest('[data-act]');
    if (!act) return;
    var a = act.getAttribute('data-act');
    if (a === 'next') { quizSession.idx++; quizSession.answered = false; quizSession.chosen = -1; renderQuiz(); scrollToQuestion($('#quiz-card')); }
    else if (a === 'restart') { quizSession.queue = buildQueue(quizSession.mode); quizSession.idx = 0; quizSession.answered = false; quizSession.chosen = -1; renderQuiz(); scrollToQuestion($('#quiz-card')); }
    else if (a === 'mode-random') { startMode('random'); }
    else if (a === 'guide') { goGuide('stage', act.getAttribute('data-stage')); }
    else if (a === 'promo') { var c = act.getAttribute('data-cat'); goPromo(c === 'general' ? 'all' : c); }
  });
  $('#quiz-modes').addEventListener('click', function (e) {
    var b = e.target.closest('[data-mode]');
    if (b) startMode(b.getAttribute('data-mode'));
  });
  $('#btn-review-wrong').addEventListener('click', function () { startMode('wrong'); });
  var resetArmed = 0;
  $('#btn-reset-quiz').addEventListener('click', function () {
    var b = this;
    if (!resetArmed) {
      resetArmed = 1; b.textContent = '한 번 더 누르면 초기화';
      setTimeout(function () { resetArmed = 0; b.textContent = '기록 초기화'; }, 3000);
      return;
    }
    resetArmed = 0; b.textContent = '기록 초기화';
    [K.xp, K.streak, K.best, K.correct, K.wrong, K.total, K.ctotal].forEach(lsDel);
    state.xp = 0; state.streak = 0; state.best = 0; state.correctIds = []; state.wrongIds = []; state.total = 0; state.ctotal = 0;
    renderHeader(); renderSide(); startMode('random');
  });

  /* ══════════════════════════════════════════════════════════════
     맛보기 7문항 — 나이 선택 → 7문항 → 1분 결과 + 공유 카드 + 맞춤 추천
     ══════════════════════════════════════════════════════════════ */
  var QUICK_COUNT = 7;
  var SHARE_URL = 'https://kindtaro.github.io/cat-butlre-quiz/';
  var BLOG_URL = 'https://taro-lifehack.tistory.com/';
  var CARD_FONT = 'Jua, Pretendard, "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

  // 단계별 칭호 (점수대 3단계: 0~2 / 3~4 / 5~7)
  var STAGE_TITLES = {
    kitten: ['아깽이 육아 새싹', '아깽이 육아 견습', '아깽이 육아 만렙'],
    junior: ['청년묘 단짝 새싹', '청년묘 단짝 집사', '청년묘 단짝 만렙'],
    adult: ['성묘 케어 새싹', '성묘 케어 집사', '성묘 케어 프로'],
    senior: ['중년묘 건강 새싹', '중년묘 건강 집사', '중년묘 건강 지킴이'],
    geriatric: ['노령묘 돌봄 새싹', '노령묘 돌봄 집사', '노령묘 수호자']
  };
  // 단계별 한 줄 총평 (자랑이 아니라 정체성이 보이게)
  var STAGE_SUMMARY = {
    kitten: [
      '이제 막 첫발을 뗀 아깽이 육아 새싹! 접종과 안전한 환경만 챙기면 금세 만렙 집사로 자라요.',
      '접종과 안전한 환경을 착실히 챙기는 아깽이 육아 견습 집사! 아깽이는 하루가 다르게 커요.',
      '접종부터 생활 습관까지 완벽한 아깽이 육아 만렙! 평생 건강의 기초를 단단히 잡았어요.'
    ],
    junior: [
      '중성화 후 체중과 습관을 이제 막 잡아가는 청년묘 단짝 새싹. 매일 놀이 10분이 시작이에요.',
      '체중과 생활 습관을 차근차근 다지는 청년묘 단짝 집사! 하루 한 번 사냥 놀이면 충분해요.',
      '습관 잡기의 달인! 청년묘 단짝 만렙 집사라니, 이 아이 정말 복 받았어요.'
    ],
    adult: [
      'BCS·치아·요로, 챙길 게 많은 성묘 케어 새싹. 오늘 물 한 그릇 더 신경 써 볼까요?',
      '성묘의 작은 변화를 놓치지 않는 성묘 케어 집사! 정기 체중 체크가 비결이에요.',
      'BCS·치아·요로를 꿰뚫는 성묘 케어 프로! 6세 앞에서도 흔들림 없는 집사예요.'
    ],
    senior: [
      '6세부터는 증상이 없어도 검진이 필수! 중년묘 건강 새싹, 올해 검진 한 번 챙겨요.',
      '숨은 병을 미리 찾아내는 중년묘 건강 집사! 매년 같은 검사로 추세를 보는 중이죠.',
      '검진·구강·관절까지 빈틈없는 중년묘 건강 지킴이! 중장년의 시간을 안전하게 지켜요.'
    ],
    geriatric: [
      '반기 검진과 통증 관리를 이제 막 챙기기 시작한 노령묘 돌봄 새싹. 천천히 함께 가요.',
      '노령묘의 작은 통증과 신장을 살피는 노령묘 돌봄 집사! 따뜻한 하루를 만들어 주고 있어요.',
      '반기 검진·통증 관리의 완성! 노령묘 수호자라는 칭호가 아깝지 않은 집사예요.'
    ]
  };
  // 나이별 기본 추천 분야 (틀린 분야가 부족할 때 채움)
  var STAGE_RECS = {
    kitten: ['carrier', 'feeder', 'litter'],
    junior: ['scratching', 'feeder', 'litter'],
    adult: ['fountain', 'litter', 'scratching'],
    senior: ['fountain', 'feeder', 'carrier'],
    geriatric: ['fountain', 'feeder', 'carrier']
  };
  var ALL_PRODUCT_CATS = ['fountain', 'litter', 'scratching', 'feeder', 'toilet', 'carrier'];

  var selectedAge = null;
  var quick = null; // { stageId, queue:[ids], idx, answered, chosen, gain, correct, wrongCats:[cat] }

  function tierOf(correct) { return correct <= 2 ? 0 : (correct <= 4 ? 1 : 2); }
  function normCat(q) {
    var c = q.linkCat || q.promoCat || 'general';
    return (c && c !== 'general' && c !== 'food') ? c : null;
  }
  function scrollToQuestion(el) {
    var go = function () {
      if (!el) {
        try { window.scrollTo({ top: 0, left: 0, behavior: 'auto' }); } catch (e) { window.scrollTo(0, 0); }
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
        return;
      }
      var hdr = document.querySelector('.topbar');
      var hdrH = hdr ? Math.ceil(hdr.getBoundingClientRect().height) : 0;
      var rect = el.getBoundingClientRect();
      var y = Math.max(0, Math.round(rect.top + (window.pageYOffset || window.scrollY || 0) - hdrH - 12));
      try { window.scrollTo({ top: y, left: 0, behavior: 'auto' }); } catch (e) { window.scrollTo(0, y); }
      document.documentElement.scrollTop = y;
      document.body.scrollTop = y;
    };
    go();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
    setTimeout(go, 40);
  }
  function scrollToEl(el) {
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { window.scrollTo(0, el.offsetTop || 0); }
  }

  function setQuizView(v) {
    var isEntry = (v === 'entry' || v === 'precision');
    var e = $('#quick-entry'); if (e) e.hidden = !isEntry;
    var p = $('#precision-block'); if (p) p.hidden = !isEntry;
    var f = $('#quick-flow'); if (f) f.hidden = (v !== 'quick');
    var r = $('#quick-result'); if (r) r.hidden = (v !== 'result');
  }

  function renderAgePicker() {
    var wrap = $('#age-picker');
    if (!wrap) return;
    var h = '';
    D.stages.forEach(function (st) {
      var on = selectedAge === st.id;
      h += '<button type="button" class="age-btn" data-age="' + st.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="age-emoji" aria-hidden="true">' + st.emoji + '</span>' +
        '<span class="age-name">' + esc(st.name) + '</span>' +
        '<span class="age-age">' + esc(st.age) + '</span></button>';
    });
    wrap.innerHTML = h;
  }
  function quickHint(text) { var el = $('#quick-hint'); if (el) el.textContent = text; }

  function buildQuickQueue(stageId) {
    var pool = shuffle(D.quizzes.filter(function (q) { return q.stage === stageId; }));
    var picked = [], rest = [], seenCat = {};
    pool.forEach(function (q) {
      var c = normCat(q) || 'general';
      if (picked.length < QUICK_COUNT && !seenCat[c]) { seenCat[c] = true; picked.push(q); }
      else rest.push(q);
    });
    rest.forEach(function (q) { if (picked.length < QUICK_COUNT) picked.push(q); });
    // O/X 문제가 하나도 없으면 하나 교체
    var hasOx = picked.some(function (q) { return q.type === 'ox'; });
    if (!hasOx) {
      var ox = pool.filter(function (q) { return q.type === 'ox' && picked.indexOf(q) < 0; })[0];
      if (ox) picked[picked.length - 1] = ox;
    }
    return shuffle(picked.map(function (q) { return q.id; }));
  }

  function startQuick(stageId) {
    quick = { stageId: stageId, queue: buildQuickQueue(stageId), idx: 0, answered: false, chosen: -1, gain: 0, correct: 0, wrongCats: [] };
    setQuizView('quick');
    renderQuickQuestion();
    var f = $('#quick-flow');
    if (f) { f.classList.remove('quiz-enter'); void f.offsetWidth; f.classList.add('quiz-enter'); }
    scrollToQuestion(f);
  }

  function renderQuickQuestion() {
    var box = $('#quick-flow');
    if (!box || !quick) return;
    var s = quick;
    var q = quizById(s.queue[s.idx]);
    var st = stageById(s.stageId);
    var total = s.queue.length;
    var letters = ['A', 'B', 'C', 'D'];
    var h = '<div class="q-meta">' +
      '<span class="badge lv">⏱️ 1분 맛보기</span>' +
      '<span class="badge type">' + st.emoji + ' ' + esc(st.name) + '</span>' +
      '<span class="badge type">' + (q.type === 'ox' ? 'O / X' : '4지선다') + '</span>' +
      '<span class="q-progress">' + (s.idx + 1) + ' / ' + total + '</span>' +
      '</div>' +
      '<div class="quick-meter" aria-hidden="true"><i style="width:' + Math.round(s.idx / total * 100) + '%"></i></div>' +
      '<h2 class="q-text">' + esc(q.question) + '</h2>' +
      '<div class="options" id="quick-options">';
    q.options.forEach(function (op, i) {
      var mark = q.type === 'ox' ? (op === 'O' ? '⭕' : '❌') : letters[i];
      h += '<button type="button" class="opt-btn" data-opt="' + i + '"><span class="opt-no">' + mark + '</span><span>' + esc(op) + '</span></button>';
    });
    h += '</div><div class="feedback" id="quick-feedback"></div>';
    box.innerHTML = h;
  }

  function revealQuickAnswer(q, chosen) {
    var box = $('#quick-flow');
    var correct = chosen === q.answer;
    var btns = box.querySelectorAll('.opt-btn');
    btns.forEach(function (b) {
      var i = Number(b.getAttribute('data-opt'));
      b.disabled = true;
      if (i === q.answer) b.classList.add('correct');
      else if (i === chosen) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    var fb = $('#quick-feedback');
    var s = quick;
    fb.className = 'feedback show ' + (correct ? 'ok' : 'no');
    var head = correct
      ? '<span>✅ 정답이에요!</span><span class="fb-xp">+' + s.gain + ' XP</span>'
      : '<span>❌ 아쉬워요! 정답은 ' + (q.type === 'ox' ? q.options[q.answer] : ['A', 'B', 'C', 'D'][q.answer]) + ' · ' + esc(q.options[q.answer]) + '</span>';
    var last = (s.idx + 1 >= s.queue.length);
    fb.innerHTML = '<div class="fb-head">' + head + '</div>' +
      '<p class="fb-exp"><strong>해설</strong> · ' + formatExplanation(q.explanation) + '</p>' +
      '<div class="fb-actions">' +
      '<button type="button" class="btn primary" data-qact="next">' + (last ? '🏁 내 집사 레벨 결과 보기' : '다음 문제 →') + '</button>' +
      '</div>';
    if (correct) {
      var oldStamp = box.querySelector('.stamp'); if (oldStamp) oldStamp.remove();
      var stamp = document.createElement('div');
      stamp.className = 'stamp';
      stamp.textContent = '정답!';
      box.appendChild(stamp);
      burstConfetti(box);
    }
    try { fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }

  function onQuickOption(idx) {
    var s = quick;
    if (!s || s.answered) return;
    var q = quizById(s.queue[s.idx]);
    if (!q) return;
    s.answered = true;
    s.chosen = idx;
    var res = recordAnswer(q, idx);
    s.gain = res.gain;
    if (res.correct) s.correct++;
    else {
      var c = normCat(q);
      if (c && s.wrongCats.indexOf(c) < 0) s.wrongCats.push(c);
    }
    renderHeader(); renderSide(); renderModes();
    revealQuickAnswer(q, idx);
  }

  /* 추천: 틀린 분야 → 선택 나이 기본 분야 → 나머지 순으로 최대 3개 (링크 있는 상품·별점 우선) */
  function buildRecommendations(stageId, wrongCats) {
    var used = {}, out = [];
    function addCat(cat, reason) {
      if (out.length >= 3 || used[cat]) return;
      var cands = D.promo.products.filter(function (p) { return p.cat === cat; });
      if (!cands.length) return;
      var best = null;
      cands.forEach(function (p, i) {
        var score = (p.link ? 100 : 0) + (Number(p.rating) || 0) * 10 - i * 0.01;
        if (!best || score > best.score) best = { p: p, score: score };
      });
      used[cat] = true;
      out.push({ cat: cat, product: best.p, reason: reason });
    }
    (wrongCats || []).forEach(function (c) { addCat(c, '틀린 분야'); });
    (STAGE_RECS[stageId] || []).forEach(function (c) { addCat(c, '나이 맞춤'); });
    ALL_PRODUCT_CATS.forEach(function (c) { addCat(c, '함께 보면'); });
    return out.slice(0, 3);
  }

  function recCardHtml(r) {
    var p = r.product;
    var catLabel = CAT_LABEL[p.cat] || p.cat;
    var badge = r.reason === '틀린 분야' ? '🎯 틀린 분야' : (r.reason === '나이 맞춤' ? '🐱 나이 맞춤' : '✨ 함께 보면');
    return '<article class="prod-card rec-card">' +
      '<div class="prod-top"><span class="prod-name">' + esc(p.name) + '</span><span class="prod-price">' + esc(p.price) + '</span></div>' +
      '<div class="prod-meta"><span class="badge type">' + (CAT_EMOJI[p.cat] || '') + ' ' + esc(catLabel) + '</span>' +
      '<span class="badge lv">' + badge + '</span>' + (p.rating ? '<span>★ ' + esc(p.rating) + '</span>' : '') + '</div>' +
      '<div class="prod-actions">' +
      (p.link
        ? '<a class="btn primary coupang-link" href="' + esc(p.link) + '" target="_blank" rel="sponsored noopener" data-affiliate="coupang">🛒 쿠팡에서 보기</a>'
        : '<span class="btn ghost" aria-disabled="true" style="opacity:.6">🛒 쿠팡 링크 준비 중</span>') +
      (p.review ? '<a class="btn" href="' + esc(p.review) + '" target="_blank" rel="noopener noreferrer">📝 티스토리 리뷰</a>' : '') +
      '</div></article>';
  }

  function showQuickResult() {
    var s = quick;
    if (!s) return;
    var st = stageById(s.stageId);
    var tier = tierOf(s.correct);
    var title = STAGE_TITLES[st.id][tier];
    var summary = STAGE_SUMMARY[st.id][tier];
    var recs = buildRecommendations(st.id, s.wrongCats);
    var box = $('#quick-result');
    var wrongTxt = s.wrongCats.length
      ? '아쉬웠던 분야: ' + s.wrongCats.map(function (c) { return CAT_LABEL[c] || c; }).join(' · ')
      : '7문항 모두 정답! 빈틈이 없어요 🎉';
    var h = '';
    h += '<div class="card result-hero">' +
      '<div class="result-top"><span class="badge lv">🎉 1분 맛보기 결과</span>' +
      '<span class="result-score">7문항 중 <strong>' + s.correct + '</strong>개 정답</span></div>' +
      '<div class="result-stage"><img src="' + esc(st.img || './img/hero-cats.jpg') + '" alt="' + esc(st.name) + ' 단계 일러스트" width="900" height="900">' +
      '<div class="result-stage-info"><div class="result-stage-name">' + st.emoji + ' ' + esc(st.name) + ' · ' + esc(st.age) + '</div>' +
      '<div class="result-stage-human">' + esc(st.humanAge || '') + '</div></div></div>' +
      '<p class="result-label">나의 집사 칭호</p>' +
      '<h2 class="result-title" id="result-title">' + esc(title) + '</h2>' +
      '<p class="result-summary" id="result-summary">' + esc(summary) + '</p>' +
      '<p class="mini result-wrong">' + esc(wrongTxt) + '</p>' +
      '</div>';

    h += '<div class="card share-box">' +
      '<h3 class="card-title"><span class="t-emoji">📤</span> 내 집사 레벨 공유 카드</h3>' +
      '<p class="section-note">칭호·일러스트·한 줄 총평을 담은 세로형 카드(1080×1920)예요. 이미지로 저장하거나 텍스트로 공유해 보세요.</p>' +
      '<div class="share-canvas-wrap"><canvas id="share-canvas" width="1080" height="1920" aria-label="내 집사 레벨 공유 카드 미리보기"></canvas></div>' +
      '<div class="fb-actions">' +
      '<button type="button" class="btn primary" id="btn-save-card">🖼️ 이미지 저장 (PNG)</button>' +
      '<button type="button" class="btn" id="btn-share-text">📋 텍스트 복사·공유</button>' +
      '</div>' +
      '<p class="mini" id="share-feedback" role="status" aria-live="polite"></p>' +
      '</div>';

    h += '<div class="card rec-box" id="quick-recs">' +
      '<h3 class="card-title"><span class="t-emoji">🎯</span> 우리 아이에게 딱 맞는 추천템</h3>' +
      '<div class="promo-notice strong" role="note">📢 ' + esc(D.promo.disclosure) + '</div>' +
      '<p class="section-note">' + (s.wrongCats.length ? '틀린 분야와 ' : '') + '고른 나이(' + esc(st.name) + ')에 맞춰 <strong>핵심 3개</strong>만 골랐어요. 나머지 추천템과 솔직 리뷰는 티스토리 블로그에서 이어서 보세요.</p>' +
      '<div class="rec-grid">' + recs.map(recCardHtml).join('') + '</div>' +
      '<div class="fb-actions"><a class="btn blog-more" href="' + BLOG_URL + '" target="_blank" rel="noopener noreferrer">📝 추천템·리뷰 더 보기 · 티스토리 블로그 →</a></div>' +
      '</div>';

    h += '<div class="card flat result-actions"><div class="fb-actions">' +
      '<button type="button" class="btn primary" data-qact="precision">🎯 71문항 정밀 진단 이어서 풀기</button>' +
      '<button type="button" class="btn" data-qact="retry">🔁 다른 나이로 다시 맛보기</button>' +
      '<button type="button" class="btn" data-qact="guide">📖 ' + esc(st.name) + ' 가이드 보기</button>' +
      '</div></div>';

    box.innerHTML = h;
    setQuizView('result');
    scrollToQuestion(box);

    window.__catQuizLastResult = {
      stage: st.id, title: title, summary: summary, correct: s.correct, total: s.queue.length,
      wrongCats: s.wrongCats.slice(),
      recs: recs.map(function (r) { return { cat: r.cat, name: r.product.name, reason: r.reason, hasLink: !!r.product.link }; })
    };
    window.__catQuizCardReady = false;
    window.__catQuizCardDownloaded = false;
    window.__catQuizTextCopied = false;
    drawShareCard({ stage: st, title: title, summary: summary, correct: s.correct, total: s.queue.length });
  }

  /* ── 세로형 공유 카드 (1080×1920 canvas) ── */
  function roundRectPath(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function wrapCanvasText(ctx, text, maxWidth) {
    var lines = [];
    String(text).split('\n').forEach(function (para) {
      var words = para.split(' ');
      var line = '';
      function breakLong(word) {
        var cur = '';
        for (var k = 0; k < word.length; k++) {
          var ch = word.charAt(k);
          if (cur && ctx.measureText(cur + ch).width > maxWidth) { lines.push(cur); cur = ch; }
          else cur += ch;
        }
        return cur;
      }
      words.forEach(function (w) {
        var test = line ? (line + ' ' + w) : w;
        if (ctx.measureText(test).width <= maxWidth) { line = test; return; }
        if (line) { lines.push(line); line = ''; }
        line = (ctx.measureText(w).width <= maxWidth) ? w : breakLong(w);
      });
      if (line) lines.push(line);
    });
    return lines;
  }
  function fitFont(ctx, text, weight, maxSize, maxWidth) {
    var size = maxSize;
    while (size > 36) {
      ctx.font = weight + ' ' + size + 'px ' + CARD_FONT;
      if (ctx.measureText(text).width <= maxWidth) break;
      size -= 4;
    }
    return size;
  }
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error('image load failed: ' + src)); };
      im.src = src;
    });
  }

  function drawShareCard(data) {
    var canvas = document.getElementById('share-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var W = 1080, H = 1920;
    var ix = 120, iy = 240, iw = 840, ih = 840;

    // 배경
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#FFF6E8'); g.addColorStop(0.55, '#FBEFDD'); g.addColorStop(1, '#F6DFC8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(242,166,90,0.18)'; ctx.beginPath(); ctx.arc(990, 110, 230, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(110,143,114,0.14)'; ctx.beginPath(); ctx.arc(60, 1850, 280, 0, Math.PI * 2); ctx.fill();

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // 헤더
    ctx.fillStyle = '#6E8F72'; ctx.font = '700 46px ' + CARD_FONT;
    ctx.fillText('🐾 삼냥이 집사 레벨업', W / 2, 118);
    ctx.fillStyle = '#6B5647'; ctx.font = '400 34px ' + CARD_FONT;
    ctx.fillText('1분 맛보기 테스트 결과', W / 2, 182);

    // 일러스트 프레임 + 임시 배경/이모지
    ctx.save();
    ctx.shadowColor = 'rgba(90,60,30,0.22)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16;
    ctx.fillStyle = '#FFFBF4';
    roundRectPath(ctx, ix - 16, iy - 16, iw + 32, ih + 32, 60);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#FCE1C4'; roundRectPath(ctx, ix, iy, iw, ih, 48); ctx.fill();
    ctx.fillStyle = '#3B2A20'; ctx.font = '300px ' + CARD_FONT;
    ctx.fillText(data.stage.emoji, W / 2, iy + ih / 2);

    paintCardTexts(ctx, data, W);

    // 일러스트 로드 후 클립해서 그리기
    loadImage(data.stage.img || './img/hero-cats.jpg').then(function (im) {
      var c2 = document.getElementById('share-canvas');
      if (!c2) return;
      var cx = c2.getContext('2d');
      cx.save();
      roundRectPath(cx, ix, iy, iw, ih, 48); cx.clip();
      var sw0 = im.width, sh0 = im.height;
      var scale = Math.max(iw / sw0, ih / sh0);
      var dw = sw0 * scale, dh = sh0 * scale;
      cx.drawImage(im, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
      cx.restore();
      cx.strokeStyle = '#E5CDB2'; cx.lineWidth = 8;
      roundRectPath(cx, ix, iy, iw, ih, 48); cx.stroke();
      window.__catQuizCardReady = true;
    }).catch(function () {
      window.__catQuizCardReady = true;
    });
  }

  function paintCardTexts(ctx, data, W) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // 단계 줄
    ctx.fillStyle = '#6B5647'; ctx.font = '700 44px ' + CARD_FONT;
    ctx.fillText(data.stage.emoji + ' ' + data.stage.name + ' · ' + data.stage.age + ' · ' + (data.stage.humanAge || ''), W / 2, 1150);
    // 칭호
    ctx.fillStyle = '#3B2A20';
    var ts = fitFont(ctx, data.title, '800', 108, 950);
    ctx.font = '800 ' + ts + 'px ' + CARD_FONT;
    ctx.fillText(data.title, W / 2, 1265);
    // 점수 배지
    var scoreTxt = '7문항 중 ' + data.correct + '개 정답';
    ctx.font = '700 44px ' + CARD_FONT;
    var sw = ctx.measureText(scoreTxt).width + 96;
    ctx.fillStyle = '#FCE1C4'; roundRectPath(ctx, W / 2 - sw / 2, 1340, sw, 84, 42); ctx.fill();
    ctx.strokeStyle = '#F2A65A'; ctx.lineWidth = 4; roundRectPath(ctx, W / 2 - sw / 2, 1340, sw, 84, 42); ctx.stroke();
    ctx.fillStyle = '#3B2A20'; ctx.fillText(scoreTxt, W / 2, 1383);
    // 한 줄 총평
    ctx.fillStyle = '#3B2A20'; ctx.font = '500 46px ' + CARD_FONT;
    var lines = wrapCanvasText(ctx, data.summary, 900).slice(0, 3);
    var sy = 1500 - (lines.length - 1) * 34;
    lines.forEach(function (ln, i) { ctx.fillText(ln, W / 2, sy + i * 68); });
    // 구분선
    ctx.strokeStyle = '#E5CDB2'; ctx.lineWidth = 4; ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.moveTo(110, 1710); ctx.lineTo(970, 1710); ctx.stroke(); ctx.setLineDash([]);
    // 푸터
    ctx.fillStyle = '#6B5647'; ctx.font = '500 38px ' + CARD_FONT;
    ctx.fillText('우리 고양이도 1분 만에 테스트해 보세요', W / 2, 1768);
    ctx.fillStyle = '#6E8F72'; ctx.font = '700 46px ' + CARD_FONT;
    ctx.fillText('kindtaro.github.io/cat-butlre-quiz', W / 2, 1828);
    ctx.fillStyle = '#6B5647'; ctx.font = '400 30px ' + CARD_FONT;
    ctx.fillText('무료 · 개인정보 수집 없음', W / 2, 1884);
  }

  function downloadShareCard() {
    var canvas = document.getElementById('share-canvas');
    var fb = $('#share-feedback');
    if (!canvas) return;
    function done() {
      if (fb) fb.textContent = '🖼️ 공유 카드 PNG를 저장했어요. (다운로드 폴더를 확인해 주세요)';
      window.__catQuizCardDownloaded = true;
    }
    function fail() {
      if (fb) fb.textContent = '⚠️ 이 환경에서는 이미지 저장이 막혀 있어요. 카드를 길게 눌러 캡처해 주세요.';
      window.__catQuizCardDownloaded = false;
    }
    var name = '삼냥이-집사레벨-' + ((window.__catQuizLastResult && window.__catQuizLastResult.title) || '결과') + '.png';
    try {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) { fail(); return; }
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = name;
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 4000);
          done();
        }, 'image/png');
      } else {
        var url2 = canvas.toDataURL('image/png');
        var a2 = document.createElement('a'); a2.href = url2; a2.download = name;
        document.body.appendChild(a2); a2.click(); document.body.removeChild(a2);
        done();
      }
    } catch (e) { fail(); }
  }

  function buildShareText() {
    var r = window.__catQuizLastResult;
    if (!r) return '';
    var st = stageById(r.stage);
    return '🐾 나의 집사 레벨: ' + r.title + '\n' +
      st.emoji + ' ' + st.name + ' (' + st.age + ') · 7문항 중 ' + r.correct + '개 정답\n' +
      '“' + r.summary + '”\n' +
      '우리 고양이는 몇 단계 집사일까? 1분 테스트 해보기 → ' + SHARE_URL;
  }
  function shareCardText() {
    var text = buildShareText();
    var fb = $('#share-feedback');
    if (!text) return;
    function copied() {
      if (fb) fb.textContent = '📋 텍스트를 복사했어요. 붙여넣기로 공유해 보세요!';
      window.__catQuizTextCopied = true;
    }
    function fallbackCopy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) copied();
        else if (fb) fb.textContent = '⚠️ 복사가 막혀 있어요. 아래 문구를 길게 눌러 복사해 주세요.\n' + text;
      } catch (e) {
        if (fb) fb.textContent = '⚠️ 복사가 막혀 있어요. 아래 문구를 길게 눌러 복사해 주세요.\n' + text;
      }
    }
    if (navigator.share) {
      navigator.share({ title: '삼냥이 집사 레벨업', text: text, url: SHARE_URL }).then(function () {
        window.__catQuizTextShared = true;
        if (fb) fb.textContent = '📤 공유 창을 열었어요!';
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(copied, fallbackCopy);
        else fallbackCopy();
      });
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(copied, fallbackCopy);
    } else fallbackCopy();
  }

  // 이벤트: 나이 선택 / 시작 / 탭 이동
  var agePicker = $('#age-picker');
  if (agePicker) {
    agePicker.addEventListener('click', function (e) {
      var b = e.target.closest('[data-age]');
      if (!b) return;
      selectedAge = b.getAttribute('data-age');
      renderAgePicker();
      var st = stageById(selectedAge);
      quickHint('✅ ' + st.emoji + ' ' + st.name + ' (' + st.age + ') 선택됨 — 아래 버튼을 눌러 맛보기 7문항을 시작하세요!');
      var hint = $('#quick-hint'); if (hint) hint.classList.add('picked');
    });
  }
  var btnQuickStart = $('#btn-quick-start');
  if (btnQuickStart) {
    btnQuickStart.addEventListener('click', function () {
      if (!selectedAge) {
        quickHint('먼저 우리 고양이 나이를 골라 주세요 👆');
        var hint = $('#quick-hint'); if (hint) { hint.classList.remove('picked'); hint.classList.remove('shake'); void hint.offsetWidth; hint.classList.add('shake'); }
        var ap = $('#age-picker'); if (ap && ap.scrollIntoView) ap.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      startQuick(selectedAge);
    });
  }
  var btnGotoPrecision = $('#btn-goto-precision');
  if (btnGotoPrecision) {
    btnGotoPrecision.addEventListener('click', function () {
      setQuizView('precision');
      scrollToEl($('#precision-section'));
    });
  }

  var quickFlow = $('#quick-flow');
  if (quickFlow) {
    quickFlow.addEventListener('click', function (e) {
      var opt = e.target.closest('.opt-btn');
      if (opt) { onQuickOption(Number(opt.getAttribute('data-opt'))); return; }
      var act = e.target.closest('[data-qact]');
      if (!act) return;
      if (act.getAttribute('data-qact') === 'next') {
        if (!quick) return;
        if (quick.idx + 1 >= quick.queue.length) showQuickResult();
        else { quick.idx++; quick.answered = false; quick.chosen = -1; renderQuickQuestion(); scrollToQuestion(quickFlow); }
      }
    });
  }

  var quickResult = $('#quick-result');
  if (quickResult) {
    quickResult.addEventListener('click', function (e) {
      var act = e.target.closest('[data-qact]');
      if (act) {
        var a = act.getAttribute('data-qact');
        if (a === 'precision') { setQuizView('precision'); scrollToEl($('#precision-section')); }
        else if (a === 'retry') {
          selectedAge = null; renderAgePicker(); quickHint('먼저 우리 고양이 나이를 골라 주세요 👆');
          var hint = $('#quick-hint'); if (hint) hint.classList.remove('picked');
          setQuizView('entry'); scrollToQuestion(null);
        }
        else if (a === 'guide') { if (quick) goGuide('stage', quick.stageId); }
        return;
      }
      var btn = e.target.closest('button');
      if (!btn) return;
      if (btn.id === 'btn-save-card') { downloadShareCard(); return; }
      if (btn.id === 'btn-share-text') { shareCardText(); return; }
    });
  }

  /* ── 가이드 : 생애주기 ── */
  var guideSub = 'stage';
  var currentStage = 'kitten';
  var GUIDE_SUBS = [
    { key: 'stage', label: '🐾 생애주기' },
    { key: 'health', label: '🩺 검진·체중·운동' },
    { key: 'nutrition', label: '🍽️ 사료·영양제' },
    { key: 'skin', label: '🩹 피부·인수공통' },
    { key: 'wiki', label: '🐱 기본 백과' }
  ];
  function renderGuideSubnav() {
    var h = '';
    GUIDE_SUBS.forEach(function (g) {
      h += '<button type="button" class="chip" role="tab" aria-selected="' + (g.key === guideSub ? 'true' : 'false') + '" aria-pressed="' + (g.key === guideSub ? 'true' : 'false') + '" data-gsub="' + g.key + '">' + esc(g.label) + '</button>';
    });
    $('#guide-subnav').innerHTML = h;
    ['stage', 'health', 'nutrition', 'skin', 'wiki'].forEach(function (k) {
      $('#gp-' + k).hidden = (k !== guideSub);
    });
  }
  function setGuideSub(k) { guideSub = k; renderGuideSubnav(); if (k === 'stage') renderStage(); }
  $('#guide-subnav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-gsub]'); if (b) setGuideSub(b.getAttribute('data-gsub'));
  });

  function checkKey(stageId, idx) { return 'life_check_' + stageId + '_' + idx; }
  function stageProgress(st) {
    var n = st.supplies.length, done = 0;
    for (var i = 0; i < n; i++) { if (lsGet(checkKey(st.id, i), false) === true) done++; }
    return { done: done, total: n, pct: n ? Math.round(done / n * 100) : 0 };
  }
  function riskClass(r) { return r === '높음' ? 'risk-high' : (r === '중간' ? 'risk-mid' : 'risk-low'); }

  function renderStage() {
    var wrap = $('#gp-stage');
    var h = '';
    // 단계 선택 pills
    h += '<div class="stage-pills" role="group" aria-label="생애주기 단계">';
    D.stages.forEach(function (st) {
      var pr = stageProgress(st);
      h += '<button type="button" class="stage-pill" aria-pressed="' + (st.id === currentStage ? 'true' : 'false') + '" data-stage-pick="' + st.id + '">' +
        '<span class="sp-emoji">' + st.emoji + '</span><span>' + esc(st.name) + '</span><span class="sp-age">' + esc(st.age) + '</span>' +
        '<span class="sp-bar"><i style="width:' + pr.pct + '%"></i></span></button>';
    });
    h += '</div>';

    var st = null;
    D.stages.forEach(function (x) { if (x.id === currentStage) st = x; });
    if (!st) st = D.stages[0];
    var pr = stageProgress(st);
    // 생애주기 5단계 전용 일러스트(data.js stages[].img) — 없으면 기존 배지로 폴백
    var badgeImg = st.img || ((st.id === 'kitten' || st.id === 'junior' || st.id === 'adult') ? './img/badge-kitten-adult.jpg' : './img/badge-vet-care.jpg');

    h += '<div class="card stage-card">' +
      '<div class="stage-head"><img src="' + badgeImg + '" alt="' + esc(st.name) + ' 단계 대표 일러스트" width="900" height="900">' +
      '<div class="stage-head-info"><h2>' + st.emoji + ' ' + esc(st.name) + '</h2><div class="age-line">' + esc(st.age) + ' · ' + esc(st.humanAge) + '</div></div></div>' +
      '<p class="stage-tagline">' + esc(st.tagline) + '</p></div>';

    // 단계별 수의사 실전 꿀팁 (st.tips — 단계마다 2개)
    if (st.tips && st.tips.length) {
      h += '<div class="card vet-tips" id="vet-tips"><h2 class="card-title"><span class="t-emoji">🩺</span> 수의사 실전 꿀팁</h2>' +
        '<p class="section-note">유튜브 수의사 채널 3곳(냥신TV · 미야옹철의 냥냥펀치 · 윤샘의 마이펫상담소)에서 정리한, 이 나이대에 챙기면 좋은 팁이에요.</p><ul class="vet-tip-list">';
      st.tips.forEach(function (t) {
        h += '<li class="vet-tip"><span class="vt-ico" aria-hidden="true">🩺</span>' +
          '<span class="vt-text">' + esc(t) + '</span></li>';
      });
      h += '</ul></div>';
    }

    // 아깽이 예방접종 타임라인
    if (st.vaxTimeline && st.vaxTimeline.length) {
      h += '<div class="card"><h2 class="card-title"><span class="t-emoji">💉</span> 예방접종 풀 타임라인</h2>' +
        '<p class="section-note">생후 6~8주부터 16주 전후까지 3~4주 간격, 그리고 1년 후 부스터까지 — 수의사와 아이 상태에 맞춰 조정해요.</p><ol class="vax-timeline">';
      st.vaxTimeline.forEach(function (v) {
        h += '<li><span class="v-week">' + esc(v.week) + '</span><div class="v-title">' + esc(v.title) + '</div><p class="v-desc">' + esc(v.desc) + '</p></li>';
      });
      h += '</ol></div>';
    }

    // 6세 이상 건강검진 특별 섹션
    if (st.id === 'senior' || st.id === 'geriatric') {
      h += '<div class="hl-box">' +
        '<div class="screen6"><img src="./img/badge-vet-care.jpg" alt="동물병원 진료 일러스트" width="72" height="72">' +
        '<h3>🩺 6세부터는 증상이 없어도 건강검진이 필수!</h3></div>' +
        '<p>고양이는 <strong>통증과 질병을 숨기는 습성</strong>이 있어요. 6~7세는 사람 나이 <strong>40대</strong>로 접어드는 때이고, 증상이 눈에 보일 땐 병이 이미 진행된 경우가 많아요.</p>' +
        '<p><strong>권장 주기</strong> · 6~10세는 연 1회 / 11세 이상은 반기(6개월) 1회. 기본은 혈액·소변·혈압·T4·구강검진, 영상·심장검사는 청진·품종·증상에 따라 선별해요.</p>' +
        '<p class="mini">※ 검사 항목과 주기는 <strong>검진·체중·운동</strong> 탭에서 카드로 정리했어요.</p></div>';
    }

    // 병원검사·예방접종
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🏥</span> 필수 병원검사 · 예방접종</h2><div class="exam-list">';
    st.exams.forEach(function (e) {
      h += '<div class="exam-item"><div class="exam-top"><strong>' + esc(e.title) + '</strong>' + (e.period ? '<span class="exam-period">' + esc(e.period) + '</span>' : '') + '</div>' +
        (e.desc ? '<p class="exam-desc">' + esc(e.desc) + '</p>' : '') + '</div>';
    });
    h += '</div></div>';

    // 나이대별 질병
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">⚠️</span> 나이대별 주요 질병과 위험도</h2>' +
      '<p class="section-note">위험도 배지는 학습용 상대 주의도예요. 품종·환경(실내/외출, 다묘, 중성화)에 따라 달라져요.</p><div class="disease-list">';
    st.diseases.forEach(function (d) {
      var rc = riskClass(d.risk);
      h += '<div class="disease-item ' + rc + '"><div class="disease-head"><strong>' + esc(d.name) + '</strong><span class="badge ' + rc + '">위험도 ' + esc(d.risk) + '</span></div>' +
        '<p class="disease-row"><b>초기 증상</b>' + esc(d.signs) + '</p>' +
        '<p class="disease-row"><b>예방법</b>' + esc(d.prevention) + '</p></div>';
    });
    h += '</div></div>';

    // 영양
    if (st.nutrition) {
      h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🍽️</span> 사료 &amp; 핵심 영양</h2>' +
        '<p class="nutri-head">' + esc(st.nutrition.headline) + '</p><div class="nutri-grid">';
      st.nutrition.keyNutrients.forEach(function (k) {
        h += '<div class="nutri-chip"><b>' + esc(k.name) + '</b><span>' + esc(k.why) + '</span></div>';
      });
      h += '</div><ul class="bullet-list">';
      st.nutrition.tips.forEach(function (t) { h += '<li>' + esc(t) + '</li>'; });
      h += '</ul><p class="mini" style="margin-top:8px">🐟 고양이는 완전 육식동물 — 타우린·아라키돈산·비타민 A(베타카로틴 전환 불가)·수분이 꼭 필요하고, <strong>AAFCO/FEDIAF "완전식"</strong> 표기를 확인하세요.</p></div>';
    }

    // 관리 포인트
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🧹</span> 놓치기 쉬운 관리 포인트</h2><ul class="bullet-list">';
    st.care.forEach(function (c) { h += '<li><strong>' + esc(c.title) + '</strong> — ' + esc(c.desc) + '</li>'; });
    h += '</ul></div>';

    // 용품 체크리스트
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">✅</span> 필수 용품 체크리스트</h2>' +
      '<p class="section-note">준비한 용품을 탭해서 체크해 보세요. 틱은 이 기기에 영구 저장돼요.</p>' +
      '<div class="progress-line"><div class="progress-track"><i id="stage-bar" style="width:' + pr.pct + '%"></i></div><span class="progress-pct" id="stage-pct">' + pr.pct + '%</span></div>' +
      '<ul class="check-list">';
    st.supplies.forEach(function (c, i) {
      var on = lsGet(checkKey(st.id, i), false) === true;
      h += '<li><button type="button" class="check-item" aria-pressed="' + on + '" data-check="' + i + '">' +
        '<span class="box">✓</span><span><span class="ci-title">' + esc(c.title) + '</span><span class="ci-desc">' + esc(c.desc) + '</span></span></button></li>';
    });
    h += '</ul>' +
      '<div class="fb-actions"><button type="button" class="btn" data-act-goto="guide" data-sub="nutrition">🍽️ 사료·영양제 가이드</button>' +
      '<button type="button" class="btn" data-act-goto="promo" data-cat="all">🛍️ 추천템 보기</button></div></div>';

    // 초보 집사가 자주 하는 실수 TOP 6 (생애주기 탭 하단 공통)
    if (D.vetMistakes && D.vetMistakes.length) {
      h += '<div class="card vet-mistakes" id="vet-mistakes"><h2 class="card-title"><span class="t-emoji">🚫</span> 초보 집사가 자주 하는 실수 TOP ' + D.vetMistakes.length + '</h2>' +
        '<p class="section-note">수의사 채널들이 공통으로 짚은 실수예요. 지금 단계와 상관없이 꼭 기억하세요.</p><ol class="mistake-list">';
      D.vetMistakes.forEach(function (m) {
        h += '<li class="mistake-item"><div class="mi-head"><span class="mi-rank">' + esc(m.rank) + '</span><strong>' + esc(m.mistake) + '</strong></div>' +
          (m.why_bad ? '<p class="mi-row"><b>왜 안 되나요?</b> ' + esc(m.why_bad) + '</p>' : '') +
          (m.do_instead ? '<p class="mi-row mi-do"><b>이렇게 해요</b> ' + esc(m.do_instead) + '</p>' : '') +
          '<div class="mi-foot">' +
          (m.source_channel ? '<span class="mi-src">📺 ' + esc(m.source_channel) + '</span>' : '') +
          (m.source_url ? '<a class="btn sm ghost mi-src-btn" href="' + esc(m.source_url) + '" target="_blank" rel="noopener noreferrer">출처 영상</a>' : '') +
          (m.related_quiz ? '<span class="mi-quiz">관련 퀴즈 ' + esc(m.related_quiz) + '</span>' : '') +
          '</div></li>';
      });
      h += '</ol></div>';
    }

    wrap.innerHTML = h;
  }
  $('#gp-stage').addEventListener('click', function (e) {
    var pick = e.target.closest('[data-stage-pick]');
    if (pick) { currentStage = pick.getAttribute('data-stage-pick'); renderStage(); return; }
    var ck = e.target.closest('[data-check]');
    if (ck) {
      var idx = Number(ck.getAttribute('data-check'));
      var st = null;
      D.stages.forEach(function (x) { if (x.id === currentStage) st = x; });
      if (!st) return;
      var cur = lsGet(checkKey(st.id, idx), false) === true;
      lsSet(checkKey(st.id, idx), !cur);
      ck.setAttribute('aria-pressed', String(!cur));
      var pr = stageProgress(st);
      var bar = $('#stage-bar'), pct = $('#stage-pct');
      if (bar) bar.style.width = pr.pct + '%';
      if (pct) pct.textContent = pr.pct + '%';
      var pillBar = document.querySelector('[data-stage-pick="' + st.id + '"] .sp-bar i');
      if (pillBar) pillBar.style.width = pr.pct + '%';
      return;
    }
    var go = e.target.closest('[data-act-goto]');
    if (go) {
      var to = go.getAttribute('data-act-goto');
      if (to === 'guide') goGuide(go.getAttribute('data-sub'));
      else goPromo(go.getAttribute('data-cat') || 'all');
    }
  });

  /* ── 가이드 : 검진·체중·운동 ── */
  var SCREEN_ITEMS = [
    { title: '혈액 · 생화학', desc: 'SDMA·BUN·Crea(신장), 간수치, 혈당 등 전반 건강 지표' },
    { title: '소변검사', desc: '요 비중 · UPC(단백뇨) — 신장병 조기 발견의 핵심' },
    { title: '갑상선 T4', desc: '갑상선기능항진증 — 10세 이상 고양이 10%꼴로 흔해요' },
    { title: '혈압 측정', desc: '고혈압은 눈·신장·뇌·심장을 조용히 망가뜨려요' },
    { title: '흉부 X-ray', desc: '심장 크기·폐 상태 확인 (청진 이상·품종·증상 시 선별)' },
    { title: '복부 초음파', desc: '신장·간·췌장 등 장기 구조 확인 (선별 검진)' },
    { title: '심장 검사', desc: 'proBNP 혈액검사 · 심초음파(HCM 확인)' },
  ];
  function renderHealth() {
    var wg = D.weightGuide, pg = D.playGuide;
    var h = '';
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🩺</span> 6세 이상, 왜 건강검진이 필수일까?</h2>' +
      '<div class="screen6"><img src="./img/badge-vet-care.jpg" alt="수의사가 이슬이를 진찰하는 일러스트" width="72" height="72">' +
      '<div><strong>6~7세 = 사람 나이 40대!</strong><div class="mini">고양이는 아픔을 숨겨요. 증상이 보일 땐 이미 진행 중일 수 있어요.</div></div></div>' +
      '<ul class="bullet-list"><li>고양이는 <strong>통증·질병을 숨기는 습성</strong>이 있어 겉으로 멀쩡해 보여도 병이 진행 중일 수 있어요.</li>' +
      '<li>중성화한 실내묘도 6~7세부터 신장·갑상선·심장·관절·구강 질환이 조금씩 늘어요.</li>' +
      '<li>검진은 "병 찾기"보다 <strong>매년 같은 항목을 비교하는 추세 보기</strong>가 핵심이에요.</li></ul>' +
      '<div class="nutri-grid" style="margin-top:10px"><div class="nutri-chip"><b>6~10세</b><span>연 1회 검진</span></div><div class="nutri-chip"><b>11세+</b><span>반기(6개월) 1회 검진</span></div></div></div>';

    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🔬</span> 핵심 검사 항목 카드</h2><div class="exam-list">';
    SCREEN_ITEMS.forEach(function (x) {
      h += '<div class="exam-item"><div class="exam-top"><strong>' + esc(x.title) + '</strong></div><p class="exam-desc">' + esc(x.desc) + '</p></div>';
    });
    h += '</div><p class="mini" style="margin-top:8px">※ 모든 항목을 매번 다 하는 게 아니라 기본(혈액·소변·혈압·T4·구강) + 선별(영상·심장)로 나눠 수의사와 정해요.</p></div>';

    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🚨</span> 즉시 병원! 응급 신호</h2><ul class="emergency-list">';
    D.emergencySigns.forEach(function (x) { h += '<li><span>' + esc(x) + '</span></li>'; });
    h += '</ul></div>';

    // 체중 & BCS
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">⚖️</span> 평균 체중 &amp; BCS 9점 체형 체크</h2>' +
      '<p class="section-note">' + esc(wg.headline) + '<br>' + esc(wg.avgWeight) + '</p>' +
      '<div class="bcs-grid" role="group" aria-label="BCS 체형 점수">';
    wg.bcs.forEach(function (b, i) {
      h += '<button type="button" class="bcs-card" aria-pressed="' + (i === 1 ? 'true' : 'false') + '" data-bcs="' + i + '">' +
        '<span class="bcs-range">' + esc(b.range) + '</span><span class="bcs-label">' + esc(b.label) + '</span></button>';
    });
    h += '</div><div class="bcs-detail" id="bcs-detail"></div>' +
      '<h3 class="card-title" style="font-size:1rem;margin-top:12px"><span class="t-emoji">⚠️</span> 과체중·비만의 위험</h3><div class="risk-grid">';
    wg.risks.forEach(function (r) { h += '<div class="risk-card"><b>' + esc(r.name) + '</b><span>' + esc(r.desc) + '</span></div>'; });
    h += '</div><h3 class="card-title" style="font-size:1rem;margin-top:12px"><span class="t-emoji">📉</span> 안전한 감량 원칙</h3><ul class="bullet-list">';
    wg.lossRules.forEach(function (r) { h += '<li>' + esc(r) + '</li>'; });
    h += '</ul>' +
      '<a class="calc-btn" href="' + esc(D.promo.calculator) + '" target="_blank" rel="noopener noreferrer"><span>🧮 고양이 칼로리·음수량 계산기<small>체중 입력으로 하루 필요 열량·물 양을 계산해요</small></span><span>→</span></a></div>';

    // 놀이
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🎣</span> 집에서 하는 사냥 놀이</h2>' +
      '<p class="section-note">사냥 사이클 공식 — ' + esc(pg.routine) + '</p><div class="cycle">';
    pg.cycle.forEach(function (c, i) {
      h += '<div class="cycle-step"><span class="cs-no">' + (i + 1) + '</span><b>' + esc(c.step) + '</b><span>' + esc(c.desc) + '</span></div>';
    });
    h += '</div><ul class="bullet-list" style="margin-top:10px">';
    pg.tips.forEach(function (t) { h += '<li><strong>' + esc(t.title) + '</strong> — ' + esc(t.desc) + '</li>'; });
    h += '</ul></div>';

    h += '<div class="warn-box"><b>🩺 일반 정보 안내</b>' + D.geminiNotes.map(function (n) { return '<div>· ' + esc(n) + '</div>'; }).join('') + '</div>';
    $('#gp-health').innerHTML = h;

    var prev = 1;
    function showBcs(i) {
      prev = i;
      var b = wg.bcs[i];
      var detail = $('#bcs-detail');
      detail.innerHTML = '<h4>' + esc(b.range) + '점 · ' + esc(b.label) + ' <span class="badge ' + (i <= 1 ? 'ev-high' : (i <= 2 ? 'ev-mid' : 'risk-high')) + '">' + esc(b.pct) + '</span></h4><p>' + esc(b.desc) + '</p>' +
        (i >= 2 ? '<p class="mini">BCS 6~7점은 이상 체중 대비 +10~19%, 8~9점은 +20% 이상이에요. 수의사 상담 후 천천히 감량하세요.</p>' : '');
      document.querySelectorAll('#gp-health .bcs-card').forEach(function (c) {
        c.setAttribute('aria-pressed', String(Number(c.getAttribute('data-bcs')) === i));
      });
    }
    $('#gp-health').addEventListener('click', function (e) {
      var b = e.target.closest('[data-bcs]');
      if (b) showBcs(Number(b.getAttribute('data-bcs')));
    });
    showBcs(1);
  }

  /* ── 가이드 : 사료·영양제 ── */
  function evClass(ev) { return ev === '높음' ? 'ev-high' : (ev === '중간' ? 'ev-mid' : 'ev-low'); }
  function renderNutrition() {
    var h = '';
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🐟</span> 모든 나이 공통 — 꼭 필요한 영양소</h2>' +
      '<p class="section-note">고양이는 <strong>완전 육식동물</strong>. 개 사료나 사람 음식으로는 채울 수 없는 필수 성분이 있어요.</p>' +
      '<div class="nutri-grid">' +
      '<div class="nutri-chip"><b>타우린</b><span>부족하면 심장·눈 망막에 문제. 육류·생선에 풍부</span></div>' +
      '<div class="nutri-chip"><b>아라키돈산</b><span>고양이가 스스로 못 만들어요. 동물성 지방에서</span></div>' +
      '<div class="nutri-chip"><b>비타민 A</b><span>베타카로틴 → 비타민 A 전환 불가, 미리 형성된 A 필요</span></div>' +
      '<div class="nutri-chip"><b>충분한 수분</b><span>물 섭취가 적어요. 습식 병행이 좋아요</span></div>' +
      '</div><p class="mini">✔ 주식은 <strong>AAFCO 또는 FEDIAF "완전식"</strong> 표기를 확인하세요. 사료·간식·영양제가 같은 성분을 겹치지 않게 살펴보세요.</p></div>';

    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🍽️</span> 나이대별 사료 선택 기준</h2><div class="disease-list">';
    D.stages.forEach(function (st) {
      h += '<div class="disease-item risk-low"><div class="disease-head"><strong>' + st.emoji + ' ' + esc(st.name) + ' (' + esc(st.age) + ')</strong></div>' +
        '<p class="disease-row"><b>' + esc(st.nutrition.headline) + '</b></p>' +
        '<p class="disease-row"><b>핵심</b>' + st.nutrition.keyNutrients.map(function (k) { return esc(k.name); }).join(' · ') + '</p></div>';
    });
    h += '</div></div>';

    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">💊</span> 검증받은 영양제 가이드</h2>' +
      '<p class="section-note">근거 수준 배지 — <span class="badge ev-high">높음</span> <span class="badge ev-mid">중간</span> <span class="badge ev-low">보조·수의사 상담</span></p><div class="supp-list">';
    D.supplements.forEach(function (s) {
      h += '<div class="supp-item"><div class="supp-head"><strong>' + esc(s.name) + '</strong><span class="badge ' + evClass(s.evidence) + '">근거 ' + esc(s.evidence) + '</span><span class="supp-target">' + esc(s.target) + '</span></div>' +
        '<p class="supp-desc">' + esc(s.desc) + '</p><p class="supp-note">📎 ' + esc(s.evidenceNote) + '</p><p class="supp-caution">⚠️ ' + esc(s.caution) + '</p></div>';
    });
    h += '</div></div>';

    h += '<div class="warn-box"><b>⚠️ 영양제 급여 주의사항</b>' +
      '<div>· 영양제는 의약품이 아닙니다. 종합사료를 잘 먹는 건강한 고양이는 대개 필요 없어요.</div>' +
      '<div>· 지용성 비타민(A·D)·미네랄 중복 과다 주의 — 여러 제품을 겹쳐 먹이지 마세요.</div>' +
      '<div>· <strong>신장·간 질환 고양이는 반드시 수의사 상담 후 급여</strong>. 급여량·기호성·변화를 기록하세요.</div>' +
      D.geminiNotes.map(function (n) { return '<div>· ' + esc(n) + '</div>'; }).join('') + '</div>';

    h += '<div class="card flat" style="margin-top:14px"><h2 class="card-title"><span class="t-emoji">🛒</span> 사료 · 영양제 · 장난감 홍보 슬롯</h2>' +
      '<p class="mini">사료·영양제·장난감 추천 상품은 지금 준비 중이에요. 추천템 탭의 <strong>사료·영양제·장난감</strong> 카테고리에서 링크가 채워지는 대로 바로 보여요.</p>' +
      '<button type="button" class="btn primary wide" data-act-goto="promo" data-cat="food">🛍️ 사료·영양제·장난감 슬롯 보기</button></div>';
    $('#gp-nutrition').innerHTML = h;
    $('#gp-nutrition').addEventListener('click', function (e) {
      var go = e.target.closest('[data-act-goto]');
      if (go) goPromo(go.getAttribute('data-cat') || 'food');
    });
  }

  /* ── 가이드 : 피부·인수공통 ── */
  function renderSkin() {
    var h = '';
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🩹</span> 기본 피부과 질환 5종</h2><div class="skin-grid">';
    D.skinDiseases.forEach(function (s) {
      h += '<div class="skin-item"><div class="skin-head"><strong>' + esc(s.name) + '</strong>' + (s.zoonotic ? '<span class="badge zoo">⚠️ 인수공통</span>' : '') + '</div>' +
        '<p class="skin-row"><b>증상</b>' + esc(s.signs) + '</p>' +
        '<p class="skin-row"><b>원인</b>' + esc(s.cause) + '</p>' +
        '<p class="skin-row"><b>관리</b>' + esc(s.care) + '</p></div>';
    });
    h += '</div><p class="mini" style="margin-top:8px">※ 과도한 그루밍·대칭성 탈모는 알레르기·통증·기생충·호르몬 질환을 먼저 배제한 뒤 심인성으로 판단해요.</p></div>';

    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🤝</span> 사람 ↔ 고양이 인수공통 질병 &amp; 대처법</h2><div class="zoo-grid">';
    D.zoonoses.forEach(function (z) {
      h += '<div class="zoo-item"><div class="zoo-head"><strong>' + esc(z.name) + '</strong><span class="badge zoo">⚠️ 인수공통</span></div>' +
        '<p class="skin-row"><b>전파</b>' + esc(z.how) + '</p><p class="zoo-action"><strong>대처법</strong> · ' + esc(z.action) + '</p></div>';
    });
    h += '</div><p class="mini" style="margin-top:8px">면역저하자·임산부·어린이는 특히 주의하고, 할퀸·물린 상처는 작아 보여도 바로 씻고 상태를 살펴보세요.</p></div>';
    $('#gp-skin').innerHTML = h;
  }

  /* ── 가이드 : 기본 백과 ── */
  function renderWiki() {
    var E = D.encyclopedia;
    var h = '';
    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🐱</span> 주요 품종 7종</h2><p class="section-note">품종마다 생김새뿐 아니라 잘 생기는 질병이 달라요. 우리 아이에게 맞는 관리 포인트를 챙기세요.</p><div class="breed-grid">';
    E.breeds.forEach(function (b) {
      h += '<div class="breed-item"><strong>' + esc(b.name) + '</strong><span class="b-tag">' + esc(b.tag) + '</span><div class="b-size">' + esc(b.size) + '</div>' +
        '<p>' + esc(b.trait) + '</p><p class="b-caution">⚠️ ' + esc(b.caution) + '</p></div>';
    });
    h += '</div></div>';

    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">🎨</span> 털색 재미 상식 — 삼색이는 왜 거의 다 암컷일까?</h2>';
    E.coatFacts.forEach(function (c) {
      h += '<div class="coat-item"><strong>' + esc(c.title) + '</strong><p>' + esc(c.desc) + '</p>' + (c.extra ? '<p class="c-extra">' + esc(c.extra) + '</p>' : '') + '</div>';
    });
    h += '</div>';

    h += '<div class="card"><h2 class="card-title"><span class="t-emoji">♂️♀️</span> 암수 차이 핵심 비교표</h2>' +
      '<table class="compare-table"><thead><tr><th></th><td>수컷 ♂</td><td>암컷 ♀</td></tr></thead><tbody>';
    E.sexCompare.forEach(function (r) {
      h += '<tr><th>' + esc(r.item) + '</th><td>' + esc(r.male) + '</td><td>' + esc(r.female) + '</td></tr>';
    });
    h += '</tbody></table><div class="compare-mobile">';
    E.sexCompare.forEach(function (r) {
      h += '<div class="cm-item"><b>' + esc(r.item) + '</b><div class="cm-row"><span>♂ 수컷</span>' + esc(r.male) + '</div><div class="cm-row"><span>♀ 암컷</span>' + esc(r.female) + '</div></div>';
    });
    h += '</div><p class="mini" style="margin-top:8px">※ 수컷 요로폐색은 유전이 아니라 <strong>해부학적 요인(요도가 가늘고 김) + 수분 부족·비만·스트레스</strong> 같은 생활 요인이 함께 작용해요. 삼색이·치즈태비 성비는 X염색체 유전 방식 때문이에요.</p></div>';
    $('#gp-wiki').innerHTML = h;
  }

  /* ── 추천템 ── */
  var currentPromoCat = 'all';
  var PROMO_CATS = [
    { key: 'all', label: '맞춤 추천' },
    { key: 'fountain', label: '급수기' },
    { key: 'litter', label: '모래' },
    { key: 'scratching', label: '스크래쳐' },
    { key: 'feeder', label: '급식기' },
    { key: 'toilet', label: '화장실' },
    { key: 'carrier', label: '이동장' },
    { key: 'food', label: '사료·영양제·장난감' }
  ];
  var SLOTS = [
    { cat: 'food', emoji: '🍽️', title: '사료', desc: '나이대별·처방식 사료 홍보 슬롯' },
    { cat: 'supp', emoji: '💊', title: '영양제', desc: '오메가-3·유산균·덴탈 등 영양제 홍보 슬롯' },
    { cat: 'toy', emoji: '🧶', title: '장난감', desc: '낚싯대·퍼즐피더·카샤카샤 장난감 홍보 슬롯' }
  ];
  function renderPromo() {
    var topNotice = $('#promo-notice-top');
    topNotice.className = 'promo-notice strong';
    topNotice.innerHTML = '📢 ' + esc(D.promo.disclosure);
    $('#promo-notice-bottom').innerHTML = '📢 ' + esc(D.promo.disclosure);
    var ch = '';
    PROMO_CATS.forEach(function (c) {
      ch += '<button type="button" class="chip" aria-pressed="' + (c.key === currentPromoCat ? 'true' : 'false') + '" data-pcat="' + c.key + '">' + (CAT_EMOJI[c.key] ? CAT_EMOJI[c.key] + ' ' : '') + esc(c.label) + '</button>';
    });
    $('#promo-cats').innerHTML = ch;

    var grid = $('#promo-grid');
    var html = '';
    var list = D.promo.products.filter(function (p) { return currentPromoCat !== 'all' && p.cat === currentPromoCat; });

    var slotHtml = '';
    if (currentPromoCat === 'food') {
      var promos = PROMO_PRODUCTS.filter(function (p) {
        return (p.cat === 'food' || p.cat === 'supp' || p.cat === 'toy') && p.name;
      });
      if (promos.length) {
        promos.forEach(function (p) {
          var label = p.cat === 'food' ? '사료' : (p.cat === 'supp' ? '영양제' : '장난감');
          html += '<article class="prod-card"><div class="prod-top"><span class="prod-name">' + esc(p.name) + '</span><span class="prod-price">' + esc(p.price || '') + '</span></div>' +
            '<div class="prod-meta"><span class="badge lv">' + esc(label) + '</span>' + (p.rating ? '<span>★ ' + esc(p.rating) + '</span>' : '') + (p.desc ? '<span>' + esc(p.desc) + '</span>' : '') + '</div>' +
            '<div class="prod-actions">' +
            (p.link ? '<a class="btn primary coupang-link" href="' + esc(p.link) + '" target="_blank" rel="sponsored noopener" data-affiliate="coupang">🛒 쿠팡에서 보기</a>' : '') +
            (p.review ? '<a class="btn" href="' + esc(p.review) + '" target="_blank" rel="noopener noreferrer">📝 티스토리 리뷰</a>' : '') +
            '</div></article>';
        });
      }
      if (promos.length < 3) {
        var need = 3 - promos.length;
        for (var i = 0; i < SLOTS.length && need > 0; i++) {
          var s = SLOTS[i];
          var have = promos.some(function (p) { return p.cat === s.cat; });
          if (have) continue;
          slotHtml += '<div class="prod-slot"><div class="slot-emoji">' + s.emoji + '</div><b>' + esc(s.title) + '</b><span class="mini">준비 중 · 홍보 상품 등록 슬롯</span><p class="mini">' + esc(s.desc) + '</p></div>';
          need--;
        }
      }
      if (slotHtml) slotHtml = '<div class="slot-grid">' + slotHtml + '</div>';
    }
    // '사료·영양제·장난감'에서는 슬롯을 먼저
    if (currentPromoCat === 'food') html += slotHtml;

    // '맞춤 추천'(all) — 18종 전체 대신 나이·결과 맞춤 핵심 3개만 노출하고 나머지는 티스토리 블로그로 보낸다
    if (currentPromoCat === 'all') {
      var recStageId = (quick && quick.stageId) ? quick.stageId : (selectedAge || 'adult');
      var recWrongCats = (quick && quick.wrongCats) ? quick.wrongCats : [];
      var coreRecs = buildRecommendations(recStageId, recWrongCats);
      html += '<div class="promo-all">' +
        '<p class="section-note">' + esc(stageById(recStageId).name) + ' 기준 <strong>핵심 3개</strong>만 골랐어요. 나머지 추천템과 솔직 리뷰는 티스토리 블로그에서 이어서 보세요.</p>' +
        '<div class="rec-grid">' + coreRecs.map(recCardHtml).join('') + '</div>' +
        '<div class="fb-actions"><a class="btn blog-more" href="' + BLOG_URL + '" target="_blank" rel="noopener noreferrer">📝 추천템·리뷰 더 보기 · 티스토리 블로그 →</a></div>' +
        '</div>';
    }

    list.forEach(function (p) {
      html += '<article class="prod-card">' +
        '<div class="prod-top"><span class="prod-name">' + esc(p.name) + '</span><span class="prod-price">' + esc(p.price) + '</span></div>' +
        '<div class="prod-meta"><span class="badge lv">' + (CAT_EMOJI[p.cat] || '') + ' ' + esc(CAT_LABEL[p.cat] || '') + '</span>' + (p.rating ? '<span>★ ' + esc(p.rating) + '</span>' : '') + '</div>' +
        '<div class="prod-actions">' +
        (p.link
          ? '<a class="btn primary coupang-link" href="' + esc(p.link) + '" target="_blank" rel="sponsored noopener" data-affiliate="coupang">🛒 쿠팡에서 보기</a>'
          : '<span class="btn ghost" aria-disabled="true" style="opacity:.6">🛒 쿠팡 링크 준비 중</span>') +
        (p.review ? '<a class="btn" href="' + esc(p.review) + '" target="_blank" rel="noopener noreferrer">📝 티스토리 리뷰</a>' : '') +
        '</div></article>';
    });
    if (!html) html = '<div class="prod-slot"><div class="slot-emoji">🐾</div><b>준비 중이에요</b></div>';
    grid.innerHTML = html;

    // 티스토리 심층리뷰 6편
    var rv = '';
    D.promo.reviews.forEach(function (r) {
      rv += '<a class="review-item" href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer"><span class="rv-no">/' + r.no + '</span><span>' + esc(r.title) + '</span><span class="rv-go">열기 →</span></a>';
    });
    $('#promo-reviews').innerHTML = rv;
  }
  $('#promo-cats').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pcat]'); if (b) { currentPromoCat = b.getAttribute('data-pcat'); renderPromo(); }
  });

  /* ── 탭 전환 ── */
  function switchTab(name) {
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.setAttribute('aria-selected', String(on));
    });
    ['quiz', 'guide', 'promo'].forEach(function (k) {
      $('#panel-' + k).classList.toggle('active', k === name);
    });
    try { sessionStorage.setItem('quiz_tab', name); } catch (e) {}
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  document.querySelectorAll('.tab-btn').forEach(function (b) {
    b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
  });
  function goGuide(sub, stageId) {
    if (stageId) currentStage = stageId;
    guideSub = sub || 'stage';
    switchTab('guide');
    renderGuideSubnav();
    if (guideSub === 'stage') renderStage();
  }
  function goPromo(cat) {
    currentPromoCat = cat || 'all';
    switchTab('promo');
    renderPromo();
  }

  /* ── 개인정보처리방침 · 문의 모달 ── */
  var pmask = $('#privacy-mask');
  function openPrivacy(which) {
    if (!pmask) return;
    pmask.classList.add('show');
    var body = $('#privacy-body');
    if (body) {
      body.scrollTop = 0;
      if (which === 'contact') {
        var t = $('#pv-contact');
        if (t) body.scrollTop = Math.max(0, t.offsetTop - body.offsetTop - 8);
      }
    }
  }
  function closePrivacy() { if (pmask) pmask.classList.remove('show'); }
  var btnPrivacy = $('#btn-privacy');
  if (btnPrivacy) btnPrivacy.addEventListener('click', function () { openPrivacy('privacy'); });
  var btnContact = $('#btn-contact');
  if (btnContact) btnContact.addEventListener('click', function () { openPrivacy('contact'); });
  var pclose = $('#privacy-close');
  if (pclose) pclose.addEventListener('click', closePrivacy);
  if (pmask) pmask.addEventListener('click', function (e) { if (e.target === pmask) closePrivacy(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePrivacy(); });

  /* ── 시작 ── */
  renderHeader();
  renderSide();
  renderModes();
  renderQuiz();
  renderGuideSubnav();
  renderStage();
  renderHealth();
  renderNutrition();
  renderSkin();
  renderWiki();
  renderPromo();
  renderAgePicker();
  setQuizView('entry');
  var savedTab = null;
  try { savedTab = sessionStorage.getItem('quiz_tab'); } catch (e) {}
  if (savedTab === 'guide' || savedTab === 'promo') switchTab(savedTab);
})();
