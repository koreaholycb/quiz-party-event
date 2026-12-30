const express = require('express'), http = require('http'), crypto = require('crypto'), path = require('path'), { Server } = require('socket.io');
const { CHO } = require('./questions');
const { VOTES } = require('./votes');   // 다수결 눈치 게임 문제 목록
const fs = require('fs');
// 이미지 게임 폴더: image-game/quiz.js 가 있으면 그 폴더를, 폴더가 한 겹 더 들어가 있으면(image-game/image-game) 안쪽 폴더를 써요
const IMG_ROOT = [path.join(__dirname, 'image-game'), path.join(__dirname, 'image-game', 'image-game')]
  .find(d => fs.existsSync(path.join(d, 'quiz.js'))) || path.join(__dirname, 'image-game');
const { IMGS: IMGS_ALL } = require(path.join(IMG_ROOT, 'quiz.js'));   // 이미지 게임 문제 목록
const IMG_MAX = 10;   // 본 문제를 위에서부터 몇 개만 낼지 (0이면 quiz.js 전체). 연습 문제는 항상 나와요.
let _n = 0;
const IMGS = IMGS_ALL.filter(c => c.practice || !IMG_MAX || ++_n <= IMG_MAX);
console.log('이미지 게임 폴더:', IMG_ROOT);
// 사진 파일 찾기: quiz.js 에 q01 처럼 확장자 없이 적어도, q01.jpg / .png / .webp … 중 올린 사진을 알아서 찾아요.
// 진짜 사진이 있으면 그걸 쓰고, 없으면 리허설용 예시 그림(.svg)을 써요.
const IMG_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'svg'];
function imgFile(name) {
  const files = fs.readdirSync(IMG_ROOT), base = String(name).replace(/\.(jpe?g|png|webp|gif|avif|svg)$/i, '').toLowerCase();
  if (files.includes(name)) return name;
  for (const e of IMG_EXTS) { const f = files.find(x => x.toLowerCase() === base + '.' + e); if (f) return f; }
  return name;
}
let _p = 0, _r = 0;
const IMG_LABELS = IMGS.map(c => c.practice ? `연습 ${++_p}` : `문제 ${++_r}`);
const PRACTICE_N = IMGS.filter(c => c.practice).length;
const ansName = c => c.answerImg || String(c.img).replace(/\.(jpe?g|png|webp|gif|avif|svg)$/i, '') + '-1';   // 정답확인용 사진 (없으면 q01 → q01-1)
const imgBad = f => !fs.existsSync(path.join(IMG_ROOT, f)) || /\.svg$/i.test(f);                              // 진짜 사진이 아직 없음
const ansFile = c => { const f = imgFile(ansName(c)); return fs.existsSync(path.join(IMG_ROOT, f)) ? f : imgFile(c.img); };   // 정답확인용이 없으면 문제용을 그대로
const IMG_TODO = [];   // 아직 진짜 사진이 없는 문제 (서버가 켜질 때 한 번 확인)
// 새 이름 규칙: q01-1(문제) · q01-2, q01-3(힌트) · q01-answer(정답). 예전 이름(q01 / q01-1=정답)도 읽을 수 있어요.
const PIC_MAX = 3;
const baseOf = c => String(c.img).replace(/\.(jpe?g|png|webp|gif|avif|svg)$/i, '');
const has = name => !imgBad(imgFile(name));
const newStyle = c => has(baseOf(c) + '-answer') || !has(baseOf(c));   // q01-answer 가 있거나 예전 q01 파일이 없으면 새 규칙
const picsOf = c => {   // 문제 사진들 (처음 사진 + 힌트들)
  if (!newStyle(c)) return [imgFile(c.img)];   // 예전 규칙: q01 = 문제
  const ps = []; for (let k = 1; k <= PIC_MAX; k++) if (has(baseOf(c) + '-' + k)) ps.push(imgFile(baseOf(c) + '-' + k));
  return ps.length ? ps : [imgFile(baseOf(c) + '-1')];
};
const ansOf = c => newStyle(c) ? (has(baseOf(c) + '-answer') ? imgFile(baseOf(c) + '-answer') : picsOf(c)[0]) : ansFile(c);   // 정답 공개 사진
IMGS.forEach((c, i) => { if (imgBad(picsOf(c)[0])) IMG_TODO.push(IMG_LABELS[i] + ' 문제 사진'); if (imgBad(ansOf(c))) IMG_TODO.push(IMG_LABELS[i] + ' 정답 사진'); });
console.log(IMG_TODO.length ? '⚠ 아직 진짜 사진이 없는 이미지 문제: ' + IMG_TODO.join(', ') : '이미지 게임: 모든 문제에 사진이 있어요');
const app = express(), srv = http.createServer(app);
const io = new Server(srv, { pingInterval: 10000, pingTimeout: 25000 });
// 화면 파일(html·js·css)은 브라우저가 예전 것을 쓰지 않도록 매번 새로 확인하게 해요 (배포 후 바로 반영)
app.use(express.static('public', { setHeaders: (res, f) => { if (/\.(html|js|css)$/.test(f)) res.setHeader('Cache-Control', 'no-cache'); } }));
// image-game 폴더의 "이미지 파일만" 공개해요. 문제 목록(quiz.js, 정답이 들어 있어요)은 내려받을 수 없어요.
app.use('/image-game', (req, res, next) => /\.(jpe?g|png|gif|webp|avif|svg)$/i.test(req.path) ? next() : res.sendStatus(404), express.static(IMG_ROOT));

// ── 설정: 필요하면 숫자만 바꾸세요 (모든 게임은 개인전이에요) ──
// 게임 진행 순서: 'quiz'=초성 퀴즈, 'image'=이미지 게임, 'vote'=다수결 눈치 게임, 'race'=달리기. 순서를 바꾸거나 빼려면 여기만 고치세요.
const GAME_ORDER = ['quiz', 'image', 'vote', 'race'];
const GAME_NAMES = { quiz: '초성 퀴즈', image: '이미지 게임', vote: '다수결 눈치 게임', race: '달리기' };
const QUIZ_CAT_SEC = 3;               // 초성 퀴즈: 카테고리를 먼저 보여주고 이 시간(초) 뒤에 초성 공개
const QSEC = 12;                     // 초성 문제당 제한시간(초)
const QUIZ_MAX = 10;                  // 0이면 questions.js 전체 출제, 숫자면 위에서부터 그 개수만 (리허설할 때 5 등으로)
const QUIZ_FIRST_ONLY = false;       // 초성 퀴즈도 "최초 정답자 1명만 점수"로 하려면 true
const QUIZ_BASE = 5;                 // 초성: 정답을 맞히면 받는 기본 점수 (1등 20점 → 한 명씩 늦을수록 1점 감소 → 16등부터 5점)
const QUIZ_SPEED_MAX = 15;           // 초성: 가장 빨리 맞힌 1등이 받는 추가 점수 (기본 5 + 15 = 20점)
const QUIZ_SPEED_STEP = 1;           // 초성: 한 명 늦을 때마다 줄어드는 추가 점수 (0점까지)
const IMG_ON_PHONE = false;          // 이미지 퀴즈: false면 관리자(큰) 화면에만 이미지 표시, true면 참가자 폰에도 표시
const IMG_OFFLINE = false;           // true: 정답을 현장에서 말로 맞히고 관리자가 점수를 직접 줘요 / false: 폰에서 입력
const IMG_POINTS = 20;               // 이미지 퀴즈: 가장 먼저 맞힌 1명만 받는 점수
const IMG_CAT_SEC = 3;               // 이미지 퀴즈: 문제를 내면 <카테고리>를 먼저 보여주고 이 시간(초) 뒤에 사진 공개
const VOTE_SEC = 6;                  // 다수결 눈치 게임: 문제당 선택 시간(초)
const VOTE_POINTS = 10;              // 다수결 눈치 게임: 소수파(더 적게 고른 쪽)가 받는 점수 (동수면 양쪽 모두 받아요)
const VOTE_MAX = 0;                  // 0이면 votes.js 전체, 숫자면 위에서부터 그 개수만
const IMG_DIR = '/image-game/';
const VERSION = 'v32';                // 화면 구석에 표시돼요 (올린 파일이 제대로 적용됐는지 확인용)
const RACE_SEC = 15;                 // 달리기는 15초 고정
const RACE_HIDE = 5;                 // 달리기 시작 후 이 시간(초) 동안은 관리자 화면에 아무것도 보여주지 않아요
const RACE_PRIZES = [80, 60, 40, 20, 10];   // 달리기: 터치 많이 한 순서대로 1~5등 점수 (6등부터는 0점, 터치 수가 같으면 같은 등수)

const VS = VOTE_MAX ? VOTES.slice(0, VOTE_MAX) : VOTES;
const QS = QUIZ_MAX ? CHO.slice(0, QUIZ_MAX) : CHO;
const S = { phase: 'idle', players: {}, qi: 0, qn: 0, q: null, qStart: 0, correct: {}, winner: null, awards: [],
  vi: 0, vn: 0, vq: null, votes: {}, vres: null, ii: 0, ik: 0, iq: null, raceStart: 0, raceRes: [], rankStep: 0, gi: 0, timer: null, gen: 0, started: false, find: 0, introG: null, lobbyDone: false, draws: [], drawCur: null };   // draws: 최종 순위에서 뽑은 행운의 등수들, drawCur: 지금 뽑은 등수(이름 공개 전/후)   // lobbyDone: 입장(QR) 화면을 마감했는지   // introG: 준비 화면에 소개 중인 게임   // find: 최종 순위에서 찾아 보여줄 등수 (0이면 없음)   // started: 게임을 한 번이라도 시작했는지 (시작 후에는 이름 변경 불가)   // gi: 지금까지 시작한 게임 수
const norm = s => String(s).replace(/\s/g, '').toLowerCase();
const shown = a => a.filter(x => !x.startsWith('~')).join(' / ');
const list = () => Object.values(S.players);
const bots = () => list().filter(p => p.bot);   // 리허설용 테스트 참가자
const ranked = () => list().sort((a, b) => b.score - a.score);
const free = () => ['idle', 'ready', 'gameEnd', 'finalRank'].includes(S.phase);   // ready: 입장 완료 화면
const top5 = () => list().filter(p => p.taps > 0).sort((a, b) => b.taps - a.taps).slice(0, 5);
const VOTE_PH = ['vote', 'voteWait', 'voteReveal'];
const IMG_PH = ['img', 'imgWon', 'imgReveal'];
const imgNo = () => S.iq && S.iq.practice ? S.ik : S.ik - PRACTICE_N;   // 연습 문제는 1·2번, 본 문제는 1~20번으로 세요
const phaseView = () => ({
  v: VERSION, phase: S.phase, locked: S.started, intro: introView(), qn: IMG_PH.includes(S.phase) ? imgNo() : VOTE_PH.includes(S.phase) ? S.vn : S.qn, sec: VOTE_PH.includes(S.phase) ? VOTE_SEC : QSEC,
  q: ['quiz', 'quizWait'].includes(S.phase) ? { hint: S.q.hint, q: quizHidden() ? null : S.q.q, hidden: quizHidden(), showIn: Math.max(S.qStart - Date.now(), 0) }
    : ['vote', 'voteWait'].includes(S.phase) ? { q: S.vq.q, a: S.vq.a, b: S.vq.b }
    : ['img', 'imgWon'].includes(S.phase) ? { img: IMG_ON_PHONE ? IMG_DIR + S.iq.img : null, offline: IMG_OFFLINE, k: S.ik, practice: !!S.iq.practice, ...imgCat() } : null,
  left: S.phase === 'quiz' ? Math.min(Math.max(QSEC * 1000 - (Date.now() - S.qStart), 0), QSEC * 1000) : S.phase === 'vote' ? Math.max(VOTE_SEC * 1000 - (Date.now() - S.qStart), 0) : 0,
});

let pushedAt = 0;
function push(force) {
  const now = Date.now(); if (!force && now - pushedAt < 400) return; pushedAt = now;
  const o = ranked(), inQ = S.phase === 'quiz', hasQ = ['quiz', 'quizWait', 'quizReveal'].includes(S.phase), isImg = IMG_PH.includes(S.phase), isVote = VOTE_PH.includes(S.phase);
  const elapsed = S.phase === 'race' ? now - S.raceStart : 0;
  const showTop = S.phase === 'race' && elapsed >= RACE_HIDE * 1000;   // 처음 5초와 끝난 뒤에는 서버에서도 보내지 않아요
  const d = {
    v: VERSION, phase: S.phase, qn: isImg ? imgNo() : isVote ? S.vn : S.qn, qTotal: isImg ? IMGS.length - PRACTICE_N : isVote ? VS.length : QS.length, lastQ: isImg ? S.ii >= IMGS.length : isVote ? S.vi >= VS.length : S.qi >= QS.length,
    sec: isVote ? VOTE_SEC : QSEC, raceSec: RACE_SEC, raceHide: RACE_HIDE,
    q: hasQ ? { hint: S.q.hint, q: quizHidden() ? null : S.q.q, answer: S.phase === 'quizReveal' ? shown(S.q.a) : null, hidden: quizHidden(), showIn: Math.max(S.qStart - now, 0) }
      : isVote ? { q: S.vq.q, a: S.vq.a, b: S.vq.b }
      : isImg ? { img: IMG_DIR + (S.phase === 'imgReveal' ? S.iq.ansImg : S.iq.img), answer: S.phase === 'imgReveal' ? shown(S.iq.a) : null, imgs: S.phase !== 'imgReveal' ? (S.iq.one ? [S.iq.pics[S.iq.shown - 1]] : S.iq.pics.slice(0, S.iq.shown)).map(f => IMG_DIR + f) : null, one: !!S.iq.one, ...imgCat() } : null,
    left: inQ ? Math.min(Math.max(QSEC * 1000 - (now - S.qStart), 0), QSEC * 1000) : S.phase === 'vote' ? Math.max(VOTE_SEC * 1000 - (now - S.qStart), 0) : 0,
    voted: isVote ? Object.keys(S.votes).length : 0, vres: S.phase === 'voteReveal' ? S.vres : null,   // 선택 결과(집계)는 공개 전에는 보내지 않아요
    raceLeft: S.phase === 'race' ? Math.max(RACE_SEC * 1000 - elapsed, 0) : 0,
    raceElapsed: elapsed,
    correctN: Object.keys(S.correct).length, winner: S.winner, firstOnly: isImg ? true : QUIZ_FIRST_ONLY,
    offline: IMG_OFFLINE, awards: isImg ? S.awards : [], practice: isImg && !!S.iq.practice, imgTodo: IMG_TODO,
    online: o.filter(p => p.sid).length, total: o.length,
    board: o.slice(0, 300).map(p => ({ id: p.id, name: p.name, score: p.score, gain: p.score - p.mark, on: !!p.sid, bot: !!p.bot })), bots: bots().length,
    raceTop: showTop ? top5().map(p => ({ id: p.id, name: p.name, taps: p.taps })) : [],
    raceRes: S.phase === 'raceEnd' ? S.raceRes : [],
    rankStep: S.rankStep, draws: S.draws, drawN: drawTarget(), drawCur: S.drawCur && { n: S.drawCur.n, shown: S.drawCur.shown, name: S.drawCur.name, score: S.drawCur.score },
    order: GAME_ORDER.map(g => GAME_NAMES[g]), orderKeys: GAME_ORDER, gi: S.gi, nextGame: S.gi < GAME_ORDER.length ? GAME_NAMES[GAME_ORDER[S.gi]] : null, finalGame: S.gi >= GAME_ORDER.length,
    find: S.find, started: S.started, intro: introView(), lobbyDone: S.lobbyDone, boot: BOOT,
  };
  io.to('admin').emit('admin', d);
  // 빔프로젝터 화면에는 참가자 고유번호(id) 대신 가린 값을 보내요 (id를 알면 그 사람인 척 접속할 수 있어서)
  io.to('screen').emit('admin', { ...d, awards: [], raceRes: [], winner: d.winner ? '?' : null,   // 정답자 이름은 큰 화면에 보내지 않아요 (초성·이미지)
    drawCur: d.drawCur && !d.drawCur.shown ? { ...d.drawCur, name: null, score: null } : d.drawCur,   // 이름은 공개할 때까지 큰 화면에 보내지 않아요
    board: d.board.map(p => ({ ...p, id: mask(p.id) })), raceTop: d.raceTop.map(p => ({ ...p, id: mask(p.id) })) });
}
const mask = id => crypto.createHash('sha256').update('screen:' + id).digest('hex').slice(0, 12);
setInterval(() => push(true), 1000);

// ── 점수 자동 저장 ──
// 참가자(고유번호·이름·점수)와 게임 진행 상황을 3초마다 파일로 저장하고, 서버가 다시 켜지면 불러와요.
// 저장 위치: 환경변수 DATA_DIR 폴더(예: Render 디스크) / 없으면 이 프로젝트의 data 폴더
// (Render 무료 요금제는 재시작하면 파일도 지워질 수 있어서, 관리자 화면에도 백업을 따로 저장해 두고 복구 버튼을 보여줘요)
const BOOT = Date.now();   // 서버가 켜진 시각: 관리자 화면이 "서버가 다시 켜졌는지" 알아보는 데 써요
const DATA_FILE = path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'state.json');
const snapshot = () => ({ v: 1, at: Date.now(), gi: S.gi, started: S.started, lobbyDone: S.lobbyDone,
  players: list().map(p => ({ id: p.id, name: p.name, score: p.score })) });
function applySnapshot(d, merge) {   // merge: 이미 접속한 사람은 점수를 더 큰 쪽으로 맞춰요
  if (!d || !Array.isArray(d.players) || d.players.length > 2000) return 0;
  let n = 0;
  for (const x of d.players) {
    const id = String(x && x.id || '').slice(0, 40), name = String(x && x.name || '').trim().slice(0, 8), score = Math.round(Number(x && x.score));
    if (!id || !name || !Number.isFinite(score) || Math.abs(score) > 1e6) continue;
    const p = S.players[id];
    if (p) { if (merge) p.score = Math.max(p.score, score); else { p.name = name; p.score = score; } }
    else S.players[id] = { id, name, score, mark: score, taps: 0, last: 0, sid: null };
    n++;
  }
  const gi = Math.floor(Number(d.gi));
  if (Number.isFinite(gi) && gi >= 0 && gi <= GAME_ORDER.length && gi >= S.gi) S.gi = gi;   // 끝난 게임 다음부터 이어가요
  if (d.started) S.started = true;
  if (d.lobbyDone || d.started) S.lobbyDone = true;
  if (free() && S.started && S.gi > 0) S.phase = 'gameEnd';   // 쉬는 화면에서 다음 게임을 기다려요
  return n;
}
try {
  const d = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  console.log(`저장된 점수를 불러왔어요: ${applySnapshot(d, false)}명 (${new Date(d.at).toLocaleString('ko-KR')} 기준)`);
} catch (e) { if (e.code !== 'ENOENT') console.log('저장 파일을 읽지 못했어요:', e.message); }
let savedJSON = '';
setInterval(() => {
  const s = snapshot(), j = JSON.stringify({ ...s, at: 0 });
  if (j === savedJSON) return;   // 바뀐 게 없으면 저장하지 않아요
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(s)); fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
    savedJSON = j;
  } catch (e) { console.log('점수 저장 실패:', e.message); }
}, 3000);

// ── 초성 게임: questions.js 위에서 아래 순서대로 출제 ──
function startQuiz() {
  if (!free() || !QS.length) return;
  S.started = true; S.qi = 0; S.qn = 0; list().forEach(p => p.mark = p.score);
  ask();
}
function ask() {
  const c = QS[S.qi++];
  S.q = { hint: c[0], q: c[1], a: c[2] }; S.qn++; S.correct = {}; S.winner = null; S.phase = 'quiz';
  S.qStart = Date.now() + QUIZ_CAT_SEC * 1000;   // 카테고리를 먼저 보여주고, 초성과 제한시간은 그 뒤부터
  const g = ++S.gen;
  io.emit('phase', phaseView()); push(true);
  clearTimeout(S.timer);
  S.timer = setTimeout(() => {   // 초성 공개
    if (g !== S.gen) return;
    io.emit('phase', phaseView()); push(true);
    S.timer = setTimeout(() => { if (g === S.gen) endQ(); }, QSEC * 1000);
  }, QUIZ_CAT_SEC * 1000);
}
const quizHidden = () => S.phase === 'quiz' && Date.now() < S.qStart;   // 초성 퀴즈: 아직 카테고리만 보여주는 중
function endQ() {   // 제한시간 종료: 정답은 아직 공개하지 않고, 관리자가 "정답 확인"을 누를 때까지 기다려요
  S.phase = 'quizWait';
  io.emit('phase', phaseView()); push(true);
}
function revealQ() {   // 관리자가 "정답 확인"을 누르면 참가자 폰과 관리자 화면에 동시에 공개
  if (S.phase !== 'quizWait') return;
  S.phase = 'quizReveal';
  const answer = shown(S.q.a);
  list().forEach(p => p.sid && io.to(p.sid).emit('reveal', { answer, ok: !!S.correct[p.id] }));
  push(true);
}
function next() {   // 다음 문제. 마지막 문제였다면 게임이 끝나요
  if (S.phase !== 'quizReveal') return;
  if (S.qi >= QS.length) return endGame();
  ask();
}
function endGame() {   // 한 게임이 끝났어요. 게임별 순위는 알려주지 않고, 모든 게임이 끝난 뒤 "최종 순위 발표"에서만 공개해요
  const practiceNext = S.phase === 'imgReveal' && S.iq.practice && S.ii < IMGS.length;   // 연습 문제 직후에는 끝낼 수 없어요 (다음은 본 게임)
  if (!(S.phase === 'quizReveal' || S.phase === 'voteReveal' || S.phase === 'raceEnd' || (S.phase === 'imgReveal' && !practiceNext))) return;
  S.phase = 'gameEnd';
  if (S.gi >= GAME_ORDER.length) return finalRank();   // 마지막 게임이 끝나면 바로 최종 순위 발표 화면으로 넘어가요
  io.emit('phase', phaseView()); push(true);
}
// ── 최종 순위 발표 순서: 0 모두 가림 → 1 3등 → 2 2등 → 3 행운의 등수 추첨(5명) → 4 1등 → 5 전체 순위 ──
const DRAW_N = 5;   // 행운의 등수로 뽑을 사람 수
const drawTarget = () => Math.min(DRAW_N, Math.max(list().length - 3, 0));   // 참가자가 적으면 그만큼만
function draw(n) {   // 관리자가 고른 등수: 큰 화면에 "27등!"과 "???"가 먼저 나오고, 진행을 누르면 이름 공개
  n = Math.floor(Number(n));
  const board = ranked();
  if (S.phase !== 'finalRank' || S.rankStep !== 3) return '지금은 행운의 등수를 뽑을 수 없어요';
  if (S.drawCur && !S.drawCur.shown) return '먼저 지금 등수의 이름을 공개해 주세요';
  if (S.draws.length >= drawTarget()) return `이미 ${drawTarget()}명을 모두 뽑았어요`;
  if (!(n >= 4 && n <= board.length)) return `4등부터 ${board.length}등 사이에서 골라 주세요`;
  if (S.draws.some(x => x.n === n)) return `${n}등은 이미 뽑았어요`;
  const p = board[n - 1];
  S.drawCur = { n, shown: false, name: p.name, score: p.score }; push(true);
  return null;
}
function finalRank() {   // 모든 게임이 끝난 뒤 전체 순위 발표 (3등 → 2등 → 1등 → 전체 순서로 하나씩)
  if (!free()) return;
  S.phase = 'finalRank'; S.rankStep = 0; S.find = 0; S.draws = []; S.drawCur = null;
  io.emit('phase', phaseView()); push(true);
}

// ── 다수결 눈치 게임: A/B 중 "더 적게 고른 쪽"이 소수파로 점수를 받아요. 관리자가 "결과 공개" → "다음 문제" ──
function startVote() {
  if (!free() || !VS.length) return;
  S.started = true; S.vi = 0; S.vn = 0; list().forEach(p => p.mark = p.score);
  askVote();
}
function askVote() {
  const c = VS[S.vi++];
  S.vq = { q: c[0], a: c[1], b: c[2] }; S.vn++; S.votes = {}; S.vres = null; S.qStart = Date.now(); S.phase = 'vote';
  const g = ++S.gen;
  io.emit('phase', phaseView()); push(true);
  clearTimeout(S.timer); S.timer = setTimeout(() => { if (g === S.gen) { S.phase = 'voteWait'; io.emit('phase', phaseView()); push(true); } }, VOTE_SEC * 1000);
  const lean = Math.random();   // 테스트 참가자: 문제마다 한쪽으로 조금 쏠리게 아무거나 골라요
  bots().forEach(p => setTimeout(() => { if (g === S.gen && S.phase === 'vote') { S.votes[p.id] = Math.random() < lean ? 'A' : 'B'; push(); } }, 400 + Math.random() * (VOTE_SEC * 1000 - 900)));
}
function revealVote() {
  if (S.phase !== 'voteWait') return;
  const v = Object.values(S.votes), ca = v.filter(x => x === 'A').length, cb = v.filter(x => x === 'B').length;
  const win = ca < cb ? ['A'] : cb < ca ? ['B'] : (ca ? ['A', 'B'] : []);   // 더 적게 고른 쪽 (동수면 둘 다, 아무도 안 골랐으면 없음)
  S.vres = { ca, cb, win };
  list().forEach(p => { if (win.includes(S.votes[p.id])) p.score += VOTE_POINTS; });
  S.phase = 'voteReveal';
  list().forEach(p => p.sid && io.to(p.sid).emit('voteResult', { my: S.votes[p.id] || null, ok: win.includes(S.votes[p.id]), tie: win.length === 2, ca, cb }));
  push(true);
}
function nextVote() { if (S.phase !== 'voteReveal') return; if (S.vi >= VS.length) return endGame(); askVote(); }

// ── 이미지 퀴즈: 제한시간 없음. 가장 먼저 맞힌 1명이 나오면 모든 화면이 바뀌고, 관리자가 "정답 공개" → "다음 문제" ──
function imgNext() {
  if (free()) return startImg();
  if (S.phase === 'img' && Date.now() < S.imgShowAt) return;   // 카테고리 보여주는 중에는 기다려요
  if (S.phase === 'img' && S.iq.shown < S.iq.pics.length) { S.iq.shown++; io.emit('phase', phaseView()); return push(true); }   // 정답자가 없으면 힌트 사진을 한 장 더
  if (S.phase === 'img' || S.phase === 'imgWon') return revealImg();
  if (S.phase === 'imgReveal') return S.ii >= IMGS.length ? endGame() : askImg();
}
function startImg() {
  if (!IMGS.length) return;
  S.started = true; S.ii = 0; S.ik = 0; list().forEach(p => p.mark = p.score);
  askImg();
}
function askImg() {
  const c = IMGS[S.ii++];
  const pics = picsOf(c);
  S.iq = { img: pics[0], pics, shown: 1, one: !!c.one, ansImg: ansOf(c), a: c.a, practice: !!c.practice, cat: String(c.cat || '') }; S.ik++; S.correct = {}; S.winner = null; S.awards = []; S.phase = 'img';
  S.imgShowAt = Date.now() + (S.iq.cat ? IMG_CAT_SEC * 1000 : 0); S.qStart = S.imgShowAt;   // 카테고리를 먼저 보여주고, 사진은 잠시 뒤에
  const g = ++S.gen; clearTimeout(S.timer);
  io.emit('phase', phaseView()); push(true);
  if (S.imgShowAt > Date.now()) S.timer = setTimeout(() => { if (g === S.gen && S.phase === 'img') { io.emit('phase', phaseView()); push(true); } }, S.imgShowAt - Date.now());
  const nx = IMGS[S.ii];   // 다음 이미지를 폰이 미리 받아 두면 공개할 때 바로 보여요
  if (nx && IMG_ON_PHONE) io.emit('preload', IMG_DIR + imgFile(nx.img));
}
function imgCat() {   // 이미지 문제의 카테고리와 "아직 사진 공개 전인지"
  const left = Math.max((S.imgShowAt || 0) - Date.now(), 0);
  return { cat: S.iq ? S.iq.cat : '', hidden: S.phase === 'img' && left > 0, showIn: left, picNo: S.iq ? S.iq.shown : 0, picTotal: S.iq ? S.iq.pics.length : 0, hintLeft: S.iq ? S.iq.pics.length - S.iq.shown : 0 };
}
function revealImg() {
  S.phase = 'imgReveal';
  const answer = shown(S.iq.a);
  list().forEach(p => p.sid && io.to(p.sid).emit('reveal', { answer, ok: null }));   // 정답자 본인에게도 알리지 않아요 (큰 화면에서만 공개)
  push(true);
}

// ── 달리기: 15초 고정, 개인전. 관리자 화면에는 처음 5초는 아무것도 없고, 그 뒤부터 1~5등만 보여요 ──
function startRace() {
  if (!free()) return;
  S.started = true; list().forEach(p => { p.taps = 0; p.last = 0; p.mark = p.score; });
  S.raceRes = [];
  const g = ++S.gen;
  S.phase = 'raceCount'; io.emit('phase', phaseView()); push(true);
  [3, 2, 1].forEach((n, i) => setTimeout(() => { if (g === S.gen) io.emit('count', n); }, i * 1000));
  clearTimeout(S.timer);
  S.timer = setTimeout(() => {
    if (g !== S.gen) return;
    S.phase = 'race'; S.raceStart = Date.now(); io.emit('phase', phaseView()); push(true);
    const bt = setInterval(() => { if (g !== S.gen || S.phase !== 'race') return clearInterval(bt); bots().forEach(p => { p.taps += Math.floor(Math.random() * (p.speed || 3)) + 1; }); push(); }, 300);   // 테스트 참가자도 달려요
    S.timer = setTimeout(() => { if (g === S.gen) endRace(); }, RACE_SEC * 1000);
  }, 3000);
}
function endRace() {
  S.phase = 'raceEnd';
  const order = list().filter(p => p.taps > 0).sort((a, b) => b.taps - a.taps);
  // 등수별 점수: 터치 수가 같으면 같은 등수(높은 쪽 점수)를 받아요
  const prize = p => RACE_PRIZES[order.findIndex(q => q.taps === p.taps)] || 0;
  order.forEach(p => { p.score += prize(p); });
  S.raceRes = order.slice(0, 5).map(p => ({ name: p.name, taps: p.taps, pts: prize(p) }));
  list().forEach(p => p.sid && io.to(p.sid).emit('raceEnd', {}));
  push(true);
}
function toIdle() { S.gen++; clearTimeout(S.timer); S.phase = 'idle'; io.emit('phase', phaseView()); push(true); }
function stop() { if (!free() && S.gi > 0) S.gi--; toIdle(); }   // 진행 중인 게임을 중단하면, 그 게임부터 다시 시작할 수 있어요

// ── 진행 버튼: 정해진 순서대로 알아서 다음 단계로 넘어가요 ──
function skip() {   // 건너뛰기: 게임 중이면 지금 게임을 바로 끝내고 쉬는 화면으로, 쉬는 중이면 다음 게임을 건너뛰어요
  if (!free()) {
    S.gen++; clearTimeout(S.timer); S.phase = 'gameEnd';
    if (S.gi >= GAME_ORDER.length) return finalRank();   // 마지막 게임이었다면 최종 순위 발표로
    io.emit('phase', phaseView()); return push(true);
  }
  if (S.phase !== 'finalRank' && S.gi < GAME_ORDER.length) { S.gi++; push(true); }
}
// ── 게임 준비 화면: 게임을 시작하기 전에 "이번 게임은 무엇이고 규칙은 무엇인지"를 휴대폰과 큰 화면에 보여줘요 ──
// 규칙 문구는 위의 설정 숫자(제한시간·점수·문제 수)로 만들어져서, 설정을 바꾸면 안내도 같이 바뀌어요.
const GAME_ICONS = { quiz: '🔤', image: '🖼️', vote: '⚖️', race: '🏃' };
const hasQs = g => g === 'quiz' ? QS.length > 0 : g === 'image' ? IMGS.length > 0 : g === 'vote' ? VS.length > 0 : true;
function rules(g) {
  const mainImg = IMGS.length - PRACTICE_N;
  if (g === 'quiz') return [
    '큰 화면의 힌트와 초성을 보고 정답을 휴대폰에 입력해요',
    `<카테고리>가 먼저 나오고 ${QUIZ_CAT_SEC}초 뒤에 초성 공개 · 문제당 ${QSEC}초 · 총 ${QS.length}문제`,
    QUIZ_FIRST_ONLY ? '가장 먼저 맞힌 1명만 점수를 받아요' : `빨리 맞힐수록 점수가 높아요 (가장 빠른 사람 ${QUIZ_BASE + QUIZ_SPEED_MAX}점 · 최소 ${QUIZ_BASE}점)`,
    '틀려도 시간 안에는 몇 번이든 다시 입력할 수 있어요'];
  if (g === 'image') return [
    `${IMG_ON_PHONE ? '사진' : '큰 화면의 사진'} 일부를 보고 무엇인지 맞혀요`,
    IMG_OFFLINE ? '정답을 알면 손을 들고 크게 외쳐요!' : '정답을 휴대폰에 입력해요 · 제한시간 없음',
    `가장 먼저 맞힌 1명만 ${IMG_POINTS}점!`,
    IMGS.some(c => c.cat) ? `<카테고리>가 먼저 나오고 ${IMG_CAT_SEC}초 뒤에 사진이 공개돼요 · 총 ${mainImg}문제` : PRACTICE_N ? `연습 문제 ${PRACTICE_N}개로 먼저 해 보고, 본 게임 ${mainImg}문제` : `총 ${mainImg}문제`,
    ...(IMGS.some(c => picsOf(c).length > 1) ? ['못 맞히면 힌트 사진이 한 장씩 더 · 맞히면 바로 정답 공개!'] : [])];
  if (g === 'vote') return [
    '두 가지 중 하나를 휴대폰에서 골라요',
    `사람들이 더 적게 고른 쪽(소수파)이 정답! ${VOTE_POINTS}점`,
    '두 쪽 인원이 같으면 모두 점수를 받아요',
    `문제당 ${VOTE_SEC}초 · 총 ${VS.length}문제 · 시간 안에는 선택을 바꿀 수 있어요`];
  if (g === 'race') return [
    '휴대폰의 TAP 버튼을 최대한 빠르게 눌러요!',
    `${RACE_SEC}초 동안 많이 누른 순서대로 순위가 정해져요`,
    '점수: ' + RACE_PRIZES.map((p, i) => `${i + 1}등 ${p}점`).join(' · '),
    `처음 ${RACE_HIDE}초는 순위가 비밀이에요 👀`];
  return [];
}
const introView = () => S.phase === 'intro' ? { key: S.introG, name: GAME_NAMES[S.introG], icon: GAME_ICONS[S.introG], no: GAME_ORDER.indexOf(S.introG) + 1, total: GAME_ORDER.length, rules: rules(S.introG) } : null;
function showIntro(g) { S.gen++; clearTimeout(S.timer); S.introG = g; S.phase = 'intro'; io.emit('phase', phaseView()); push(true); }
function startGame(g) {   // 준비 화면에서 "진행"을 누르면 진짜로 게임을 시작해요
  S.phase = 'idle';
  if (g === 'quiz') startQuiz(); else if (g === 'image') startImg(); else if (g === 'vote') startVote(); else if (g === 'race') startRace();
  if (free()) startNext();   // 시작할 수 없는 게임(문제가 없음)이면 다음 게임으로
}
function startNext() {   // 순서대로 다음 게임의 준비 화면. 더 이상 게임이 없으면 최종 순위 발표
  while (S.gi < GAME_ORDER.length) {
    const g = GAME_ORDER[S.gi++];
    if (hasQs(g)) return showIntro(g);   // 문제가 하나도 없는 게임은 건너뛰어요
  }
  S.phase = 'gameEnd'; finalRank();
}
function advance() {
  switch (S.phase) {
    case 'idle':   // 처음 대기(QR 입장) 화면 → 입장 완료 화면 → 첫 게임
      if (!S.lobbyDone && !S.started && S.gi === 0) { S.lobbyDone = true; S.phase = 'ready'; io.emit('phase', phaseView()); return push(true); }
      return startNext();
    case 'ready': case 'gameEnd': return startNext();
    case 'intro': return startGame(S.introG);
    case 'quizWait': return revealQ();
    case 'quizReveal': return next();
    case 'voteWait': return revealVote();
    case 'voteReveal': return nextVote();
    case 'img': case 'imgWon': case 'imgReveal': return imgNext();
    case 'raceEnd': return endGame();
    case 'finalRank':
      if (S.rankStep === 3) {   // 행운의 등수 추첨: 이름 공개 → (5명 다 뽑으면) 1등 발표
        if (S.drawCur && !S.drawCur.shown) { S.drawCur.shown = true; S.draws.push({ n: S.drawCur.n, name: S.drawCur.name, score: S.drawCur.score }); return push(true); }
        if (S.draws.length < drawTarget()) return;   // 아직 다 안 뽑았어요: 관리자가 등수를 골라야 해요
        S.drawCur = null;
      }
      if (S.rankStep < 5) { S.rankStep++; push(true); } return;
  }   // 문제 진행 중·달리기 중에는 기다려요
}
function manualStart(g) {   // 수동 조작: 원하는 게임을 처음부터 다시 시작하고, 순서는 그 게임 다음부터 이어가요
  const i = GAME_ORDER.indexOf(g); if (i < 0) return;
  if (!free()) { S.gen++; clearTimeout(S.timer); S.phase = 'idle'; }   // 다른 게임이 진행 중이면 먼저 멈춰요
  S.gi = i + 1;
  if (hasQs(g)) showIntro(g);   // 바로 시작할 때도 준비 화면부터 보여줘요
}

const fails = {};
io.on('connection', s => {
  let me = null;
  s.emit('phase', phaseView());

  s.on('hello', (d, cb) => {
    d = d || {};
    const id = String(d.id || '').slice(0, 40); if (!id) return;
    let p = S.players[id];
    if (!p) {
      const name = String(d.name || '').trim().slice(0, 8);
      if (!name) return cb({ err: '이름을 입력해 주세요.' });
      p = S.players[id] = { id, name, score: 0, mark: 0, taps: 0, last: 0 };
    }
    p.sid = s.id; me = p;
    cb({ ok: 1, name: p.name });
    s.emit('phase', phaseView());
    push();
  });
  s.on('rename', (name, cb) => {   // 참가자가 이름을 바꿔요 (점수는 그대로)
    if (!me || typeof cb !== 'function') return;
    const n = String(name || '').trim().slice(0, 8);
    if (!n) return cb({ err: '이름을 입력해 주세요.' });
    if (S.started) return cb({ err: '게임이 시작되어 이름을 바꿀 수 없어요.' });
    me.name = n; cb({ ok: 1, name: n }); push(true);
  });
  s.on('answer', (t, cb) => {
    if (!me || typeof cb !== 'function' || S.correct[me.id]) return;
    const inImg = S.phase === 'img', el = Date.now() - S.qStart;
    if (S.phase === 'imgWon') return cb('taken');                  // 이미 정답자가 나온 이미지 문제
    if (inImg && (IMG_OFFLINE || Date.now() < S.imgShowAt)) return cb('late');   // 현장 정답 방식이거나, 사진 공개 전                   // 현장 정답 방식에서는 폰 입력을 받지 않아요
    if (!inImg && (S.phase !== 'quiz' || el < 0 || el > QSEC * 1000 + 300)) return cb('late');   // 초성 공개 전이거나 시간이 지났어요
    const cur = inImg ? S.iq : S.q;
    if (!cur.a.some(a => norm(a.replace(/^~/, '')) === norm(t))) return cb(false);
    if (!inImg && QUIZ_FIRST_ONLY && S.winner) return cb(false);   // 초성 퀴즈 최초 정답자 방식(선택)
    const g = inImg ? (S.iq.practice ? 0 : IMG_POINTS) : QUIZ_BASE + Math.max(QUIZ_SPEED_MAX - Object.keys(S.correct).length * QUIZ_SPEED_STEP, 0);   // 기본 점수 + 빨리 맞힌 순서 추가 점수
    if (!S.winner) S.winner = me.name;
    me.score += g; S.correct[me.id] = g; cb(true);                 // 점수는 관리자 화면에만 보여요
    if (inImg) return revealImg();   // 이미지 게임: 누군가 맞히면 바로 정답 공개
    else push();
  });
  s.on('vote', (c, cb) => {   // 시간 안에는 마음이 바뀌면 다시 눌러 바꿀 수 있어요
    if (!me || typeof cb !== 'function') return;
    if (S.phase !== 'vote' || Date.now() - S.qStart > VOTE_SEC * 1000 + 300 || (c !== 'A' && c !== 'B')) return cb(false);
    S.votes[me.id] = c; cb(true); push();
  });
  s.on('tap', n => {
    if (!me || S.phase !== 'race') return;
    const now = Date.now(), max = Math.ceil((now - (me.last || now - 300)) / 66);
    me.last = now; me.taps += Math.max(0, Math.min(Number(n) | 0, max, 30)); push();
  });
  s.on('disconnect', () => { if (me && me.sid === s.id) { me.sid = null; push(); } });

  const auth = (pw, cb, room) => {
    if (typeof cb !== 'function') return;
    const want = process.env.ADMIN_PASSWORD;
    if (!want) return cb({ err: '서버에 ADMIN_PASSWORD가 설정되지 않았어요.' });
    const key = String(s.handshake.headers['x-forwarded-for'] || s.handshake.address || '').split(',')[0].trim();
    const f = fails[key] = fails[key] || { n: 0, t: Date.now() };
    if (Date.now() - f.t > 6e5) { f.n = 0; f.t = Date.now(); }
    if (f.n >= 10) return cb({ err: '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.' });
    const h = x => crypto.createHash('sha256').update(String(x)).digest();
    if (!crypto.timingSafeEqual(h(pw), h(want))) { f.n++; return cb({ err: '비밀번호가 맞지 않아요.' }); }
    if (room === 'admin') s.isAdmin = true;   // 빔프로젝터 화면(screen)은 보기만 하고 조작은 못 해요
    s.join(room); cb({ ok: 1 }); push(true);
  };
  s.on('auth', (pw, cb) => auth(pw, cb, 'admin'));
  s.on('screenAuth', (pw, cb) => auth(pw, cb, 'screen'));
  const A = (ev, fn) => s.on(ev, (...a) => { if (s.isAdmin) fn(...a); });
  A('rank', endGame);   // 수동 조작: 게임 끝내기
  A('advance', advance);
  A('manual', g => manualStart(String(g)));
  A('skip', skip);   // 건너뛰기 (게임 중: 지금 게임 끝내기 / 쉬는 중: 다음 게임 건너뛰기)
  A('find', n => { n = Math.max(0, Math.min(Math.floor(Number(n)) || 0, 9999)); S.find = S.phase === 'finalRank' ? n : 0; push(true); });   // 최종 순위: 이 등수를 큰 화면에 크게 보여줘요
  A('rankStep', n => { if (S.phase !== 'finalRank') return; S.rankStep = Math.max(0, Math.min(Math.floor(Number(n)) || 0, 5)); if (S.rankStep !== 3 && S.drawCur && !S.drawCur.shown) S.drawCur = null; push(true); });
  A('draw', (n, cb) => { const err = draw(n); if (typeof cb === 'function') cb(err ? { err } : { ok: 1 }); });   // 최종 순위: 행운의 등수 뽑기   // 최종 순위: 단계 바로 가기
  A('restartOrder', () => { S.gi = 0; toIdle(); });                                       // 게임 순서를 처음부터
  A('stop', stop);
  A('award', (id, pts) => {   // 관리자가 직접 점수 주기 (이미지 게임 중에만)
    const p = S.players[id]; pts = Math.round(Number(pts));
    if (!p || !Number.isFinite(pts) || !pts || Math.abs(pts) > 1000 || !IMG_PH.includes(S.phase)) return;
    p.score += pts; S.awards.push({ id, name: p.name, pts }); push(true);
  });
  A('unaward', i => {   // 잘못 준 점수 취소
    const a = S.awards[i]; if (!a) return;
    const p = S.players[a.id]; if (p) p.score -= a.pts;
    S.awards.splice(i, 1); push(true);
  });
  A('resetScores', () => { list().forEach(p => { p.score = 0; p.mark = 0; p.taps = 0; }); S.qn = 0; S.qi = 0; S.gi = 0; S.started = false; S.lobbyDone = false; toIdle(); });
  A('kick', id => { const p = S.players[id]; if (p) { p.sid && io.to(p.sid).emit('kicked'); delete S.players[id]; push(true); } });
  A('restore', (d, cb) => {   // 관리자 화면에 남아 있던 백업으로 점수 복구 (서버가 다시 켜져 점수가 사라졌을 때)
    const n = applySnapshot(d, true);
    if (S.phase === 'idle' && S.started && S.gi > 0) S.phase = 'gameEnd';
    io.emit('phase', phaseView()); push(true);
    if (typeof cb === 'function') cb({ ok: 1, n });
  });
  A('addBots', n => {   // 리허설용 테스트 참가자 (점수는 아무렇게나, 다수결은 아무거나 고르고 달리기도 달려요)
    n = Math.max(1, Math.min(Math.floor(Number(n)) || 20, 100));
    let k = bots().length;
    for (let i = 0; i < n; i++) {
      k++; const id = 'bot-' + crypto.randomBytes(6).toString('hex'), score = Math.floor(Math.random() * 61) * 5;
      S.players[id] = { id, name: '테스트' + k, score, mark: score, taps: 0, last: 0, sid: null, bot: true, speed: 2 + Math.floor(Math.random() * 4) };
    }
    push(true);
  });
  A('removeBots', () => { bots().forEach(p => delete S.players[p.id]); push(true); });
  A('resetAll', () => { list().forEach(p => p.sid && io.to(p.sid).emit('kicked')); S.players = {}; S.qn = 0; S.qi = 0; S.gi = 0; S.started = false; S.lobbyDone = false; toIdle(); });
});

srv.listen(process.env.PORT || 3000, () => console.log('열렸어요 → http://localhost:' + (process.env.PORT || 3000)));
