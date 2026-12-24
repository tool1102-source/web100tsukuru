// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の game.js を tools/to-web100.js で写したもの
// 流れ：蹴る → ゴール → 走る → 潰れる → 新聞 → もういちど
import * as C from './core.js?v=f7eb6c8c9b';
import {createStick, stickDown, stickMove, stickUp, takePath, STICK_R} from './stick.js?v=f7eb6c8c9b';
import {createView} from './view.js?v=f7eb6c8c9b';
import {createSound} from './sound.js?v=f7eb6c8c9b';
import {drawPaper, shareText, shareCode} from './paper.js?v=f7eb6c8c9b';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k;
const KEY = q.has('test') ? 'nige-test-' : 'nige-'; // 確かめ用の記録は別に置く
const store = {get(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } }};
// web100 の中で動いているとき：シェアされた結果のページ（/nigero/r/…）から来た人には、その人の点を見せる。遊ばれた数だけをサーバーに知らせる（?test では知らせない）
const WEB100 = /^\/nigero(\/|$)/.test(location.pathname), rival = +(document.querySelector('[data-rival]')?.dataset.rival || q.get('rival') || 0);
const tell = event => { if (WEB100 && !q.has('test')) try { navigator.sendBeacon('/count', new URLSearchParams({site: 'nigero', event})); } catch (e) { /* 数えられなくても遊べる */ } };
if (q.has('fresh')) for (const k of ['score', 'games']) try { localStorage.removeItem(KEY + k); } catch (e) { /* なし */ }

let muted = q.has('mute') || store.get('muted', false);
const snd = createSound(() => muted);
let told = false; tell('open'); if (rival) tell('card');
let V;
try { V = createView($('g3d')); } catch (e) { $('fail').hidden = false; throw e; }
const fx = $('fx'), X = fx.getContext('2d');
// ゲームの枠（試作では画面全体、web100 では上の帯の下）の大きさと位置に合わせる
const stage = $('g3d').parentElement;
let W = 1, H = 1, D = 1, maxD = 2, OX = 0, OY = 0, foot = 10;
function resize() {
    const r = stage.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)), d = Math.min(maxD, devicePixelRatio || 1); OX = r.left; OY = r.top; foot = parseFloat(getComputedStyle(stage).getPropertyValue('--foot')) || 10;
    if (w === W && h === H && d === D) return; W = w; H = h; D = d; V.resize(W, H, D); fx.width = Math.round(W * D); fx.height = Math.round(H * D);
}
addEventListener('resize', resize); if (window.ResizeObserver) new ResizeObserver(resize).observe(stage); resize();
const show = (id, on) => { $(id).hidden = !on; };
// 変わったときだけ書く（毎こま書き直すと、遅い端末で重くなる）
const was = new Map(), put = (e, k, v, f) => { let m = was.get(e); if (!m) was.set(e, m = {}); if (m[k] !== v) { m[k] = v; f(e, v); } };
const setText = (e, v) => { e.textContent = v; }, onoff = k => (e, v) => { e.classList.toggle(k, v); }, C_ON = onoff('on'), C_NOW = onoff('now'), C_HALF = onoff('half'), C_OFF = onoff('off'), setHide = (e, v) => { e.hidden = v; };
const replay = id => { const e = $(id); e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; };

// ------------------------------------------------------------ 状態
const S = {mode: 'ready', t: 0, now: 0, kick: -1, net: -1, sx: 0, scale: 1, slow: 0, hold: 0, ref: false, ball: [0.1, 0.2, -10.4], ballSpin: 0, over: false};
const EL = {time: $('time'), prac: $('prac'), score: $('score'), moves: $('moves'), cards: [...$('moves').children]};
let g = null, stick = createStick(), hover = createStick(), keys = new Set(), kv = {x: 0, y: 0}, mouse = null, plays = store.get('games', 0), best = store.get('score', 0);
let dev = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse', down = null, trail = [], touched = false, liftT = 0, act = null, shown = 0, lastLift = null; // 技の入力
let bubbles = [], pops = [], talk = 0, small = null, hint = null, held = 0, record = null, seed = q.has('seed') ? +q.get('seed') : 0;

function fresh(auto) {
    const tut = plays === 0 && !q.has('notut');
    g = C.createGame(seed || (Math.random() * 1e9 | 0), {tut, dir: 0});
    g.p.wx = Math.random() < 0.5 ? -0.7 : 0.7; g.p.wz = 0.25;
    V.reset(); V.field.goalAds(false);
    Object.assign(S, {mode: 'ready', t: 0, kick: -1, net: -1, sx: 0, scale: 1, slow: 0, hold: 0, ref: false, ball: [0.1, 0.2, -10.4], ballSpin: 0, over: false});
    bubbles = []; pops = []; small = null; hint = null; held = 0; mouse = null; down = null; act = null; touched = false; shown = 0; stick.path = hover.path = 0;
    show('over', false); show('hud', false); show('heap', false); show('notice', false); show('goal', false); show('moves', false); legend();
    show('title', !auto); show('tap', !auto); $('tap').textContent = OPS[dev][1] + 'でシュート';
    $('best0').hidden = !best; $('best0').textContent = `最高 ${best.toLocaleString('ja-JP')}点`;
    $('rival').hidden = !rival; $('rival').textContent = `相手の記録 ${rival.toLocaleString('ja-JP')}点`;
    V.snapCam(); V.cut();
    S.ch = 1; $('chain').hidden = true; S.quick = auto; if (auto) shoot(0.02);
}
function shoot(from = 0) {
    if (S.mode !== 'ready') return;
    tell('start'); if (!plays && !told) { told = true; tell('first'); }
    S.mode = 'shot'; S.kick = from; S.t = 0; show('title', false); show('tap', false); snd.on(); snd.crowd(0.25);
}

// ------------------------------------------------------------ 入力
const T = $('touch');
let pid = null;
T.addEventListener('pointerdown', e => {
    e.preventDefault(); snd.on();
    if (e.pointerType === 'mouse' ? down : pid !== null) return;
    if (S.mode === 'run') { down = {x: e.clientX, y: e.clientY, t: e.timeStamp, far: 0}; touched = true; } trail = [[e.timeStamp, e.clientX, e.clientY]];
    setDev(e.pointerType === 'mouse' ? 'mouse' : 'touch');
    if (e.pointerType === 'mouse') { mouse = [e.clientX - OX, e.clientY - OY]; try { T.setPointerCapture(e.pointerId); } catch (er) { /* なくても動く */ } }
    else { if (pid !== null) return; pid = e.pointerId; stickDown(stick, e.clientX - OX, e.clientY - OY); try { T.setPointerCapture(pid); } catch (er) { /* なくても動く */ } }
    if (S.mode === 'ready') shoot();
    else if ((S.mode === 'crush' && S.t > 1.6) || (S.mode === 'stop' && S.t > 2)) finish();
});
T.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || e.pointerId === pid) { const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of l.length ? l : [e]) trail.push([c.timeStamp, c.clientX, c.clientY]); while (trail.length > 60) trail.shift(); if (down) down.far = Math.max(down.far, Math.hypot(e.clientX - down.x, e.clientY - down.y)); }
    if (e.pointerType === 'mouse') { if (!hover.on) stickDown(hover, e.clientX, e.clientY); mouse = [e.clientX - OX, e.clientY - OY]; stickMove(hover, e.clientX, e.clientY); return; }
    if (e.pointerId !== pid) return;
    for (const c of (e.getCoalescedEvents ? e.getCoalescedEvents() : [])) stickMove(stick, c.clientX - OX, c.clientY - OY);
    stickMove(stick, e.clientX - OX, e.clientY - OY);
});
// 離したとき：短くふれた＝スー、はじいた＝ヒザスラ、そのまま離している＝ゆりかご
const lift = e => {
    const m = e.pointerType === 'mouse'; if (!m && e.pointerId !== pid) return;
    if (!m) { pid = null; stickUp(stick); }
    const d = down; down = null; liftT = S.now;
    if (!d || S.mode !== 'run' || e.type === 'pointercancel') return;
    // はじいた速さは、指が動いていた間だけで見る（離すまでの遅れや、画面の重さに左右されないように）
    const end = trail[trail.length - 1], a = trail.find(q => end[0] - q[0] < 110) || end, dx = end[1] - a[1], dy = end[2] - a[2], l = Math.hypot(dx, dy), v = l / Math.max(16, end[0] - a[0]), still = e.timeStamp - end[0];
    lastLift = {l: Math.round(l), v: +v.toFixed(2), still: Math.round(still)};
    if (l > 24 && v > 0.42 && still < 90) act = {k: 'slide', x: dx / l, y: dy / l, t: S.now};
    else if (e.timeStamp - d.t < 260 && d.far < 16) act = {k: 'suu', x: 0, y: 0, t: S.now};
};
const OPS = {touch: ['はじく', 'タップ', '指を離す'], mouse: ['押してはじく', 'クリック', '長押し'], key: ['Z', 'スペース', 'X を押し続ける']};
function setDev(d) { if (d === dev) return; dev = d; legend(); }
function legend() { document.querySelectorAll('#moves i').forEach((e, i) => { e.textContent = OPS[dev][i]; }); }
T.addEventListener('pointerup', lift); T.addEventListener('pointercancel', lift);
T.addEventListener('touchend', () => snd.on()); // iPhone は、指を離したときでないと音を始められない
for (const t of ['touchstart', 'touchmove']) T.addEventListener(t, e => e.preventDefault(), {passive: false});
document.addEventListener('contextmenu', e => { if (e.target !== $('paper')) e.preventDefault(); });
const DIRS = {ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1]};
addEventListener('keydown', e => {
    if (DIRS[e.code]) { keys.add(e.code); e.preventDefault(); snd.on(); mouse = null; setDev('key'); }
    if (S.mode === 'run' && ['KeyZ', 'Space', 'KeyX'].includes(e.code)) { e.preventDefault(); setDev('key'); if (!e.repeat) { if (e.code === 'KeyX') xkey = true; else act = {k: e.code === 'KeyZ' ? 'slide' : 'suu', x: g.p.wx, y: g.p.wz, t: S.now}; } return; }
    if (!e.repeat && (e.code === 'Space' || e.code === 'Enter' || DIRS[e.code])) { if (S.mode === 'ready') { shoot(); e.preventDefault(); } else if (S.over && !DIRS[e.code] && document.activeElement.tagName !== 'BUTTON') again(); }
});
let xkey = false;
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyX') xkey = false; });
const wantCradle = () => xkey || (dev === 'touch' ? touched && pid === null && S.now - liftT > 0.28 : dev === 'mouse' && !!down && performance.now() - down.t > 260 && down.far < 30); addEventListener('blur', () => { keys.clear(); xkey = false; down = null; });
let keyPath = 0;
// いまの操作を1つの向きにまとめる
function read() {
    let x = 0, y = 0; for (const k of keys) { x += DIRS[k][0]; y += DIRS[k][1]; }
    const l = Math.hypot(x, y) || 1; x /= l; y /= l; keyPath += Math.hypot(x - kv.x, y - kv.y) * (x || y ? 1 : 0.5); kv = {x, y};
    let path = takePath(stick) + takePath(hover) + keyPath; keyPath = 0;
    if (keys.size) return {x, y, sx: x, path};
    if (stick.on) return {x: stick.x, y: stick.y, sx: stick.x, path};
    if (mouse) { const [px, py] = V.project(g.p.x, 0.7, g.p.z), dx = mouse[0] - px, dy = mouse[1] - py, d = Math.hypot(dx, dy); return d < 14 ? {x: 0, y: 0, sx: hover.x, path} : {x: dx / d, y: dy / d, sx: hover.x, path}; }
    return {x: 0, y: 0, sx: 0, path};
}

// ------------------------------------------------------------ セリフ
const LINE = {
    early: ['ナイスー！', 'やったー！', 'うおー！', 'おめでとう！', '最高！'], late: ['待ってー！', 'なんで逃げるの！', 'どこ行くの！', '止まって！', 'こっち来て！'],
    boss: ['よくやった！', '戻ってこい！', '待ちなさい！'], gk: ['俺もまぜて！', '走ってきたのに！'], fan: ['サインください！', '本物だ！'],
    cling: ['つかまえた！', 'よっしゃ！', 'やったな！'], fly: ['えー！', 'なんでー！', 'うわー！'], hug: [['お前かよ！', 'まあいいか！'], ['あれ？', 'やったな！'], ['ちがう！', 'でもうれしい！']], wrong: ['あ、ちがった', '相手だった！'], join: ['お、ゆりかご', 'やるやる！', 'まぜて！'], tell: ['もう無理！', 'やっぱり抱きつく！', 'がまんできない！']
};
const pick = a => a[Math.random() * a.length | 0];
function say(m, text, life = 1.15) { if (!m) return; bubbles = bubbles.filter(b => b.key !== 'm' + m.id); bubbles.push({key: 'm' + m.id, text, t: 0, life}); if (bubbles.length > 4) bubbles.shift(); }

// ------------------------------------------------------------ できごと
let noticeT = 0;
function notice(text) { $('notice').textContent = text; show('notice', true); replay('notice'); noticeT = 1.9; snd.notice(); }
function handle(e) {
    const p = g.p; if (window.__log && (e.k === 'cel' || e.k === 'celend')) __log.push([+g.t.toFixed(2), g.tut, e.k, e.cel.k, e.ok, +e.cel.t.toFixed(2)]); // 確かめ用
    if (e.k === 'notice') notice(e.text);
    else if (e.k === 'cling') { snd.cling(e.n); V.shake(0.16); V.spray(5, p.x, 0.1, p.z, {c: V.GRASS, v: 2}); if (e.m.kind !== 'mascot' && Math.random() < 0.6) say(e.m, pick(LINE.cling), 0.9); S.snap = e.n >= 2 && e.n > (small ? small.w : 1) ? 0.22 : S.snap; navigator.vibrate && navigator.vibrate(12); if (plays === 0 && !g.stats.flung) hint = 'shake'; }
    else if (e.k === 'fling') {
        const n = e.n; snd.fling(n); V.shake(0.14 + n * 0.09); V.punch(0.03 + n * 0.018); V.spray(10 + n * 6, p.x, 0.3, p.z, {c: V.GRASS, v: 5, up: 4, life: 0.8});
        S.hold = n >= 3 ? 0.07 : 0.03; S.slow = n >= 2 ? 0.22 + n * 0.09 : 0.1;
        const l = e.list.filter(m => m.kind !== 'mascot'); if (l.length) say(pick(l), pick(LINE.fly), 1); snd.crowd(0.85, 0.1); navigator.vibrate && navigator.vibrate(30 + n * 12);
        if (g.tut) C.nextTut(g); else hint = null;
    } else if (e.k === 'tut') { hint = ['', '', 'slide', 'suu', 'cradle'][e.n] || null; show('moves', true); if (!e.n) { shown = 0; pops.push({t: 0, life: 1.3, shout: 'ここから本番！', small: true}); notice('ほかの仲間も走り出した'); snd.whistle(); } }
    else if (e.k === 'score') {
        const h = $('hud').querySelector('.time'); h.classList.remove('up'); void h.offsetWidth; h.classList.add('up');
        const pt = '+' + e.pts.toLocaleString('ja-JP'), at = {t: 0, x: p.x, z: p.z};
        if (e.type === 'fling') pops.push({...at, life: 1.15, text: e.n > 1 ? `${e.n}人まとめて ${pt}` : pt, size: 21 + e.n * 2, gold: e.n >= 3});
        else if (e.type === 'cradle') { pops.push({...at, life: 1.35, text: `ゆりかご ${pt}`, size: 27 + Math.min(9, e.pts / 250), gold: e.n > 0, sub: e.n ? `${e.n}人と並んだ` : ''}); snd.point(3 + e.n * 2); snd.crowd(0.95, 0.1); }
        else if (e.type === 'over') { pops.push({...at, life: 1, text: `飛び越えた ${pt}`, size: 25, gold: true, dy: 46}); snd.point(4); }
        else { pops.push({...at, life: 1.35, text: `${C.CEL[e.type].name} ${pt}`, size: 27, gold: e.mult > 1, sub: e.near > 1 ? `ギリギリ ×${e.mult}` : e.mult > 1 ? `続けて ×${e.mult}` : ''}); snd.point(e.mult * 2); snd.crowd(0.95, 0.1); }
    } else if (e.k === 'pot') { S.potAt = S.now; snd.rock(e.rocks, e.n); if (e.n >= 2 && e.n + 1.5 > (small ? small.w : 0)) S.snapCradle = e.n; }
    else if (e.k === 'cel') { if (e.cel.k === 'slide') { snd.slide(); snd.crowd(0.85, 0.15); } else if (e.cel.k === 'suu') snd.jump(); if (hint === e.cel.k && e.cel.k !== 'cradle') hint = null; }
    else if (e.k === 'suu') { snd.suu(); V.shake(0.3); V.spray(16, p.x, 0.05, p.z, {c: V.GRASS, v: 4, up: 2.6}); pops.push({t: 0, life: 0.56, shout: 'スーーー！'}); navigator.vibrate && navigator.vibrate(35); }
    else if (e.k === 'celend') { if (!e.ok) { const l = e.cel.k === 'cradle' && e.cel.got; pops.push({t: 0, life: l ? 1.4 : 1, x: p.x, z: p.z, text: `${C.CEL[e.cel.k].name} 失敗`, size: 21, dim: true, sub: l ? `${l.toLocaleString('ja-JP')}点が消えた` : ''}); snd.oops(); } if ((hint === 'cradle' && e.cel.rocks) || hint === 'bail') hint = null; }
    else if (e.k === 'join') { if (e.n <= 2 || Math.random() < 0.4) say(e.m, pick(LINE.join), 0.9); }
    else if (e.k === 'tell') { say(e.m, pick(LINE.tell), 0.8); if (g.tut || plays < 3) hint = 'bail'; }
    else if (e.k === 'miss') { snd.slide(); V.spray(8, e.m.x, 0.05, e.m.z, {c: V.GRASS, v: 2.4, up: 2.4}); }
    else if (e.k === 'thud' || e.k === 'bowl') { snd.thud(Math.random() * 6); V.spray(6, e.m.x, 0.05, e.m.z, {c: V.GRASS, v: 2.2}); }
    else if (e.k === 'hug') { const l = pick(LINE.hug); say(e.grp.list[0], l[0], 1.2); setTimeout(() => { if (e.grp.t > 0.6) say(e.grp.list[1], l[1], 1.2); }, 650); snd.hug(); }
    else if (e.k === 'wrong') say(e.m, pick(LINE.wrong), 1.3);
    else if (e.k === 'crush') { S.mode = 'crush'; S.t = 0; S.slow = 0; S.hold = 0.09; bubbles = []; hint = null; show('notice', false); $('hud').hidden = true; show('moves', false); show('heap', true); $('heapn').textContent = 0; V.shake(0.4); snd.cling(4); snd.crowd(1, 0.2); }
    else if (e.k === 'land') { $('heapn').textContent = e.n; const h = $('heap'); h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); snd.land(e.n); V.shake(0.1); V.spray(4, p.x, 0.1, p.z, {c: V.GRASS, v: 3, w: 1.6}); }
    else if (e.k === 'end') S.flashAt = S.t + 0.25;
    else if (e.k === 'whistle') { S.mode = 'stop'; S.t = 0; S.ref = true; bubbles = []; hint = null; show('notice', false); snd.whistle(); snd.crowd(0.15, 0.3); notice('主審が試合再開をうながす'); S.flashAt = 3.1; }
}

// ------------------------------------------------------------ 写真（いま描いた画面から切り取る。描いた直後だけ使える）
function snap(cx, cy, w, h, max = 1000) {
    const c = document.createElement('canvas'), src = $('g3d'); w = Math.min(w, W); h = Math.min(h, H); const a = clamp(cx - w / 2, 0, W - w), b = clamp(cy - h / 2, 0, H - h), k = Math.min(D, max / w);
    c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, a * D, b * D, w * D, h * D, 0, 0, c.width, c.height); return c;
}
const paperCv = document.createElement('canvas'); let paperBlob = null, paperURL = '';
function finish() {
    if (S.over) return; S.over = true;
    const p = g.p, end = g.phase === 'whistle' ? 'whistle' : 'crush', top = end === 'crush' ? Math.min(3.4, 1 + g.stats.pile * 0.1) : 2.2;
    const big = snap(...V.photo(g, top));
    record = {t: g.t, end, score: Math.round(g.score), ...g.stats};
    const isBest = record.score > best; plays++; store.set('games', plays);
    $('best').innerHTML = isBest ? `<b>最高得点${best ? `（前は${best.toLocaleString('ja-JP')}点）` : ''}</b>` : `最高 ${best.toLocaleString('ja-JP')}点`;
    if (isBest) { best = record.score; store.set('score', best); }
    if (rival) $('best').innerHTML = record.score > rival ? `<b>相手の ${rival.toLocaleString('ja-JP')}点に勝ちました</b>` : record.score === rival ? '相手と同じ点です' : `相手の ${rival.toLocaleString('ja-JP')}点まで あと ${(rival - record.score).toLocaleString('ja-JP')}点`;
    tell('end');
    snd.shutter(); $('flash').animate([{opacity: 0.95}, {opacity: 0}], {duration: 420, easing: 'ease-out'});
    show('heap', false); show('notice', false); show('hud', false); show('moves', false);
    const paint = () => { drawPaper(paperCv, record, big, small && {img: small.img, text: small.cradle ? `${small.n}人と並んでゆりかごをする10番` : `${small.n}人を引きずって走る10番`}); paperCv.toBlob(async b => { if (paperURL) URL.revokeObjectURL(paperURL); paperBlob = b; paperURL = URL.createObjectURL(b); $('paper').src = paperURL; try { await $('paper').decode(); } catch (e) { /* 出すだけ */ } reveal(); }, 'image/jpeg', 0.92); };
    const reveal = () => { show('over', true); const o = $('over'); o.classList.remove('go'); void o.offsetWidth; o.classList.add('go'); snd.paper(); snd.crowd(0.12, 1.2); };
    setTimeout(paint, 260);
}
function again() { if (!S.over || $('over').hidden) return; snd.on(); fresh(true); }
$('again').addEventListener('click', again);
$('mute').addEventListener('click', () => { muted = !muted; store.set('muted', muted); icon(); if (muted) snd.quiet(); else { snd.on(); snd.crowd(0.25); } $('mute').blur(); });
const icon = () => { $('mute').textContent = muted ? '🔇' : '🔊'; $('mute').setAttribute('aria-label', muted ? '音を出す' : '音を消す'); }; icon();
// web100 では、その回の新聞が画像で出る URL を渡す
$('share').addEventListener('click', () => { tell('share'); open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareText(record) + '\n') + '&url=' + encodeURIComponent(location.origin + (WEB100 ? '/nigero/r/' + shareCode(record) : location.pathname)), '_blank', 'noopener'); });
// スマホは共有の画面から写真に入れられる。出せないときはふつうに保存する（新聞は <img> なので、長押しでも保存できる）
$('save').addEventListener('click', async () => {
    if (!paperBlob) return; tell('save'); const name = `ゴール後の喜び${record.score}点.jpg`, f = new File([paperBlob], name, {type: 'image/jpeg'});
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({files: [f]})) { try { await navigator.share({files: [f]}); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = paperURL; a.download = name; a.click();
});

// ------------------------------------------------------------ 上に重ねる絵（ふきだし・指・画面の外の仲間）
const FONT = '"Hiragino Sans", "Noto Sans JP", "BIZ UDPGothic", "Yu Gothic", "Meiryo", sans-serif';
function finger(x, y, down) {
    X.save(); X.translate(x, y); if (down) { X.strokeStyle = 'rgba(255,255,255,.85)'; X.lineWidth = 4; X.beginPath(); X.arc(0, 0, 25, 0, 7); X.stroke(); }
    X.rotate(-0.28); X.lineWidth = 5; X.strokeStyle = '#1a1206'; X.fillStyle = '#fff'; X.lineJoin = 'round';
    X.beginPath(); X.moveTo(-9, 2); X.arc(0, 0, 10, Math.PI, 0); X.lineTo(10, 30); X.quadraticCurveTo(36, 30, 35, 48); X.lineTo(30, 80); X.lineTo(-10, 80); X.quadraticCurveTo(-32, 56, -25, 47); X.quadraticCurveTo(-18, 42, -10, 53); X.closePath(); X.stroke(); X.fill(); X.restore();
}
function text(t, x, y, size, fill = '#fff', w = 6) { X.font = `900 ${size}px ${FONT}`; X.textAlign = 'center'; X.textBaseline = 'middle'; X.lineJoin = 'round'; X.strokeStyle = '#1a1206'; X.lineWidth = w; X.strokeText(t, x, y); X.fillStyle = fill; X.fillText(t, x, y); }
function overlay(rdt) {
    X.setTransform(D, 0, 0, D, 0, 0); X.clearRect(0, 0, W, H);
    if (S.mode === 'run') {
        // 画面の外から来る仲間
        const [px, py] = V.project(g.p.x, 0.8, g.p.z), out = [];
        for (const m of g.mates) { if (m.st !== 'run' && m.st !== 'dive') continue; const d = Math.hypot(m.x - g.p.x, m.z - g.p.z); if (d > 17) continue; const [x, y] = V.project(m.x, 0.9, m.z); if (x > -8 && x < W + 8 && y > -8 && y < H + 8) continue; out.push({d, a: Math.atan2(y - py, x - px), kind: m.kind}); }
        const put = []; out.sort((a, b) => a.d - b.d).slice(0, 6).forEach(o => {
            const c = Math.cos(o.a), s = Math.sin(o.a), k = Math.min(c > 0 ? (W - 26 - px) / c : c < 0 ? (26 - px) / c : 1e9, s > 0 ? (H - 30 - py) / s : s < 0 ? (100 - py) / s : 1e9), x = px + c * k, y = py + s * k, r = mix(19, 12, clamp((o.d - 5) / 12, 0, 1)); if (put.some(q => Math.hypot(q[0] - x, q[1] - y) < 34)) return; put.push([x, y]);
            X.save(); X.translate(x, y); X.fillStyle = '#ff5a1f'; X.strokeStyle = '#fff'; X.lineWidth = 3; X.save(); X.rotate(o.a); X.beginPath(); X.moveTo(r + 9, 0); X.lineTo(r - 3, -8); X.lineTo(r - 3, 8); X.closePath(); X.fill(); X.restore();
            X.beginPath(); X.arc(0, 0, r, 0, 7); X.fill(); X.stroke(); X.strokeStyle = '#fff'; X.lineWidth = 2.4; X.lineCap = 'round';
            for (const e of [-1, 1]) { X.beginPath(); X.arc(e * r * 0.38, -r * 0.12, r * 0.2, Math.PI, 0); X.stroke(); } X.fillStyle = '#fff'; X.beginPath(); X.arc(0, r * 0.18, r * 0.42, 0, Math.PI); X.fill(); X.restore();
        });
        // 指を置いている所
        if (stick.on && !hint) { X.strokeStyle = 'rgba(255,255,255,.35)'; X.lineWidth = 3; X.beginPath(); X.arc(stick.ax, stick.ay, STICK_R, 0, 7); X.stroke(); X.fillStyle = 'rgba(255,255,255,.4)'; X.beginPath(); X.arc(stick.px, stick.py, 17, 0, 7); X.fill(); }
        // やって覚える：指の動きを見せる
        if (hint) {
            // 下の札に重ならない高さに置き、低い画面では小さく描く
            const z = clamp(H / 640, 0.66, 1), y = Math.min(H * 0.79, H - foot - 70 - 84 * z + (1 - z) * 54), t = S.now; X.save(); X.translate(W / 2, y); X.scale(z, z); X.translate(-W / 2, -y);
            if (hint === 'run') { const u = (t * 0.75) % 1, e = u < 0.25 ? 0 : Math.min(1, (u - 0.25) / 0.45); X.globalAlpha = u > 0.88 ? (1 - u) / 0.12 : 1; X.strokeStyle = 'rgba(255,255,255,.7)'; X.lineWidth = 9; X.lineCap = 'round'; X.beginPath(); X.moveTo(W / 2 - 50, y + 12); X.lineTo(W / 2 - 50 + 100 * e, y + 12 - 26 * e); X.stroke(); finger(W / 2 - 50 + 100 * e, y + 12 - 26 * e, u > 0.12); X.globalAlpha = 1; text('なぞった方へ走る', W / 2, y - 62, 25); }
            else if (hint === 'slide') { const u = (t * 0.95) % 1, e = u < 0.3 ? 0 : Math.min(1, (u - 0.3) / 0.16), ex = W / 2 - 62 + 124 * e, up = u > 0.46; X.strokeStyle = 'rgba(255,225,74,.9)'; X.lineWidth = 9; X.lineCap = 'round'; X.beginPath(); X.moveTo(W / 2 - 62, y); X.lineTo(ex, y); X.stroke(); if (up) { X.beginPath(); X.moveTo(W / 2 + 92, y); X.lineTo(W / 2 + 76, y - 12); X.moveTo(W / 2 + 92, y); X.lineTo(W / 2 + 76, y + 12); X.stroke(); } X.globalAlpha = up ? Math.max(0, 1 - (u - 0.46) * 3) : 1; finger(ex + (up ? (u - 0.46) * 60 : 0), y - (up ? (u - 0.46) * 60 : 0), !up && u > 0.1); X.globalAlpha = 1; text(dev === 'touch' ? 'はじくと ヒザスラ' : dev === 'key' ? 'Z で ヒザスラ' : '押してはじくと ヒザスラ', W / 2, y - 62, Math.min(29, W / 13), '#ffe14a', 8); }
            else if (hint === 'suu') { const u = (t * 1.3) % 1, on = u > 0.35 && u < 0.6; if (u > 0.35) { X.strokeStyle = `rgba(255,225,74,${1 - (u - 0.35) / 0.65})`; X.lineWidth = 6; X.beginPath(); X.arc(W / 2, y, 26 + (u - 0.35) * 70, 0, 7); X.stroke(); } finger(W / 2, y - (on ? 0 : 12), on); text(dev === 'touch' ? 'タップで スー' : dev === 'key' ? 'スペースで スー' : 'クリックで スー', W / 2, y - 62, Math.min(29, W / 13), '#ffe14a', 8); }
            else if (hint === 'cradle') { if (!g.p.cel) { if (dev === 'touch') { const u = (t * 0.7) % 1, e = u < 0.3 ? 0 : Math.min(1, (u - 0.3) / 0.3); X.globalAlpha = 1 - e * 0.75; finger(W / 2 + e * 34, y + e * 46, u < 0.3); X.globalAlpha = 1; } else finger(W / 2, y, true); } text(g.p.cel ? '並ぶほど点が増える' : dev === 'touch' ? '指を離すと ゆりかご' : dev === 'key' ? 'X を押し続けて ゆりかご' : '長押しで ゆりかご', W / 2, y - 62, Math.min(27, W / 14), '#ffe14a', 8); }
            else if (hint === 'bail') { const u = (t * 1.6) % 1, e = Math.min(1, u / 0.5); finger(W / 2 - 40 + 80 * e, y - 30 * e, true); text('抱きつかれる前に走る！', W / 2, y - 66, Math.min(29, W / 13), '#ffe14a', 8); }
            else { const x = W / 2 + Math.sin(t * 15) * 62; X.strokeStyle = 'rgba(255,225,74,.9)'; X.lineWidth = 9; X.lineCap = 'round'; X.beginPath(); X.moveTo(W / 2 - 62, y); X.lineTo(W / 2 + 62, y); X.stroke(); for (const e of [-1, 1]) { X.beginPath(); X.moveTo(W / 2 + e * 88, y); X.lineTo(W / 2 + e * 72, y - 11); X.moveTo(W / 2 + e * 88, y); X.lineTo(W / 2 + e * 72, y + 11); X.stroke(); } finger(x, y, true); text('左右に振る！', W / 2, y - 62, 32, '#ffe14a', 8); }
            X.restore();
        }
    }
    const topY = $('notice').hidden ? 128 : 178, boxes = []; for (const p of pops) if (!p.shout) { const [x, y] = V.project(p.x, 2.6, p.z); X.font = `900 ${p.size}px ${FONT}`; for (const d of [12, -14]) boxes.push([x, Math.max(topY + 8, y - 78 - (p.dy || 0) - p.t / p.life * 34) + d, X.measureText(p.text).width + 16]); }
    for (const b of bubbles) {
        b.t += rdt; const h = V.headOf(b.key); if (!h) { b.t = 99; continue; }
        const [x0, y0] = V.project(...h), k = Math.min(1, b.t / 0.12), a = clamp((b.life - b.t) / 0.2, 0, 1);
        X.font = `900 15px ${FONT}`; const w = X.measureText(b.text).width + 20, x = clamp(x0, w / 2 + 6, W - w / 2 - 6), y = y0 - 24; if (y < topY || boxes.some(q => Math.abs(q[0] - x) < (q[2] + w) / 2 + 2 && Math.abs(q[1] - y) < 33) || y0 > H + 20 || x0 < -30 || x0 > W + 30) continue; boxes.push([x, y, w]);
        X.save(); X.globalAlpha = a; X.translate(x, y); X.scale(0.5 + k * 0.5, 0.5 + k * 0.5); X.fillStyle = '#fff'; X.strokeStyle = '#1a1206'; X.lineWidth = 2.5; X.beginPath(); X.roundRect(-w / 2, -15, w, 30, 13); X.fill(); X.stroke(); const tx = clamp(x0 - x, -w / 2 + 14, w / 2 - 14); X.beginPath(); X.moveTo(tx - 6, 13.5); X.lineTo(tx, 23); X.lineTo(tx + 6, 13.5); X.fill(); X.stroke(); X.fillStyle = '#1a1206'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillText(b.text, 0, 1); X.restore();
    }
    bubbles = bubbles.filter(b => b.t < b.life);
    for (const p of pops) {
        p.t += rdt; const u = p.t / p.life, k = u < 0.14 ? u / 0.14 * 1.2 : u < 0.22 ? 1.2 - (u - 0.14) / 0.08 * 0.2 : 1; X.save(); X.globalAlpha = clamp((1 - u) * 4, 0, 1);
        if (p.shout) { const z = Math.min(W * (p.small ? 0.115 : 0.17), p.small ? 60 : 96, H * 0.15); X.translate(W / 2, H * (p.small ? 0.27 : 0.6)); X.rotate(-0.06); X.scale(k * (1 + u * 0.12), k * (1 + u * 0.12)); text(p.shout, 0, 0, z, '#fff', z * 0.2); X.restore(); continue; }
        const [x, y] = V.project(p.x, 2.6, p.z); X.font = `900 ${p.size}px ${FONT}`; const half = X.measureText(p.text).width / 2 + 12;
        X.translate(clamp(x, half, W - half), Math.max(topY + 8 - (p.dy ? 0 : p.size * 0.1), y - 78 - (p.dy || 0) - u * 34)); X.scale(k, k); text(p.text, 0, 0, p.size, p.dim ? '#c9d2e6' : p.gold ? '#ffe14a' : '#fff', 8); if (p.sub) text(p.sub, 0, p.size * 0.95, 16, '#fff', 5); X.restore();
    }
    pops = pops.filter(p => p.t < p.life);
    // ゆりかごでたまっている点（逃げきるまでは手に入らない）
    const c = g.p.cel; if (S.mode === 'run' && c && c.k === 'cradle' && c.rocks) { const [x, y] = V.project(g.p.x, 2.6, g.p.z), k = 1 + 0.35 * Math.exp(-(S.now - S.potAt) * 9), z = Math.min(46, 25 + c.got / 110); X.save(); X.translate(x, Math.max(topY + 34, y - 74)); X.scale(k, k); text(c.got.toLocaleString('ja-JP'), 0, 0, z, '#ffe14a', 8); text('たまった点', 0, -z * 0.5 - 13, 14, '#fff', 5); X.restore(); }
}

// ------------------------------------------------------------ 1こま
function tick(rdt) {
    S.now += rdt; S.t += rdt; if (noticeT > 0 && (noticeT -= rdt) <= 0) show('notice', false);
    const inp = read(); S.sx = inp.sx;
    if (S.mode === 'shot') {
        const k0 = S.kick; S.kick += rdt;
        const HIT = 0.24, FLY = 0.42, u = clamp((S.kick - HIT) / FLY, 0, 1);
        if (k0 < HIT && S.kick >= HIT) snd.kick();
        if (S.net < 0) { S.ball = [mix(0.1, -2.35, u), 0.2 + Math.sin(u * Math.PI * 0.62) * 1.75, mix(-10.4, 2.05, u)]; S.ballSpin = u > 0 ? 24 : 0; }
        if (S.net < 0 && u >= 1) { S.net = 0; V.field.hitNet(S.ball[0], S.ball[1], 9); V.shake(0.3); snd.net(); snd.roar(); snd.crowd(1, 0.1); show('goal', true); replay('goal'); V.field.goalAds(true); for (let i = 0; i < 5; i++) V.spray(26, -8 + i * 4, 7 + Math.random() * 3, -3 - Math.random() * 9, {c: V.PAPER, v: 3, up: 1.2, life: 2.7, g: 2.2, size: 1.3, w: 4, flut: 5}); navigator.vibrate && navigator.vibrate(60); }
        if (S.net >= 0) { S.net += rdt; const e = Math.min(1, S.net * 2.2); S.ball = [mix(-2.35, -2.2, e), Math.max(0.2, 1.75 - 7 * S.net * S.net), 2.05 - e * 0.35]; S.ballSpin = 3;
            if (S.net > (S.quick ? 0.8 : 1.15)) { S.mode = 'run'; S.t = 0; show('goal', false); show('hud', true); show('moves', !g.tut); snd.crowd(0.6, 1); if (stick.on) touched = true; if (g.tut) hint = 'run'; } }
        V.draw(g, S, 0, rdt); overlay(rdt); return;
    }
    let dt = rdt;
    if (S.mode === 'run') {
        if (S.hold > 0) { S.hold -= rdt; S.scale = 0.02; } else if (S.slow > 0) { S.slow -= rdt; S.scale = 0.3; } else if (g.tut && g.p.n) S.scale += (0.45 - S.scale) * Math.min(1, rdt * 8); else S.scale += (1 - S.scale) * Math.min(1, rdt * 10);
        dt = rdt * S.scale; const n = Math.max(1, Math.ceil(dt / 0.0175));
        if (act && (S.now - act.t > 0.3 || g.p.n)) act = null;
        const cr = !act && wantCradle();
        for (let i = 0; i < n && g.phase === 'run'; i++) { const a = act; C.step(g, {x: inp.x, y: inp.y, path: inp.path / rdt * dt / n, act: a && a.k, ax: a && a.x, ay: a && a.y, cradle: cr}, dt / n); if (a && g.p.cel && g.p.cel.k === a.k) act = null; }
        C.takeEvents(g).forEach(handle);
        put(EL.time.parentNode, 'h', !!g.tut, setHide); put(EL.prac, 'h', !g.tut, setHide); put(EL.time, 't', g.t.toFixed(1), setText);
        shown += (g.score - shown) * Math.min(1, rdt * 12); put(EL.score, 't', Math.round(shown).toLocaleString('ja-JP'), setText);
        const ch = C.chain(g); if (ch !== S.ch) { S.ch = ch; const e = $('chain'); e.hidden = ch <= 1; e.textContent = '×' + ch; e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); }
        put(EL.moves, 'off', g.p.n > 0, C_OFF);
        for (const e of EL.cards) { const k = e.dataset.k, on = !!g.p.cel && g.p.cel.k === k, w = on ? g.p.cel.worth : C.worth(g, k); put(e, 'on', on, C_ON); put(e, 'now', !on && hint === k, C_NOW); put(e, 'half', !on && w < 0.72, C_HALF); put(e.lastChild, 't', Math.round(C.CEL[k].pts * w / 10) * 10 + (k === 'cradle' ? '〜' : ''), setText); }
        if (hint === 'run') { held += inp.path ? rdt : 0; if (held > 0.35 || g.t > 9) hint = null; }
        if (!g.tut && hint !== 'run' && hint !== 'cradle' && hint !== 'bail') { if (g.p.n && g.p.P < 0.1 && g.p.sinceCling > 2.2 && plays < 4) hint = 'shake'; else if (hint === 'shake' && !g.p.n) hint = null; }
        if (g.p.n && g.p.P > 0.25) { S.wh = (S.wh || 0) - rdt; if (S.wh <= 0) { S.wh = 0.13; snd.whoosh(clamp(g.p.meter, 0, 1)); } }
        if ((talk -= dt) < 0) { talk = 0.7 + Math.random() * 0.8; const l = g.mates.filter(m => m.st === 'run' && Math.hypot(m.x - g.p.x, m.z - g.p.z) < 11 && !bubbles.some(b => b.key === 'm' + m.id)); if (l.length && bubbles.length < 3) { const m = pick(l); if (m.kind !== 'mascot') say(m, pick(LINE[m.kind] || (g.t > 9 || m.flung ? LINE.late : LINE.early))); } }
        if (Math.random() < rdt * 0.5) snd.crowd(0.45 + Math.random() * 0.25 + g.p.n * 0.05, 0.8);
    } else if (S.mode === 'crush') { if (S.hold > 0) { S.hold -= rdt; dt = 0.0001; } C.step(g, {}, dt); C.takeEvents(g).forEach(handle); }
    if (S.over && S.mode === 'crush') dt = rdt;
    V.draw(g, S, dt, rdt);
    if (S.snap > 0 && S.mode === 'run' && (S.snap -= rdt) <= 0) { const n = g.p.n; if (n >= 2 && n > (small ? small.w : 1)) { const [x, y] = V.project(g.p.x, 0.7, g.p.z), [x2] = V.project(g.p.x + 2.6, 0.7, g.p.z), w = Math.max(120, (x2 - x) * 2); small = {n, w: n, img: snap(x, y, w, w * 0.78, 420)}; } }
    if (S.snapCradle && S.mode === 'run') { const n = S.snapCradle; S.snapCradle = 0; const [x, y] = V.project(g.p.x, 0.8, g.p.z), [x2] = V.project(g.p.x + 2.7, 0.8, g.p.z), w = Math.max(140, (x2 - x) * 2); small = {n, w: n + 1.5, cradle: true, img: snap(x, y, w, w * 0.78, 420)}; }
    if ((S.mode === 'crush' || S.mode === 'stop') && S.flashAt && S.t > S.flashAt) { S.flashAt = 0; finish(); }
    overlay(rdt);
}
// 遅い端末では、描く細かさを段階的に下げる
let slowT = 0;
function adapt(rdt) { if (S.mode !== 'run' || document.hidden) return; slowT += rdt > 0.024 ? rdt : -rdt * 1.5; if (slowT < 0) slowT = 0; if (slowT > 1.6 && D > 1.05) { slowT = 0; maxD = D > 1.5 ? 1.5 : 1; resize(); } }
let last = 0, manual = false;
function frame(now) { requestAnimationFrame(frame); if (manual) return; const rdt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; if (S.over && !$('over').hidden) { if ((S.idle = (S.idle || 0) + 1) % 3) return; } else S.idle = 0; adapt(rdt); tick(rdt); }
fresh(false); requestAnimationFrame(frame);
document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) snd.quiet(); });
window.__nige = {S, get g() { return g; }, get stick() { return stick; }, get record() { return record; }, get hint() { return hint; }, get lift() { return lastLift; }, V, C, snd, manual(v) { manual = v; }, tick, fresh, shoot, info: () => V.renderer.info.render};
