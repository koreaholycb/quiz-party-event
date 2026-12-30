// 큰 화면(무대) 그리기: 관리자 화면의 미리보기와 빔프로젝터 화면(screen.html)이 같이 써요.
// 무대 부분의 모양(HTML)은 STAGE_HTML 에 있어요. 두 화면이 똑같이 보이도록 여기 한 곳만 고치면 돼요.
(function () {
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STAGE_HTML = `
  <div class="card stage" id="stage">
    <div id="sLobby" hidden>
      <div class="lb-qr"><div id="qrBox"></div><div class="lb-url" id="qrUrl"></div></div>
      <div class="lb-info">
        <img class="lb-logo" src="/brand/hi-arcade-logo-dark-web.webp" alt="2026 제1회 HI 오락실">
        <ol class="lb-steps">
          <li><b>휴대폰 카메라로</b><br>QR 코드를 찍고 접속해 주세요</li>
          <li><b>성을 포함한 전체 이름</b>을<br>입력해 주세요 <span class="lb-eg">(예: 홍길동)</span></li>
          <li>입장 후 화면을 켠 채로<br>잠시 기다려 주세요</li>
        </ol>
        <div class="lb-count" id="lbCount"></div>
      </div>
    </div>
    <img id="sPoster" alt="" hidden>
    <div id="sProg"></div>
    <div id="sHint"></div>
    <div id="sPics" hidden><img id="sImg" alt=""><img id="sImg2" alt="" hidden><img id="sImg3" alt="" hidden></div>
    <div id="sBig"></div>
    <ol id="sRules" class="intro-rules" hidden></ol>
    <div id="sWin"></div>
    <div id="sVote" hidden></div>
    <div class="track" id="qt" hidden><div id="bar"></div></div>
    <div id="sNote"></div>
    <div id="lanes"></div>
  </div>
  <div class="card" id="rankcard" hidden>
    <h2 id="rkT"></h2>
    <div id="podium"></div>
    <div id="rkDraw" hidden>
      <div class="dr-label" id="drLabel"></div>
      <div class="dr-card" id="drCard"><div class="dr-n" id="drN"></div><div class="dr-name" id="drName"></div></div>
      <div class="dr-chips" id="drChips"></div>
    </div>
    <div id="rfOut" hidden></div>
    <div id="rkMore" hidden>
      <b>전체 순위</b>
      <div class="scroll"><ol id="rkList"></ol></div>
    </div>
  </div>`;
const medal = i => ['🥇', '🥈', '🥉'][i] || i + 1;
const COLORS = ['#ff5d5d', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#14b8a6', '#ec4899', '#84cc16', '#06b6d4', '#f97316', '#6366f1', '#eab308'];
const colorOf = id => COLORS[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
// 달리는 사람: 앞으로 기운 몸, 무릎·팔꿈치가 굽는 다리와 팔. 반대쪽 팔다리가 엇갈려 움직여요 (애니메이션은 stage.css)
const runner = c => `<svg viewBox="0 0 64 84" aria-hidden="true">
<g class="rb">
 <g class="ua a2"><path d="M35 25 L35 37" stroke="#9b6a4a" stroke-width="5.5" stroke-linecap="round"/><g class="fa"><path d="M35 37 L35 47" stroke="#9b6a4a" stroke-width="5" stroke-linecap="round"/></g></g>
 <g class="th l2"><path d="M30 47 L30 64" stroke="#14213d" stroke-width="7.5" stroke-linecap="round"/><g class="sh"><path d="M30 64 L30 79" stroke="#c9875f" stroke-width="5.5" stroke-linecap="round"/><path d="M28 80 h9" stroke="#14213d" stroke-width="5" stroke-linecap="round"/></g></g>
 <path d="M30 47 L35 25" stroke="#12122b" stroke-width="15" stroke-linecap="round"/>
 <path d="M30 47 L35 25" stroke="${c}" stroke-width="11" stroke-linecap="round"/>
 <rect x="28.5" y="31" width="7" height="6" rx="1" fill="#fff" transform="rotate(13 32 34)"/>
 <path d="M26.5 45 h8 l-1 6 h-7z" fill="#14213d"/>
 <g class="th l1"><path d="M30 47 L30 64" stroke="#1b2b4f" stroke-width="7.5" stroke-linecap="round"/><g class="sh"><path d="M30 64 L30 79" stroke="#e0a27a" stroke-width="5.5" stroke-linecap="round"/><path d="M28 80 h9" stroke="#ec2127" stroke-width="5" stroke-linecap="round"/></g></g>
 <circle cx="38" cy="13" r="8.5" fill="#f0b98d" stroke="#12122b" stroke-width="2"/>
 <path d="M29.5 12 a8.5 8.5 0 0 1 17 -1.5 c-4 -1 -8 1 -10 0 c-2 -1 -5 1 -7 1.5z" fill="#2b1d14"/>
 <circle cx="42" cy="13.5" r="1.3" fill="#12122b"/>
 <g class="ua a1"><path d="M35 25 L35 37" stroke="#e0a27a" stroke-width="5.5" stroke-linecap="round"/><g class="fa"><path d="M35 37 L35 47" stroke="#e0a27a" stroke-width="5" stroke-linecap="round"/></g></g>
</g></svg>`;
const laneEls = {}, LANE = {};
function clearLanes() { for (const id of Object.keys(laneEls)) { laneEls[id].remove(); delete laneEls[id]; delete LANE[id]; } }

// 달리기: 끝이 없는 트랙. 땅이 뒤로 흘러가서 계속 앞으로 달리는 것처럼 보여요.
// 1등이 오른쪽에 서고, 터치가 적을수록 뒤(왼쪽)로 처져요. 땅이 흐르는 속도는 그 사람의 터치 속도예요.
function drawLanes(d) {
  const ids = d.raceTop.map(p => p.id), now = performance.now();
  for (const id of Object.keys(laneEls)) if (!ids.includes(id)) { laneEls[id].remove(); delete laneEls[id]; delete LANE[id]; }
  const lead = d.raceTop.length ? d.raceTop[0].taps : 0;
  d.raceTop.forEach((p, i) => {
    let el = laneEls[p.id];
    if (!el) {
      el = laneEls[p.id] = document.createElement('div'); el.className = 'lane';
      el.innerHTML = `<b></b><div class="t"><i class="r runner">${runner(colorOf(p.id))}</i></div>`;
      $('lanes').appendChild(el);
      LANE[p.id] = { x: 0, speed: 0, target: 0, taps: p.taps, at: now };
    }
    const L = LANE[p.id];
    if (now - L.at > 150) {
      L.target = d.phase === 'race' ? Math.max((p.taps - L.taps) / ((now - L.at) / 1000), 0) : 0;
      L.taps = p.taps; L.at = now;
    }
    el.style.order = i;
    el.querySelector('b').textContent = `${medal(i)} ${p.name}`;
    // 위치는 1등 대비 비율로 좁은 구간(64%~88%) 안에서만 움직여요. 순위 차이가 커도 끝까지 엇비슷하게 달리는 것처럼 보여요.
    el.querySelector('.r').style.left = (64 + 24 * (lead ? Math.min(p.taps / lead, 1) : 1)) + '%';
  });
}
let podKey = '';
let drKey = '';
function drawLucky(d) {   // 행운의 등수 추첨: "27등!" → (진행) → 이름 공개, 뽑힌 사람은 아래에 쌓여요
  const on = d.rankStep === 3; $('rkDraw').hidden = !on; $('rankcard').classList.toggle('is-draw', on);
  if (!on) return;
  $('rkT').textContent = '🎁 행운의 등수 추첨!';   // 추첨 중에는 시상대를 숨기고 추첨 화면만 크게
  const c = d.drawCur, k = JSON.stringify([c, d.draws.length]);
  if (k === drKey) return; drKey = k;
  const done = d.draws.length >= d.drawN;
  $('drLabel').textContent = done ? `🎉 행운의 주인공 ${d.drawN}명을 모두 뽑았어요!` : !c ? `오늘의 행운의 주인공 ${d.drawN}명! 곧 등수를 뽑아요` : `${d.draws.length + (c.shown ? 0 : 1)}번째 행운의 주인공 (${d.drawN}명 중)`;
  $('drCard').hidden = !c;
  if (c) {
    $('drN').textContent = `${c.n}등!`;
    $('drName').textContent = c.shown ? c.name : '???';
    $('drCard').classList.toggle('open', !!c.shown);
    $('drCard').classList.remove('pop'); void $('drCard').offsetWidth; $('drCard').classList.add('pop');
  }
  $('drChips').innerHTML = d.draws.map(x => `<span class="dr-chip"><b>${x.n}등</b> ${esc(x.name)}</span>`).join('');
}
function drawPodium(d) {   // 3등 → 2등 → 1등 순서로 한 명씩 공개해요 (아직 공개 전이면 ❓)
  const top = d.board.slice(0, 3), key = d.phase + '|' + d.rankStep + '|' + top.map(p => p.name + p.score).join(',');
  if (key === podKey) return; podKey = key;   // 바뀐 게 없으면 다시 그리지 않아요 (공개 효과가 반복되지 않게)
  const card = r => {
    const at = { 1: 4, 2: 2, 3: 1 }[r], shown = d.rankStep >= at, p = top[r - 1];   // 3등(1단계) → 2등(2단계) → 행운 추첨(3단계) → 1등(4단계)
    const cls = 'pod p' + r + (shown ? '' : ' q') + (shown && d.rankStep === at ? ' new' : '');
    return `<div class="${cls}"><div class="m">${shown ? ['🥇', '🥈', '🥉'][r - 1] : '❓'}</div><div class="n">${shown ? (p ? esc(p.name) : '—') : r + '등'}</div><div class="s">${shown && p ? `${p.score}점` : ''}</div></div>`;
  };
  $('podium').innerHTML = card(2) + card(1) + card(3);
}
let voteKey = '';
const lineLen = t => Math.max(...String(t).split('\n').map(l => [...l].reduce((n, c) => n + (c === ' ' ? .4 : 1), 0)), 4);   // 가장 긴 줄의 글자 수 (띄어쓰기는 좁게)
function drawVote(d) {   // A/B 두 칸. 공개 전에는 몇 명이 골랐는지만, 공개되면 막대가 차오르고 소수파가 반짝여요
  const r = d.vres, rev = d.phase === 'voteReveal';
  $('sBig').textContent = d.q.q; $('sBig').style.setProperty('--n', Math.max([...d.q.q].length, 6));   // 질문 길이에 맞춰 한 줄에 들어가게
  $('sNote').textContent = rev ? '' : d.phase === 'vote' ? `더 적게 고른 쪽이 정답! · ${d.voted}명 선택 완료` : `시간 종료! ${d.voted}명이 골랐어요 · 곧 결과를 공개해요`;
  $('sWin').textContent = rev ? (r.win.length === 2 ? '동수! 양쪽 모두 점수를 받아요 🎉' : r.win.length ? `🎉 소수파는 ${r.win[0]}! (${r.win[0] === 'A' ? r.ca : r.cb}명)` : '아무도 선택하지 않았어요') : '';
  const key = d.phase + d.qn + (rev ? r.ca + ':' + r.cb : d.voted);
  if (key === voteKey) return; voteKey = key;
  const tot = rev ? Math.max(r.ca + r.cb, 1) : 1;
  $('sVote').innerHTML = ['A', 'B'].map(k => {
    const n = rev ? (k === 'A' ? r.ca : r.cb) : 0, win = rev && r.win.includes(k);
    return `<div class="vcol ${rev ? (win ? 'win' : 'lose') : ''}"><div class="vl">${k}</div><div class="vt" style="--m:${lineLen(k === 'A' ? d.q.a : d.q.b)}">${esc(k === 'A' ? d.q.a : d.q.b)}</div>
      <div class="vbarw"><div class="vfill" data-h="${rev ? Math.round(n / tot * 100) : 0}"></div></div>
      <div class="vn">${rev ? `${n}명 (${Math.round(n / tot * 100)}%)` : '?'}</div></div>`;
  }).join('');
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelectorAll('#sVote .vfill').forEach(e => e.style.height = e.dataset.h + '%')));
}
let lastFrame = performance.now();
const TRACK_TILE = 140;   // 트랙 거리 표시 간격(px): stage.css 와 같아야 해요
function frame(t) {
  const dt = Math.min((t - lastFrame) / 1000, 0.1); lastFrame = t;
  for (const id in LANE) {
    const L = LANE[id], el = laneEls[id]; if (!el) continue;
    L.speed += (L.target - L.speed) * Math.min(dt * 3, 1);
    L.x = (L.x + L.speed * 45 * dt) % TRACK_TILE;
    el.querySelector('.t').style.backgroundPosition = `${-L.x}px calc(100% - 6px), 0 0, ${-L.x}px 0, 0 0`;   // 거리 표시와 바닥 무늬가 뒤로 흘러가요
    const r = el.querySelector('.r'); r.classList.toggle('run', L.speed > 0.4);
    const dur = Math.max(0.28, Math.min(0.75, 0.78 - L.speed * 0.04));   // 빨리 누를수록 발걸음도 빨라져요
    if (Math.abs(dur - (L.dur || 0)) > 0.04) { L.dur = dur; r.style.setProperty('--dur', dur.toFixed(2) + 's'); }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

let last = null, lastQn = -1, raceEndAt = 0, listKey = '', findKey = '';
function markFound(d) {   // 관리자가 등수를 고르면 그 사람을 크게 보여주고, 목록에서도 표시해요 (경품 추첨용)
  const n = d.find, p = n && d.board[n - 1], box = $('rfOut');
  document.querySelectorAll('#rkList li.hit').forEach(el => el.classList.remove('hit'));
  box.hidden = !n || d.rankStep < 5;   // 시상대 발표 중에는 숨기고, 전체 순위에서만 보여요
  if (!n) return;
  box.innerHTML = p ? `<span class="fr">🎁 ${n}등</span><span class="fn">${esc(p.name)}</span><span class="fs">${p.score}점</span>` : `<span class="fr">${n}등</span><span class="fs">해당 등수가 없어요</span>`;
  const el = $('rr' + n);
  if (el) { el.classList.add('hit'); if (findKey !== String(n)) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  findKey = String(n);
}
let qrFor = '';
function drawQR() {   // 참가자 접속 주소(이 서버의 첫 화면)를 QR 코드로 그려요
  const url = location.origin + '/';
  if (qrFor === url || typeof qrcode !== 'function') return;
  qrFor = url;
  const q = qrcode(0, 'M'); q.addData(url); q.make();
  $('qrBox').innerHTML = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  $('qrUrl').textContent = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}
function render(d) {
  last = d;
  const isRank = d.phase === 'finalRank', isImg = ['img', 'imgWon', 'imgReveal'].includes(d.phase), isVote = ['vote', 'voteWait', 'voteReveal'].includes(d.phase);
  $('stage').hidden = isRank; $('rankcard').hidden = !isRank;
  $('qt').hidden = d.phase !== 'quiz' && d.phase !== 'vote'; $('sVote').hidden = !isVote;
  $('sImg').hidden = !isImg; $('sPics').hidden = !isImg;
  const imgs = isImg && d.phase !== 'imgReveal' && d.q.imgs || [];   // 문제 사진 + 공개된 힌트 사진들 (나란히)
  [['sImg2', 1], ['sImg3', 2]].forEach(([id, k]) => { const u = imgs[k]; $(id).hidden = !u; if (u && $(id).dataset.u !== u) { $(id).dataset.u = u; $(id).src = u; } });
  $('sPics').classList.toggle('n2', imgs.length === 2); $('sPics').classList.toggle('n3', imgs.length === 3);
  if (imgs[0] && $('sImg').dataset.u !== imgs[0]) { $('sImg').dataset.u = imgs[0]; $('sImg').src = imgs[0]; $('sImg').classList.remove('swap'); void $('sImg').offsetWidth; $('sImg').classList.add('swap'); }   // 한 장씩 바뀌는 문제: 다음 사진으로 교체
  $('sRules').hidden = d.phase !== 'intro';
  const lobby = d.phase === 'idle' && !d.lobbyDone, ready = d.phase === 'ready';
  $('sLobby').hidden = !lobby; $('stage').classList.toggle('is-lobby', lobby); $('stage').classList.toggle('is-ready', ready);
  if (lobby) { drawQR(); $('lbCount').textContent = `지금 ${d.total}명 입장했어요`; }
  $('sPoster').hidden = !ready; if (ready && !$('sPoster').src) $('sPoster').src = '/poster.jpg'; $('stage').classList.toggle('is-intro', d.phase === 'intro');
  $('stage').classList.toggle('is-quiz', ['quiz', 'quizWait', 'quizReveal'].includes(d.phase));   // 초성 퀴즈: 글씨를 크게
  $('stage').classList.toggle('is-vote', ['vote', 'voteWait', 'voteReveal'].includes(d.phase));   // 다수결: 글씨를 크게
  const imgCat = (d.phase === 'img' || d.phase === 'quiz') && d.q && d.q.hidden;   // 카테고리 먼저 보여주는 3초 (이미지 게임·초성 퀴즈)
  $('stage').classList.toggle('is-imgcat', !!imgCat);
  $('stage').classList.toggle('is-img', !imgCat && (d.phase === 'img' || d.phase === 'imgWon'));   // 이미지 문제: 사진만 크게
  $('stage').classList.toggle('is-imgrev', d.phase === 'imgReveal');                   // 정답 공개: 왼쪽 사진 + 오른쪽 정답·정답자
  $('sProg').textContent = d.q ? (d.practice ? `연습 문제 ${d.qn} (점수 없음)` : `${d.qn}/${d.qTotal}번째 문제`) : ''; $('sHint').textContent = d.q && d.q.hint ? '🏷️ ' + d.q.hint : ''; $('sWin').textContent = '';
  if (d.phase === 'intro' && d.intro) {   // 게임 준비 화면: 이번 게임과 규칙
    const t = d.intro;
    $('sProg').textContent = `GAME ${t.no} / ${t.total}`; $('sBig').textContent = `${t.icon} ${t.name}`; $('sNote').textContent = '곧 시작해요!';
    const k = t.key + t.rules.join('|');
    if ($('sRules').dataset.k !== k) { $('sRules').dataset.k = k; $('sRules').innerHTML = t.rules.map(r => `<li>${esc(r)}</li>`).join(''); }
  }
  if (ready) { $('sHint').textContent = '입장 완료!'; $('sBig').textContent = `${d.total}명이 함께해요`; $('sNote').textContent = '잠시 후 첫 번째 게임을 시작합니다'; }
  if (d.phase === 'idle') { $('sBig').innerHTML = '<img class="big-logo" src="/brand/hi-arcade-logo-dark-web.webp" alt="2026 제1회 HI 오락실">'; $('sNote').textContent = d.nextGame ? `곧 시작해요! 첫 게임: ${d.nextGame}` : '곧 시작해요!'; }
  if (['quiz', 'quizWait', 'quizReveal'].includes(d.phase)) $('sBig').style.setProperty('--n', Math.max([...((d.phase === 'quizReveal' ? d.q.answer : d.q.q) || '')].length, 2));   // 글자 수에 맞춰 화면 폭을 넘지 않게
  if (d.phase === 'quiz') { $('sBig').textContent = d.q.q; $('sNote').textContent = '정답을 입력해 주세요!'; }
  if (d.phase === 'quiz' && d.q.hidden) {   // 초성 공개 전: 카테고리와 남은 초
    const k = 'quiz' + d.qn; if (catKey !== k) { catKey = k; catAt = Date.now() + d.q.showIn; }
    $('sHint').textContent = '이번 문제는'; $('sBig').textContent = `<${d.q.hint}>`; catTick('문제');
  }
  if (d.phase === 'quizWait') { $('sBig').textContent = d.q.q; $('sNote').textContent = '시간 종료! 곧 정답을 공개해요'; }
  if (d.phase === 'quizReveal') { $('sBig').textContent = d.q.answer; $('sWin').textContent = d.winner ? '🥇 가장 빨리 맞힌 사람: ' + d.winner : '아무도 맞히지 못했어요'; $('sNote').textContent = d.correctN ? `${d.correctN}명이 맞혔어요` : ''; }
  if (isImg) {
    const main = d.phase !== 'imgReveal' && d.q.imgs && d.q.imgs[0] || d.q.img;   // 지금 보여줄 큰 사진 (한 장씩 바뀌는 문제는 현재 힌트)
    if ($('sImg').dataset.u !== main) { $('sImg').dataset.u = main; $('sImg').src = main; }
    $('sBig').textContent = d.phase === 'imgReveal' ? d.q.answer : d.phase === 'imgWon' ? '🎉 정답자 등장!' : '';
    if (d.phase === 'imgReveal' && !d.offline) $('sWin').textContent = d.winner ? '🎉 정답자가 나왔어요!' : '정답자가 없었어요';   // 이미지 게임: 누가 맞혔는지는 공개하지 않아요
    $('sNote').textContent = d.offline
      ? (d.phase === 'img' ? '정답을 말로 외쳐 주세요! (제한시간 없음)' : d.awards.length ? '🥇 득점: ' + d.awards.map(a => a.name).join(', ') : '정답이 공개됐어요')
      : d.phase === 'imgReveal' ? '' : d.phase === 'imgWon' ? '곧 정답을 공개해요' : '정답을 입력해 주세요! (제한시간 없음)';
    if (d.practice && d.phase === 'img') $('sNote').textContent = '📝 연습 문제 · ' + $('sNote').textContent;
    if (!d.practice && d.qn === 1 && d.phase === 'img') $('sNote').textContent = '🎯 본 게임 시작! ' + $('sNote').textContent;
    if (d.phase === 'img' && d.q.hidden) {   // 사진 공개 전: <카테고리>와 남은 초
      const k = d.qn + '|' + d.q.cat; if (catKey !== k) { catKey = k; catAt = Date.now() + d.q.showIn; }
      $('sHint').textContent = '이번 문제는'; $('sBig').textContent = `<${d.q.cat}>`; catTick();
    }
  }
  if (isVote) drawVote(d);
  if ((d.phase === 'quiz' || d.phase === 'vote') && !(d.q && d.q.hidden) && lastQn !== d.phase + d.qn) {   // 제한시간 막대 (초성은 공개된 뒤부터)
    lastQn = d.phase + d.qn;
    const b = $('bar'); b.style.transition = 'none'; b.style.width = (d.left / (d.sec * 1000) * 100) + '%';
    requestAnimationFrame(() => requestAnimationFrame(() => { b.style.transition = `width ${d.left}ms linear`; b.style.width = '0'; }));
  }
  if (d.phase === 'raceCount') { clearLanes(); $('sBig').textContent = '달리기 준비!'; $('sNote').textContent = '휴대폰의 TAP 버튼을 빠르게 눌러요!'; }
  if (d.phase === 'race') {
    raceEndAt = Date.now() + d.raceLeft;
    $('sNote').textContent = d.raceElapsed < d.raceHide * 1000 ? '누가 앞서 갈까요? 👀 잠시 뒤 1~5등이 공개돼요' : '1~5등만 보여요!';
  }
  if (d.phase === 'raceEnd') { $('sBig').textContent = '달리기 끝!'; $('sNote').textContent = ''; }
  if (d.phase === 'gameEnd') { $('sBig').textContent = '잠시 쉬어 가요 ☕'; $('sNote').textContent = d.nextGame ? `다음 게임: ${d.nextGame}` : '모든 게임이 끝났어요! 곧 최종 순위를 발표해요'; }
  if (d.phase === 'race') drawLanes(d);   // 달리기가 끝나면 이름과 순위는 숨기고 "달리기 끝!"만 보여요
  else if (Object.keys(laneEls).length && d.phase !== 'raceCount') clearLanes();
  if (isRank) {   // 3등 → 2등 → 1등 시상대 → 전체 순위
    $('rkT').textContent = '🏆 최종 순위';
    $('rkMore').hidden = d.rankStep < 5;
    drawLucky(d);
    const key = d.board.map(p => p.id + ':' + p.score + ':' + p.name).join('|');
    if (key !== listKey) {
      listKey = key;
      $('rkList').innerHTML = d.board.map((p, i) =>
        `<li id="rr${i + 1}" class="${i < 3 ? 'hi' : ''}"><b>${i < 3 ? medal(i) : i + 1}</b> ${esc(p.name)}<span class="r2">${p.score}점</span></li>`).join('') || '<p class="mut">참가자가 없어요</p>';
      findKey = '';
    }
    markFound(d);
    drawPodium(d);
  }
}
let catKey = '', catAt = 0;
const catTick = (what = '사진이') => { $('sNote').textContent = `${Math.max(1, Math.ceil((catAt - Date.now()) / 1000))}초 뒤 ${what === '문제' ? '문제가' : what} 공개돼요!`; };
setInterval(() => { if (last && (last.phase === 'img' || last.phase === 'quiz') && last.q && last.q.hidden) catTick(last.phase === 'quiz' ? '문제' : undefined); }, 200);
setInterval(() => { if (last && last.phase === 'race') $('sBig').textContent = '🏃 ' + Math.max(0, Math.ceil((raceEndAt - Date.now()) / 1000)) + '초'; }, 200);

window.Stage = { mount: el => { el.innerHTML = STAGE_HTML; }, render, get last() { return last; } };
})();
