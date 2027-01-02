// No.011「縁起がききすぎるおせち」。試作 C:\Claude\osechi-action の game.js を tools/to-web100.js で写したもの
// 進行：閉じた重箱 → 押すとふたが開いて始まる → 60秒 → 年が明ける → できあがり
import {newGame, step, hold, drag, tally, STEP, H} from './core.js?v=2b24e08acc';
import {createView} from './view.js?v=2b24e08acc';
import {createSound} from './sound.js?v=2b24e08acc';
import {verdict, rows, code, kan} from './words.js?v=2b24e08acc';
const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search), TEST = qs.has('test');
const store = {get(k) { try { return localStorage.getItem('osechi-' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('osechi-' + k, v); } catch (e) { /* 保存できない端末もある */ } }};
// 置き場（試作では画面いっぱい、web100 では上の帯より下）と、web100 の部品（シェアから来た相手の記録、遊ばれた数。試作には無い）
const root = document.querySelector('.osechi-stage') || document.body, W100 = window.WEB100 || {rival: +qs.get('rival') || 0, record: qs.get('record') || '', tell() {}, url: c => 'https://web100tsukuru.com/osechi/r/' + c}; let SW = innerWidth, SH = innerHeight;
const show = (id, v) => { $(id).hidden = !v; };
let muted = qs.get('mute') === '1' || store.get('mute') === '1', view, g, T = 0, last = performance.now(), acc = 0, fine = 1, res = null, shut1 = false, hush1 = false, slow = 0; const sound = createSound(() => muted);
try { view = createView($('g3d')); } catch (e) { window.bootFail('3Dの画面を出せませんでした。もう一度開くか、ほかのブラウザで試してください。'); throw e; }
const resize = () => { SW = $('touch').clientWidth || innerWidth; SH = $('touch').clientHeight || innerHeight; view.resize(SW, SH, Math.min(2, devicePixelRatio || 1, Math.sqrt(1.6e6 / (SW * SH))) * fine); root.classList.toggle('wide', SW > SH * 1.1); }; addEventListener('resize', resize);
const hint = t => { const e = $('hint'); if (e.dataset.t === t) return; e.dataset.t = t; if (t) e.textContent = t; e.classList.toggle('in', !!t); };
function ready() {
    const taught = store.get('taught') === '1'; g = newGame({seed: TEST && +qs.get('seed') || 1 + Math.random() * 1e9, teach: !taught || qs.has('teach')}); view.reset(); res = null; id = null; keys.clear(); shut1 = hush1 = !g.teach; shown = -1; document.body.dataset.mode = 'wait'; show('title', true); $('lead').textContent = W100.rival ? '相手の縁起は、' + W100.record : '年が明けるまで、重箱におさめる。'; $('lead').classList.toggle('vs', !!W100.rival); show('hud', false); show('over', false); $('says').textContent = ''; hint('');
}
// ---- 縁起の文字。いちどに出すのは1つだけ
let cur = null; function say(top, big, small) { const box = $('says'); if (cur && cur.isConnected) { if (small && !cur.small && performance.now() - cur.t0 < 750) return; cur.remove(); } const e = document.createElement('div'); e.className = 'say' + (small ? ' s' : ''); e.small = small; e.t0 = performance.now(); if (top) { const i = document.createElement('i'); i.textContent = top; e.append(i); } const b = document.createElement('b'); b.textContent = big; e.append(b); box.append(e); cur = e; const [x, y] = view.spot(g.box.x, H + 0.35, g.box.z - 1.05), w = e.offsetWidth; e.style.left = Math.max(8, Math.min(SW - w - 8, x - w / 2)) + 'px'; e.style.top = Math.max(92, y - e.offsetHeight) + 'px'; setTimeout(() => e.remove(), small ? 950 : 1500); }
let pops = 0; function bump() { const e = $('num'); e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); }
function events() {
    for (const e of g.ev) {
        view.on(e, g); sound.play(e, g);
        if (e.k === 'start') { document.body.dataset.mode = 'play'; show('title', false); show('hud', true); W100.tell('start'); } else if (e.k === 'luck') { say(e.name, e.luck, !e.first); bump(); } else if (e.k === 'rise') { say('出世', e.name, e.n < 3); bump(); } else if (e.k === 'fete') say('海老', e.name, true); else if (e.k === 'clap') { shut1 = true; if (navigator.vibrate && g.phase === 'play') navigator.vibrate(8); } else if (e.k === 'hush') { hush1 = true; if (g.teach) store.set('taught', '1'); } else if (e.k === 'burst') { say('', 'はじけた', true); if (navigator.vibrate) navigator.vibrate([30, 20, 50]); } else if (e.k === 'over') end();
    } g.ev.length = 0; void pops;
}
function end() { document.body.dataset.mode = 'end'; id = null; hint(''); show('hud', false); store.set('taught', '1'); if (cur) cur.remove(); res = {t: 0, step: 0}; W100.tell('end'); view.E.on = true; view.E.look = 0; }
// ---- 年が明けてから：閉じる → 鐘 → ふたが上がる → できあがり
function ending(dt) {
    const E = view.E; res.t += dt; const t = res.t;
    if (res.step === 0 && t > 0.28) { res.step = 1; sound.gong(); const e = document.createElement('div'); e.className = 'say new'; const b = document.createElement('b'); b.textContent = '謹賀新年'; e.append(b); $('says').append(e); setTimeout(() => e.remove(), 1900); }
    if (res.step === 1 && t > 1.7) { res.step = 2; E.th = g.box.th; E.look = 1; res.r = tally(g); g.nolid = true; }
    if (res.step >= 2) E.lift = Math.min(1, (t - 1.7) / 0.75);
    if (res.step === 2 && t > 2.9) { res.step = 3; res.photo = view.photo(1080); result(); }
}
function result() {
    const r = res.r, b = +store.get('best') || 0; res.say = verdict(r); res.text = res.say.text; res.code = code(r, res.say); res.rows = rows(r, root.classList.contains('wide') && SH > 480 ? 6 : 3); show('over', true); $('over').classList.remove('go'); void $('over').offsetWidth; $('over').classList.add('go'); $('name').textContent = ''; for (const s of res.text.split(/(?<=、)/)) { const x = document.createElement('span'); x.textContent = s; $('name').append(x); } $('list').textContent = ''; for (const q of res.rows) { const li = document.createElement('li'); for (const [c, s] of [['a', q.name], ['b', q.n], ['c', q.note]]) { const x = document.createElement('span'); x.className = c; x.textContent = s; li.append(x); } $('list').append(li); }
    $('rn').textContent = kan(r.score); $('sum').classList.toggle('vs', !!W100.rival); $('rec').textContent = W100.rival ? (r.score > W100.rival ? `相手の ${W100.record}に、勝ちました` : r.score === W100.rival ? `相手と同じ ${W100.record}です` : `相手の ${W100.record}には、とどきませんでした`) : r.score > b ? (b ? 'これまでで最高' : '') : 'これまでの最高 ' + kan(b); if (r.score > b) store.set('best', r.score); sound.done(); res.shown = true;
}
const tip = () => { if (g.phase === 'wait' || g.drops.some(d => d.held)) return '押している間、ふたが開く'; if (g.phase !== 'play' || !g.teach) return ''; if (!g.box.hold && g.box.th < 0.06) shut1 = true; if (!shut1) return g.count === 1 && g.drops.length ? '' : 'はなすと、閉まる'; if (g.count === 2 && g.drops.length) return g.box.hold ? '押したまま、輪の所へ動かす' : '押して、輪の所へ動かす'; if (!hush1 && g.wild > 0.6) return 'あばれてきたら、はなして閉める'; return ''; };
let shown = -1, sec = 99, fr = 0, tm = 0;
function frame(now) {
    requestAnimationFrame(frame); const real = Math.min(0.1, Math.max(0, now - last) / 1000); last = now; T += real;
    if (!window.__stop && !(res && res.t > 9)) { acc += real * (now < slow ? 0.25 : 1); let n = 0; while (acc >= STEP && n++ < 9) { if (window.__bot) window.__bot(g, STEP); step(g, STEP); acc -= STEP; if (g.ev.length) events(); } if (n >= 9) acc = 0; }
    if (g.ev.length) events(); if (keys.size) { const s = 2.6 * real; let x = 0, z = 0; for (const k of keys) { x += {ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1}[k] || 0; z += {ArrowUp: -1, ArrowDown: 1, KeyW: -1, KeyS: 1}[k] || 0; } drag(g, x * s, z * s); } if (res) ending(real);
    const l = Math.ceil(g.left); if (l !== sec) { if (l < sec && l <= 5 && l > 0 && g.phase === 'play') sound.play({k: 'tick'}, g); sec = l; $('left').textContent = l; $('hud').classList.toggle('soon', l <= 10); } if (g.score !== shown) { const d = g.score - (shown < 0 ? g.score : shown); shown = Math.abs(d) < 3 ? g.score : shown < 0 ? g.score : shown + Math.round(d * 0.3) || g.score; $('num').textContent = kan(shown); } hint(tip()); view.draw(g, T, real);
    if (!TEST) { fr++; tm += real; if (fr === 90) { if (tm / fr > 0.0205 && tm / fr < 0.09 && fine > 0.55) { fine *= 0.84; resize(); } fr = 0; tm = 0; } }
}
// ---- 画像：できあがったおせちを真上から。下に、ひとことと中身
function picture() {
    const W = 1080, HH = 1350, c = document.createElement('canvas'); c.width = W; c.height = HH; const x = c.getContext('2d'), F = getComputedStyle(document.body).fontFamily, M = getComputedStyle(root).getPropertyValue('--m'); x.fillStyle = '#1c0f0a'; x.fillRect(0, 0, W, HH); x.drawImage(res.photo, 0, 0, W, W); const q = x.createLinearGradient(0, 900, 0, 1080); q.addColorStop(0, 'rgba(28,15,10,0)'); q.addColorStop(1, 'rgba(28,15,10,1)'); x.fillStyle = q; x.fillRect(0, 900, W, 181);
    const t = (s, a, y, z, o = {}) => { z = z; do { x.font = `${o.w || 700} ${z}px ${o.f || F}`; z -= 2; } while (o.max && x.measureText(s).width > o.max && z > 12); x.textAlign = o.al || 'left'; x.fillStyle = o.c || '#fff8ea'; x.fillText(s, a, y); return x.measureText(s).width; };
    t(res.text, W / 2, 1108, 62, {f: M, al: 'center', max: 980, c: '#ffe7a4'}); res.rows.slice(0, 3).forEach((r, i) => { const a = W / 2 + (i - 1) * 330; t(`${r.name} ${r.n}`, a, 1188, 36, {al: 'center', max: 310}); t(r.note, a, 1230, 27, {al: 'center', max: 310, c: '#d8c3a0', w: 600}); }); x.fillStyle = 'rgba(242,192,83,.5)'; x.fillRect(60, 1260, W - 120, 2); t('縁起がききすぎるおせち', 60, 1315, 34, {f: M}); t(`縁起 ${kan(res.r.score)}`, W - 60, 1315, 34, {al: 'right', c: '#ffd978'}); return c;
}
const text = () => `縁起がききすぎるおせちを作りました。\n${res.text}`;
// ---- 指・マウス・キー。押している間だけ開く
const pad = $('touch'), keys = new Set(); let id = null, px = 0, py = 0; const off = () => { id = null; if (!keys.size) hold(g, false); events(); };
pad.addEventListener('pointerdown', e => { if (e.button || id !== null || g.phase === 'end') return; e.preventDefault(); id = e.pointerId; try { pad.setPointerCapture(id); } catch (x) { /* なくてもよい */ } px = e.clientX; py = e.clientY; sound.on(); hold(g, true); events(); });
pad.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const [ux, uz] = view.unit(); drag(g, (e.clientX - px) * ux * 1.3, (e.clientY - py) * uz * 1.2); px = e.clientX; py = e.clientY; });
// iPhone：音は指をはなしたときにしか鳴らし始められない。長押しの虫めがねと、速い2回押しの拡大も止める
pad.addEventListener('touchstart', e => e.preventDefault(), {passive: false}); pad.addEventListener('touchend', e => { e.preventDefault(); if (g.phase !== 'wait') sound.on(); }, {passive: false});
for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(k, e => { if (e.pointerId === id) off(); });
const KEY = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
addEventListener('keydown', e => { if (e.target.closest && e.target.closest('button') && e.code !== 'Space' || e.ctrlKey || e.metaKey) return; if (res && res.shown && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) { if (e.target.closest && e.target.closest('button')) return; e.preventDefault(); ready(); return; } if (!KEY.includes(e.code)) return; if (e.target.closest && e.target.closest('button')) e.target.blur(); e.preventDefault(); if (e.repeat || g.phase === 'end') return; keys.add(e.code); sound.on(); hold(g, true); events(); });
addEventListener('keyup', e => { if (!keys.delete(e.code)) return; if (!keys.size && id === null) { hold(g, false); events(); } });
const stop = () => { keys.clear(); if (g.box.hold) off(); }; addEventListener('blur', stop); document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) { stop(); sound.quiet(); } else if (g.phase !== 'wait') sound.on(); }); addEventListener('contextmenu', e => e.preventDefault()); for (const k of ['touchmove', 'gesturestart']) document.addEventListener(k, e => { if (!e.target.closest || !e.target.closest('#over')) e.preventDefault(); }, {passive: false});
$('again').onclick = () => { ready(); sound.on(); }; $('share').onclick = () => { W100.tell('share'); open('https://x.com/intent/post?text=' + encodeURIComponent(text() + '\n') + '&url=' + encodeURIComponent(W100.url(res.code)), '_blank', 'noopener'); };
$('save').onclick = () => { W100.tell('save'); picture().toBlob(async b => { const f = new File([b], 'osechi.png', {type: 'image/png'}); if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({files: [f]})) { try { await navigator.share({files: [f]}); } catch (e) { /* やめた */ } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }); };
const mute = () => { $('mute').textContent = muted ? '音 なし' : '音 あり'; $('mute').setAttribute('aria-label', muted ? '音を出す' : '音を消す'); }; $('mute').onclick = e => { muted = !muted; store.set('mute', muted ? '1' : '0'); mute(); if (muted) sound.quiet(); else sound.on(); e.currentTarget.blur(); }; mute();
resize(); ready(); show('loading', false); if (TEST) window.__osechi = {get g() { return g; }, get res() { return res; }, view, ready, tally, picture, text, sound};
try { sessionStorage.removeItem('osechi-boot'); } catch (e) { /* なし */ } requestAnimationFrame(frame);
