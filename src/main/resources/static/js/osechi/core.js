// No.011「縁起がききすぎるおせち」。試作 C:\Claude\osechi-action の core.js を tools/to-web100.js で写したもの
// 決まりと物理。物はすべて「球のつながり」で、ふた・箱・机・球どうしで押し合う
export const A = 1, B = 1.1, H = 0.62, TABLE = -0.08, LID = 0.07, SPAN = 60, WIDE = 1.92, MAXP = 1000, STEP = 1 / 120;
const G = 15, clamp = (v, a, b) => v < a ? a : v > b ? b : v, {hypot, sin, cos, abs, min, max, floor} = Math;

// r=球の半径 / chain=となりとの間 / n=一度に来る数 / v=縁起の点 / w=出やすさ / from=出はじめる秒
export const KIND = {
    kazunoko: {name: '数の子', luck: '子孫繁栄', r: [0.1], gap: 0.13, n: 3, v: 5, w: 1.7, from: 0},
    ebi: {name: '海老', luck: '不老長寿', r: [0.13, 0.135, 0.125, 0.105, 0.08], gap: 0.165, n: 1, v: 0, w: 2.2, from: 3},
    kinton: {name: '栗きんとん', luck: '金運上昇', r: [0.12, 0.12, 0.12, 0.12, 0.12], blob: 0.15, n: 1, v: 30, w: 1.7, from: 8},
    mame: {name: '黒豆', luck: 'まめに働く', r: [0.082], n: 9, v: 8, w: 1.8, from: 6},
    buri: {name: 'ぶり', luck: '立身出世', r: [0.085, 0.11, 0.1, 0.075, 0.05], gap: 0.13, n: 1, v: 0, w: 1.5, from: 10},
    namasu: {name: '紅白なます', luck: '水引で結ぶ', r: [0.11, 0.11, 0.11, 0.11], blob: 0.15, n: 1, v: 60, w: 1.5, from: 11},
    renkon: {name: 'れんこん', luck: '見通し良好', r: [0.1, 0.1, 0.1, 0.1, 0.1], ring: 0.15, n: 1, v: 60, w: 1.1, from: 12},
    konbu: {name: '昆布巻', luck: 'よろこぶ', r: [0.11, 0.115, 0.11], gap: 0.13, n: 2, v: 40, w: 1.3, from: 14},
    kamaboko: {name: '紅白かまぼこ', luck: '初日の出', r: [0.1, 0.13, 0.1], gap: 0.11, n: 3, v: 90, w: 1.7, from: 9},
    kuwai: {name: 'くわい', luck: '芽が出る', r: [0.16, 0.05], gap: 0.2, n: 1, v: 20, w: 1.3, from: 18},
    gobo: {name: 'たたきごぼう', luck: '地に根を張る', r: [0.06, 0.06, 0.06, 0.055, 0.05], gap: 0.14, n: 3, v: 20, w: 0.9, from: 22},
    datemaki: {name: '伊達巻', luck: '学問成就', r: null, cloth: [2, 9], gap: 0.125, n: 1, v: 90, w: 1.2, from: 20},
    tai: {name: '鯛', luck: 'めでたい', r: [0.17, 0.235, 0.21, 0.13, 0.07], gap: 0.22, n: 1, v: 300, w: 1, from: 30}
};
export const RISE = [{name: 'ワカシ', s: 1, v: 30}, {name: 'イナダ', s: 1.55, v: 80}, {name: 'ワラサ', s: 2.25, v: 200}, {name: 'ブリ', s: 3.1, v: 500}];
export const FETE = [[60, '還暦'], [70, '古希'], [77, '喜寿'], [80, '傘寿'], [88, '米寿'], [90, '卒寿'], [99, '白寿'], [100, '百寿'], [108, '茶寿'], [111, '皇寿']];

export const rng = seed => { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

export function newGame({seed = 1, teach = true} = {}) {
    const F = () => new Float32Array(MAXP), g = {
        R: rng(seed), t: 0, left: SPAN, phase: 'wait', ev: [], bodies: [], drops: [], id: 1, score: 0, inside: 0, last: '', teach, seen: {}, lost: 0, made: {}, calm: 0, heat: 0, popT: 0, clear: false, parents: 0, kazu: 0, wild: 0, ties: [],
        x: F(), y: F(), z: F(), ox: F(), oy: F(), oz: F(), vx: F(), vy: F(), vz: F(), r: F(), w: F(), bi: new Int32Array(MAXP), off: new Uint8Array(MAXP), b: new Array(MAXP).fill(null), on: new Uint8Array(MAXP), in: new Uint8Array(MAXP), side: new Int8Array(MAXP), hit: new Uint8Array(MAXP), free: [], top: 0,
        box: {x: 0, z: 0, vx: 0, vz: 0, tx: 0, tz: 0, th: 0, om: 0, hold: false, root: 0, press: 0, dx: 0, dz: 0}
    };
    for (let i = MAXP - 1; i >= 0; i--) g.free.push(i);
    g.next = 0.4; g.count = 0;
    return g;
}

// ---- 物を作る・消す
const need = k => { const K = KIND[k]; return K.cloth ? K.cloth[0] * K.cloth[1] : K.r.length; };
export function make(g, k, x, y, z, o = {}) {
    const K = KIND[k], n = need(k); if (g.free.length < n + 4) return null;
    const a = o.a ?? g.R() * 6.283, c = cos(a), s = sin(a), b = {id: g.id++, k, p: [], c: [], s: o.s ?? 1, s1: 1, age: 0, t: g.R(), gold: o.gold || (k === 'kinton' ? 2 : 0), goldT: 0, st: 'fall', in: false, was: false, dir: a, roll: g.R() * 6.28, hop: 0.4 + g.R(), ghost: 0, lit: 0, years: 60, rise: 0, len: 0.2, lv: 0, fx: o.fx || 0, far: 0, gone: 0, job: null, tied: 0, tieT: 0, used: 0};
    for (let i = 0; i < n; i++) {
        const p = g.free.pop(); let u = 0, v = 0, h = 0, r;
        if (K.cloth) { const row = i % K.cloth[0], col = i / K.cloth[0] | 0, q = col * 1.15; r = 0.06; u = cos(q) * (0.03 + col * 0.014); h = sin(q) * (0.03 + col * 0.014); v = (row - 0.5) * 0.3; }
        else { r = K.r[i]; if (K.blob) { const q = i * 2.4; u = cos(q) * K.blob * 0.7; v = sin(q) * K.blob * 0.7; h = (i % 2) * 0.12; } else if (K.ring) { u = cos(i * 1.2566) * K.ring; v = sin(i * 1.2566) * K.ring; } else if (n > 1) u = (i - (n - 1) / 2) * K.gap; }
        g.x[p] = g.ox[p] = x + u * c - v * s; g.y[p] = g.oy[p] = y + h; g.z[p] = g.oz[p] = z + u * s + v * c; g.vx[p] = g.vy[p] = g.vz[p] = 0;
        g.r[p] = r * b.s; g.w[p] = g.r[p] ** 3 * (b.gold ? 2.5 : 1); g.bi[p] = b.id; g.off[p] = 0; g.b[p] = b; g.on[p] = 1; g.in[p] = 0; g.side[p] = 0; g.hit[p] = 0; b.p.push(p); if (p >= g.top) g.top = p + 1;
    }
    const L = (i, j, d, e = 1, m = 0) => b.c.push([i, j, d, e, m]); // m: 0=一定 1=これ以上近づかない
    if (K.cloth) { const [w, l] = K.cloth; b.rolled = 1; for (let i = 0; i < l; i++) { L(i * w, i * w + 1, 0.3); if (i) { L(i * w, i * w - w, K.gap * 0.5); L(i * w + 1, i * w + 1 - w, K.gap * 0.5); } } for (let i = 0; i < l; i++) for (let j = i + 2; j < l; j++) for (const q of [0, 1]) L(i * w + q, j * w + q, hypot(g.x[b.p[i * w]] - g.x[b.p[j * w]], g.y[b.p[i * w]] - g.y[b.p[j * w]], g.z[b.p[i * w]] - g.z[b.p[j * w]]), 0.9); }
    else if (K.blob || K.ring) { for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = hypot(g.x[b.p[i]] - g.x[b.p[j]], g.y[b.p[i]] - g.y[b.p[j]], g.z[b.p[i]] - g.z[b.p[j]]); L(i, j, d, K.blob ? 0.12 : 1); } }
    else for (let i = 0; i < n; i++) { if (i) L(i, i - 1, K.gap); if (i > 1) L(i, i - 2, K.gap * (k === 'ebi' ? 1.75 : 1.97), k === 'ebi' ? 0.5 : k === 'buri' || k === 'tai' ? 0.25 : 0.8); }
    if (b.s !== 1) scale(g, b); g.bodies.push(b); return b;
}
function drop(g, b) { for (const p of b.p) { g.on[p] = 0; g.b[p] = null; g.free.push(p); } b.p = []; b.dead = true; }
function scale(g, b) { const K = KIND[b.k]; if (K.cloth) return; for (let i = 0; i < b.p.length; i++) { const p = b.p[i]; g.r[p] = K.r[i] * b.s; g.w[p] = g.r[p] ** 3 * (b.gold ? 2.5 : 1); } }
export const mid = (g, b) => { let x = 0, y = 0, z = 0; for (const p of b.p) { x += g.x[p]; y += g.y[p]; z += g.z[p]; } const n = b.p.length || 1; return [x / n, y / n, z / n]; };
const push = (g, b, x, y, z) => { for (const p of b.p) { g.vx[p] += x; g.vy[p] += y; g.vz[p] += z; } };
const throwTo = (g, b, x, y, z, T) => { const [a, h, c] = mid(g, b), vx = (x - a) / T, vz = (z - c) / T, vy = (y - h + G * T * T / 2) / T; for (const p of b.p) { g.vx[p] = vx; g.vy[p] = vy; g.vz[p] = vz; } b.ghost = T * 0.86; };
export const worth = b => { const v = b.k === 'ebi' ? floor(b.years) : b.k === 'buri' ? RISE[b.rise].v : b.k === 'kuwai' ? floor(20 + b.len * 90) : KIND[b.k].v; return v * (b.gold ? 3 : 1); };

// ---- 次に来る具を決める。時間とともに切れ目なく間がつまり、同時に来る数も増える
const pace = t => clamp(t / SPAN, 0, 1);
function choose(g) {
    const t = SPAN - g.left, c = Object.keys(KIND).filter(k => KIND[k].from <= t && k !== g.last && !(k === 'buri' && g.bodies.filter(b => b.k === 'buri').length > 1) && !(k === 'tai' && (g.made.tai || 0) > 1) && !(k === 'datemaki' && g.bodies.filter(b => b.k === 'datemaki').length > 2) && !(k === 'gobo' && (g.made.gobo || 0) > 2)), W = k => KIND[k].w * (g.made[k] ? 1 : 3.2), all = c.reduce((a, k) => a + W(k), 0);
    let u = g.R() * all; for (const k of c) { u -= W(k); if (u <= 0) return k; } return c[0] || 'kazunoko';
}
function send(g) {
    const u = pace(SPAN - g.left), i = g.count++; let k, x, z, T = (2.1 - 0.75 * u);
    if (g.teach && i < 3) { k = ['kazunoko', 'ebi', 'kazunoko'][i]; x = [0, 0.95, -0.9][i]; z = [0.45, 0.1, -0.35][i]; T = 2.3; } else {
        k = i === 0 ? 'kazunoko' : choose(g); const d = i === 0 ? 0 : 0.7 + 0.85 * u, a = g.R() * 6.283; if (i === 0) { x = 0; z = 0.45; } else { x = clamp(g.box.tx + cos(a) * d * (0.5 + g.R() * 0.5), -1.45, 1.45); z = clamp(g.box.tz + sin(a) * d * 0.8 * (0.5 + g.R() * 0.5), -1.05, 0.95); if (g.R() < 0.25 * u) { x = -Math.sign(g.box.tx || 1) * (0.9 + g.R() * 0.5); } }
    }
    g.last = k; g.made[k] = (g.made[k] || 0) + 1; const K = KIND[k], d = {id: g.id++, k, x, z, T: i === 0 ? 0.55 : T, t: 0, y: i === 0 ? 2.45 : 6, bodies: [], held: i === 0};
    for (let j = 0; j < K.n; j++) { const q = j * 2.4 + g.R(), e = K.n > 1 ? (k === 'mame' ? 0.08 + 0.05 * Math.sqrt(j) * 2 : k === 'gobo' ? 0 : 0.14) : 0, b = make(g, k, x + cos(q) * e, d.y + (k === 'mame' ? (j % 3) * 0.2 : k === 'gobo' ? j * 0.16 : j * 0.22), z + sin(q) * e, {a: k === 'gobo' ? 0.5 : undefined}); if (b) { b.drop = d; d.bodies.push(b); } }
    g.drops.push(d); g.ev.push({k: 'come', d});
}

// ---- 縁起が起きる
function luck(g, b) { const K = KIND[b.k]; b.st = 'live'; b.age = 0; const first = !g.seen[b.k]; g.seen[b.k] = (g.seen[b.k] || 0) + 1; const d = b.drop; b.drop = null; if (d && !d.told) { d.told = true; g.ev.push({k: 'luck', kind: b.k, name: K.name, luck: K.luck, first, at: mid(g, b)}); if (b.k === 'kazunoko') g.parents++; if (b.k === 'gobo') g.box.root = 3.2; if (b.k === 'tai') g.cheer = 0.55; if (b.k === 'datemaki') g.ev.push({k: 'unroll', b}); } }
const open = g => g.box.th > 0.5;
function live(g, b, dt) {
    const K = KIND[b.k], R = g.R, wide = open(g); b.age += dt; b.lit = max(0, b.lit - dt * 2); const calm = b.gold || b.tied; if (b.gold) { if (b.k !== 'kazunoko' && b.k !== 'kinton' && b.k !== 'buri' && b.k !== 'kuwai') { return; } }
    const touch = b.p.some(p => g.hit[p]);
    // 長く開けておくほど、みんな元気になって外へ出たがる
    if (wide && touch && g.wild > 0.6 && !b.ghost && !calm && b.k !== 'kinton' && b.k !== 'namasu' && R() < dt * (g.wild - 0.6) * (b.k === 'kazunoko' || b.k === 'mame' ? 1.5 : 2.4)) { const [x, , z] = mid(g, b), u = x - g.box.x, v = z - g.box.z, l = hypot(u, v) + 0.25, q = 1.5 + R() * 1.3; push(g, b, u / l * q + (R() - 0.5), 4.6 + R() * 1.8, v / l * q + (R() - 0.5)); b.lit = 1; g.ev.push({k: 'hop', kind: b.k}); }
    const hop = (vy, side) => { const a = R() * 6.283; push(g, b, cos(a) * side, vy * (0.8 + R() * 0.4), sin(a) * side); b.lit = 1; g.ev.push({k: 'hop', kind: b.k}); };
    if (b.k === 'kazunoko') {
        // 子孫繁栄：ふたを閉めた暗がりのほうが、よく増える
        b.hop -= dt * (wide ? 0.3 : 0.55) * max(0, 1 - g.kazu / (13 * max(1, g.parents))); if (b.hop <= 0) { b.hop = 1 + R() * 0.9; const n = g.kazu; if (n < 13 * g.parents && g.free.length > 200) { const [x, y, z] = mid(g, b), c = make(g, 'kazunoko', x + (R() - 0.5) * 0.06, y + 0.07, z + (R() - 0.5) * 0.06, {s: 0.35, gold: b.gold ? 1 : 0}); if (c) { c.st = 'live'; c.in = true; c.hop = 0.9 + R(); for (const p of c.p) { g.in[p] = 1; g.side[p] = g.side[b.p[0]]; } const a = R() * 6.283, u = wide ? 1 : 0.4; push(g, c, cos(a) * 1.1 * u, (2.2 + R() * 2.6) * u, sin(a) * 1.1 * u); c.lit = 1; g.ev.push({k: 'born', gold: c.gold}); } } }
    } else if (b.k === 'ebi') {
        const y0 = b.years; b.years += dt * 1.15; for (const [y, n] of FETE) if (y0 < y && b.years >= y && y > 60) g.ev.push({k: 'fete', name: n, b});
        b.hop -= dt; if (b.hop <= 0 && touch && !calm) { b.hop = 0.6 + R() * 0.8; if (wide) hop(5 + g.wild * 1.6, 1 + g.wild * 1.4); else hop(3, 0.5); const t = b.p[4]; g.vy[t] += 2; }
    } else if (b.k === 'buri') {
        if (!b.gold && b.rise < 3 && b.age > [3.2, 7.5, 13][b.rise]) { b.rise++; b.s1 = RISE[b.rise].s; b.lit = 1; g.ev.push({k: 'rise', name: RISE[b.rise].name, n: b.rise, b}); }
        b.hop -= dt; if (!calm && b.hop <= 0 && touch) { b.hop = 0.8 + R() * 1.3; const f = 1.5 + b.rise * 0.35; push(g, b, 0, f * 0.5, 0); g.vy[b.p[4]] += f * 2; g.vy[b.p[0]] += f * 1.5; g.ev.push({k: 'flap', n: b.rise}); }
    } else if (b.k === 'konbu') {
        // よろこぶ：みんなで拍子をそろえて跳ねる
        const q = (g.t * 1.9) % 1; if (q < b.t2) { if (touch && !calm) { const [x, y, z] = mid(g, b); push(g, b, 0, 2.5, 0); const a = b.p[0], c = b.p[2]; g.vx[a] += 1.5; g.vx[c] -= 1.5; g.vz[a] += 1.1; g.vz[c] -= 1.1; for (let p = 0; p < g.top; p++) if (g.on[p] && g.b[p] !== b && g.in[p]) { const d = hypot(g.x[p] - x, g.y[p] - y, g.z[p] - z); if (d < 0.5 && !g.b[p].gold) g.vy[p] += 1.5 * (1 - d / 0.5); } b.lit = 1; g.ev.push({k: 'dance'}); } } b.t2 = q;
    } else if (b.k === 'kamaboko') {
        // 初日の出：上があいていると昇っていく
        const [, y] = mid(g, b); b.lit = clamp((y - 0.4) * 0.8, 0.15, 1); if (!calm) for (const p of b.p) { const up = wide || !b.in; g.vy[p] += (G * (up ? 1.0 : 0.9) + (up ? (b.in ? 1.5 : 2.6) : 0)) * dt; g.vy[p] *= 1 - 2.2 * dt; g.vx[p] *= 1 - 1.5 * dt; g.vz[p] *= 1 - 1.5 * dt; } if (y > 4.4) { b.gone = 1; g.suns = (g.suns || 0) + 1; g.ev.push({k: 'sun', at: mid(g, b)}); }
    } else if (b.k === 'kuwai') {
        // 芽が出る：上へのびて、ふたを持ち上げる
        const l = b.len; b.len = min(2.4, b.len + dt * 0.085 * (b.gold ? 0.3 : 1)); b.c[0][2] = b.len; if (floor(l * 2) !== floor(b.len * 2)) g.ev.push({k: 'sprout', b}); g.vy[b.p[1]] += (G + 9) * dt; const t = b.p[1], o = b.p[0]; g.vx[t] += (g.x[o] - g.x[t]) * 5 * dt; g.vz[t] += (g.z[o] - g.z[t]) * 5 * dt;
    } else if (b.k === 'datemaki') {
        if (b.rolled && b.age > 0.25) { b.rolled = 0; const w = 2; b.c = []; for (let i = 0; i < 9; i++) { b.c.push([i * w, i * w + 1, 0.3, 1, 0]); if (i) for (const q of [0, 1]) { b.c.push([i * w + q, i * w - w + q, 0.125, 0.6, 0]); b.c.push([i * w + q, i * w - w + 1 - q, 0.325, 0.5, 0]); } if (i > 1) for (const q of [0, 1]) b.c.push([i * w + q, (i - 2) * w + q, i > 5 ? 0.16 : 0.235, 0.35, 0]); } const e = b.p[16], f = b.p[17], a = b.dir; for (const p of [e, f]) { g.vx[p] += cos(a) * 3; g.vy[p] += 3.5; g.vz[p] += sin(a) * 3; } }
    } else if (b.k === 'mame') {
        // まめに働く：こぼれた物を拾ってくる
        b.hop -= dt; if (b.job) { const j = b.job; if (j.b.dead) { b.job = null; } else if (b.ghost <= 0) { const [x, , z] = mid(g, j.b), a = R() * 6.283; if (g.box.th > 1) { throwTo(g, j.b, g.box.x + cos(a) * 0.3, H + 0.35, g.box.z + sin(a) * 0.3, 0.62); throwTo(g, b, g.box.x + cos(a) * 0.3, H + 0.6, g.box.z + sin(a) * 0.3, 0.68); j.b.st = 'back'; b.st = 'back'; g.ev.push({k: 'work', at: [x, 0, z]}); } b.job = null; b.hop = 1.2 + R(); } }
        else if (b.hop <= 0 && g.box.th > 1.2 && touch && !calm) { b.hop = 0.9 + R() * 1.4; let best = null, m = 2.6; for (const q of g.bodies) if (q.st === 'out' && !q.hunted && !q.gone && q.k !== 'mame') { const [x, , z] = mid(g, q), d = hypot(x - g.box.x, z - g.box.z); if (d < m) { m = d; best = q; } } if (best) { const [x, y, z] = mid(g, best); best.hunted = 1; throwTo(g, b, x, y + 0.1, z, 0.42); b.job = {b: best}; } else { const a = R() * 6.283; push(g, b, cos(a) * 1, 1.1, sin(a) * 1); } }
    } else if (b.k === 'tai') { b.hop -= dt; if (b.hop <= 0 && touch && !calm) { b.hop = 1.3 + R() * 1.4; g.vy[b.p[4]] += 4; g.vy[b.p[0]] += 2.5; g.ev.push({k: 'flap', n: 2}); } }
    void K;
}

// ---- 手の動き。hold＝押している（ふたが開く）
export function hold(g, v) { if (g.phase === 'end') return; if (v && !g.box.hold) { g.box.hold = true; if (g.phase === 'wait') { g.phase = 'play'; g.ev.push({k: 'start'}); } g.ev.push({k: 'open'}); } else if (!v && g.box.hold) { g.box.hold = false; g.ev.push({k: 'shut'}); } }
export function drag(g, dx, dz) { const b = g.box; if (!b.hold || g.phase === 'end') return; b.tx = clamp(b.tx + dx, -0.85, 0.85); b.tz = clamp(b.tz + dz, -0.8, 0.7); }

// ---- 物理
const CELL = 0.28, GN = 24, head = new Int32Array(GN * GN), nxt = new Int32Array(MAXP), pa = new Int32Array(24000), pb = new Int32Array(24000);
function pairs(g) {
    head.fill(-1); let n = 0; const big = [], add = (i, j) => { if (g.bi[i] === g.bi[j] || (g.off[i] === 3 && g.off[j] === 3)) return; const d = g.r[i] + g.r[j] + 0.03, x = g.x[i] - g.x[j], y = g.y[i] - g.y[j], z = g.z[i] - g.z[j]; if (x * x + y * y + z * z < d * d && n < 24000) { pa[n] = i; pb[n++] = j; } };
    for (let i = 0; i < g.top; i++) { if (!g.on[i] || g.off[i] === 1 || g.off[i] === 2) continue; if (g.r[i] > 0.14) { for (let j = 0; j < g.top; j++) if (g.on[j] && g.off[j] !== 1 && g.off[j] !== 2 && j !== i && (g.r[j] <= 0.14 || j < i)) add(i, j); continue; } const cx = clamp(floor(g.x[i] / CELL) + 12, 0, GN - 1), cz = clamp(floor(g.z[i] / CELL) + 12, 0, GN - 1); for (let a = max(0, cx - 1); a <= min(GN - 1, cx + 1); a++) for (let c = max(0, cz - 1); c <= min(GN - 1, cz + 1); c++) for (let j = head[a + c * GN]; j >= 0; j = nxt[j]) add(i, j); nxt[i] = head[cx + cz * GN]; head[cx + cz * GN] = i; } void big;
    return n;
}
function solid(g, i, first) {
    const B0 = g.box, r = g.r[i]; if (g.off[i] === 1) { if (g.y[i] < TABLE + r) g.y[i] = TABLE + r; return; } let x = g.x[i] - B0.x, y = g.y[i], z = g.z[i] - B0.z, mx = 0, mz = 0, hit = 0, grip = 0;
    if (y >= H) g.in[i] = abs(x) < A + 0.05 && abs(z) < A + 0.05 ? 1 : 0;
    // ふた（奥の辺を軸に回る板）
    if (!g.nolid) { const th = B0.th, s = sin(th), c = cos(th), Y = y - H, Z = z + B, along = Y * s + Z * c, d = -Y * c + Z * s; if (along > -0.05 && along < B * 2 + 0.04 && abs(x) < B + 0.02 && (y > H - 0.35 || g.in[i])) { if (!g.side[i]) g.side[i] = d >= 0 ? 1 : -1; if (g.side[i] > 0) { if (d < r) { const e = r - d; y -= c * e * 0.6; z += s * e * 0.6; B0.press += e; if (along > 0.3) B0.need = max(B0.need, e * 0.55 / along); hit = 1; } } else if (d > -r - LID) { const e = d + r + LID; y += c * e; z -= s * e; hit = 1; grip = 0.25; } } else g.side[i] = d >= 0 ? 1 : -1; }
    if (g.in[i] && y < H) { const m = A - r; if (x > m) { x = m; grip = 0.15; hit = 1; } else if (x < -m) { x = -m; grip = 0.15; hit = 1; } if (z > m) { z = m; grip = 0.15; hit = 1; } else if (z < -m) { z = -m; grip = 0.15; hit = 1; } if (y < r) { y = r; grip = 0.5; hit = 1; } }
    else if (!g.in[i]) { const ax = abs(x), az = abs(z), m = B + r; if (y < H + r * 0.7 && ax < m && az < m) { if (y > H) { y = H + r * 0.7; hit = 1; grip = 0.1; const k = 0.02; if (ax > az) x += Math.sign(x) * k; else z += Math.sign(z) * k; } else if (ax > az) x = Math.sign(x) * m; else z = Math.sign(z) * m; } if (y < TABLE + r) { y = TABLE + r; hit = 1; grip = -0.35; } }
    else if (y < H + r * 0.6 && (abs(x) > A - 0.02 || abs(z) > A - 0.02)) { y = H + r * 0.6; hit = 1; }
    g.x[i] = x + B0.x; g.y[i] = y; g.z[i] = z + B0.z; if (hit) { g.hit[i] = 1; if (grip > 0) { mx = B0.dx; mz = B0.dz; g.x[i] -= (g.x[i] - g.ox[i] - mx) * grip; g.z[i] -= (g.z[i] - g.oz[i] - mz) * grip; } else if (grip < 0) { g.x[i] += (g.x[i] - g.ox[i]) * grip; g.z[i] += (g.z[i] - g.oz[i]) * grip; } } void first;
}
function physics(g, dt) {
    const B0 = g.box, N = g.top;
    // 箱は指を追う。急に動かすと中身が流れる
    { const k = B0.root > 0 ? 9 : 130, c = B0.root > 0 ? 12 : 21, x0 = B0.x, z0 = B0.z; B0.vx += ((B0.tx - B0.x) * k - B0.vx * c) * dt; B0.vz += ((B0.tz - B0.z) * k - B0.vz * c) * dt; B0.x += B0.vx * dt; B0.z += B0.vz * dt; B0.dx = B0.x - x0; B0.dz = B0.z - z0; B0.root = max(0, B0.root - dt); }
    // ふたは押すと開き、はなすと落ちる
    { if (g.nolid) { B0.th = 0; B0.om = 0; } const want = (B0.hold || g.popT > 0) && !g.sealed; B0.om += (want ? (WIDE - B0.th) * 420 - B0.om * 30 : -62 - B0.om * 1.5) * dt; B0.om = clamp(B0.om, -13, 22); B0.th += B0.om * dt; if (B0.th < 0) { if (B0.om < -3) g.ev.push({k: 'clap', f: min(1, -B0.om / 13)}); B0.th = 0; B0.om = 0; } if (B0.th > WIDE + 0.1) { B0.th = WIDE + 0.1; B0.om = 0; } B0.press = 0; B0.need = 0; }
    for (let i = 0; i < N; i++) { if (!g.on[i]) continue; const b = g.b[i]; g.ox[i] = g.x[i]; g.oy[i] = g.y[i]; g.oz[i] = g.z[i]; if (b.st === 'fall' && b.drop) { g.vx[i] = g.vz[i] = 0; g.vy[i] = b.drop.held ? 0 : -(b.drop.y - H) / b.drop.T; } else g.vy[i] -= G * dt; g.x[i] += g.vx[i] * dt; g.y[i] += g.vy[i] * dt; g.z[i] += g.vz[i] * dt; g.hit[i] = 0; }
    const n = pairs(g);
    for (let it = 0; it < 3; it++) {
        for (const b of g.bodies) { const s = KIND[b.k].cloth || b.k === 'kuwai' ? 1 : b.s; for (const q of b.c) { const i = b.p[q[0]], j = b.p[q[1]], L = q[2] * s, x = g.x[j] - g.x[i], y = g.y[j] - g.y[i], z = g.z[j] - g.z[i], d = Math.sqrt(x * x + y * y + z * z) || 1e-4; if (q[4] && d > L) continue; const e = (d - L) / d * 0.5 * q[3]; g.x[i] += x * e; g.y[i] += y * e; g.z[i] += z * e; g.x[j] -= x * e; g.y[j] -= y * e; g.z[j] -= z * e; } }
        for (const t of g.ties) { const a = t.a, b = t.b; if (a.dead || b.dead) continue; const i = a.p[0], j = b.p[0], x = g.x[j] - g.x[i], y = g.y[j] - g.y[i], z = g.z[j] - g.z[i], d = Math.sqrt(x * x + y * y + z * z) || 1e-4; if (d < t.L) continue; const e = (d - t.L) / d * 0.3; g.x[i] += x * e; g.y[i] += y * e; g.z[i] += z * e; g.x[j] -= x * e; g.y[j] -= y * e; g.z[j] -= z * e; }
        for (let k = 0; k < n; k++) {
            const i = pa[k], j = pb[k], R = g.r[i] + g.r[j], x = g.x[j] - g.x[i], y = g.y[j] - g.y[i], z = g.z[j] - g.z[i], q = x * x + y * y + z * z; if (q >= R * R) continue; const d = Math.sqrt(q) || 1e-4, e = (R - d) / d, mi = g.w[i], mj = g.w[j], wi = mj / (mi + mj), wj = 1 - wi, a = e * 0.72;
            g.x[i] -= x * a * wi; g.y[i] -= y * a * wi; g.z[i] -= z * a * wi; g.x[j] += x * a * wj; g.y[j] += y * a * wj; g.z[j] += z * a * wj; g.hit[i] = g.hit[j] = 1;
            if (it === 0) { touchGold(g, g.b[i], g.b[j], dt); const f = 0.22, ux = (g.x[i] - g.ox[i]) - (g.x[j] - g.ox[j]), uz = (g.z[i] - g.oz[i]) - (g.z[j] - g.oz[j]); g.x[i] -= ux * f * wi; g.z[i] -= uz * f * wi; g.x[j] += ux * f * wj; g.z[j] += uz * f * wj; }
        }
        for (let i = 0; i < N; i++) if (g.on[i]) solid(g, i, it === 0);
    }
    if (B0.need > 0 && B0.th < 1.3) { B0.th += B0.need; if (B0.om < 0) B0.om *= 0.55; }
    const iv = 1 / dt; for (let i = 0; i < N; i++) { if (!g.on[i]) continue; let x = (g.x[i] - g.ox[i]) * iv, y = (g.y[i] - g.oy[i]) * iv, z = (g.z[i] - g.oz[i]) * iv; const s = Math.sqrt(x * x + y * y + z * z); if (s > 11) { const k = 11 / s; x *= k; y *= k; z *= k; } const k = g.hit[i] ? 0.985 : 0.999; g.vx[i] = x * k; g.vy[i] = y * k; g.vz[i] = z * k; }
}
function touchGold(g, a, b, dt) {
    if (a.k === 'namasu' !== (b.k === 'namasu')) { const s = a.k === 'namasu' ? a : b, o = s === a ? b : a; if (!o.tied && !o.gold && s.used < 8 && s.st === 'live' && o.st === 'live' && o.k !== 'kinton') { o.tieT += dt; if (o.tieT > 0.35) { o.tied = 1; o.lit = 1; s.used++; g.ev.push({k: 'tie', kind: o.k}); } } }
    if (!a.gold === !b.gold) return; const s = a.gold ? a : b, o = s === a ? b : a; if (s.gold < 2 || s.used >= 7 || o.k === 'namasu' || o.st !== 'live' || s.st !== 'live') return; o.goldT += dt * 0.35; if (o.goldT > 0.55) { o.gold = s.gold - 1; o.lit = 1; s.used++; scale(g, o); if (KIND[o.k].cloth) for (const p of o.p) g.w[p] *= 2.5; g.ev.push({k: 'gold', kind: o.k}); } }

// ---- 1こま（STEP 秒）
export function step(g, dt) {
    g.t += dt; if (g.phase === 'play') { if (g.seen.kazunoko) g.left = max(0, g.left - dt); }
    if (g.phase !== 'end' || g.sealed) { /* つづく */ }
    if (g.phase !== 'end') { g.next -= dt; if (g.next <= 0 && g.left > 1.6) { const waiting = g.count > 0 && g.drops.length && (g.count === 1 || (g.teach && g.count < 3)); if (!waiting) { send(g); const u = pace(SPAN - g.left); g.next = g.teach && g.count < 3 ? 1.5 : (2.5 - 1.2 * u) * (0.75 + g.R() * 0.5); } } }
    for (const d of g.drops) { if (d.held && g.box.th > 1.35) d.held = false; if (!d.held) d.t += dt; } g.drops = g.drops.filter(d => d.bodies.some(b => b.st === 'fall' && !b.dead));
    physics(g, dt);
    g.popT = max(0, g.popT - dt); let n = 0, v = 0, kz = 0, clear = false; const B0 = g.box;
    for (const b of g.bodies) {
        if (b.ghost > 0) b.ghost -= dt; { const o = b.ghost > 0 ? 1 : b.st === 'out' ? 2 : b.st === 'fall' && b.drop ? 3 : 0; if (o !== b.o) { b.o = o; for (const p of b.p) g.off[p] = o; } } if (b.s < b.s1) { b.s = min(b.s1, b.s + dt * (b.k === 'buri' ? 1.6 : 2)); scale(g, b); }
        let inn = 0, low = 9, hit = false; for (const p of b.p) { const x = g.x[p] - B0.x, z = g.z[p] - B0.z; if (abs(x) < A + 0.05 && abs(z) < A + 0.05 && g.y[p] < H + 1.1 && g.side[p] > 0) inn++; if (g.y[p] < low) low = g.y[p]; if (g.hit[p]) hit = true; } b.in = inn * 2 > b.p.length;
        if (b.st === 'fall' && hit) { if (b.in) luck(g, b); else { b.st = 'loose'; b.drop = null; g.ev.push({k: g.box.th < 0.5 && low > H ? 'bonk' : 'miss', kind: b.k}); } }
        else if ((b.st === 'loose' || b.st === 'back' || b.st === 'out') && hit && b.in && b.ghost <= 0) { b.hunted = 0; if (b.age || b.st === 'back') { b.st = 'live'; } else { b.drop = {}; luck(g, b); } }
        if (b.st === 'live') { if (g.phase !== 'end') live(g, b, dt); if (!b.in && low < H * 0.7 && !b.job && b.ghost <= 0) { b.st = 'out'; g.lost++; g.ev.push({k: 'spill', kind: b.k, v: worth(b)}); } } else if (b.st === 'loose' && hit && !b.in && low < 0.2) b.st = 'out';
        if (b.st === 'out' || b.st === 'loose') { b.fx += dt; const [x, , z] = mid(g, b); if (abs(x) > 4 || abs(z) > 3.6) b.gone = max(b.gone, 0.01); } if (b.st === 'live' && b.in) { n++; v += worth(b); if (b.k === 'kazunoko') kz++; if (b.k === 'renkon') clear = true; }
    }
    g.kazu = kz; g.inside = n; g.score = v; g.clear = clear;
    if (g.cheer > 0) { g.cheer -= dt; if (g.cheer <= 0) { g.ev.push({k: 'cheer'}); for (const b of g.bodies) if (b.st === 'live' && b.in && !b.gold && !b.tied) push(g, b, (g.R() - 0.5) * 1.4, 3.6 + g.R() * 1.6, (g.R() - 0.5) * 1.4); } }
    // ぱちんと閉めた瞬間に、みんな静かになる
    if (!B0.hold && B0.th < 0.3 && g.wild > 0) { if (g.wild > 0.25) g.ev.push({k: 'hush', f: g.wild}); g.wild = 0; for (let i = 0; i < g.top; i++) if (g.on[i] && g.in[i]) { g.vx[i] *= 0.3; g.vy[i] *= 0.3; g.vz[i] *= 0.3; } } else if (B0.th > 0.5 && g.phase === 'play') g.wild = min(1.6, g.wild + dt / 2.1);
    // 閉めっぱなしだと、中の元気がたまって はじける
    if (B0.th < 0.5 && g.phase === 'play') { let e = 0; for (const b of g.bodies) if (b.st === 'live' && b.in && !b.gold) e += b.k === 'kazunoko' ? 0.0022 : b.k === 'ebi' ? 0.06 : b.k === 'buri' ? 0.04 + b.rise * 0.02 : b.k === 'konbu' ? 0.05 : b.k === 'tai' ? 0.12 : b.k === 'kamaboko' ? 0.05 : 0.008; g.heat += dt * (0.10 + min(0.42, e)); if (g.heat > 1) { g.heat = 0; g.popT = 0.3; g.ev.push({k: 'burst'}); for (let i = 0; i < g.top; i++) if (g.on[i] && g.in[i] && g.b[i].st === 'live') { const y = g.y[i]; if (y > 0.2) { const u = (y - 0.2) * 1.9, x = g.x[i] - B0.x, z = g.z[i] - B0.z; g.vy[i] += (3.2 + g.R() * 2) * min(1, u + 0.25); g.vx[i] += x * 2.2 * u; g.vz[i] += z * 2.2 * u + 0.6; } } } } else g.heat = max(0, g.heat - dt * 1.6);
    // こぼれた物が増えすぎたら、古い物から消す
    const out = g.bodies.filter(b => b.st === 'out'); if (out.length > 90) out.sort((a, b) => b.fx - a.fx)[0].gone = max(0.01, out[0].gone); for (const b of g.bodies) { if (b.gone) { b.gone += dt * 2; if (b.gone > 1) drop(g, b); } } if (g.bodies.some(b => b.dead)) g.bodies = g.bodies.filter(b => !b.dead);
    if (g.phase === 'play' && g.left <= 0) { g.phase = 'end'; g.sealed = true; g.box.hold = false; g.endT = 0; g.ev.push({k: 'over'}); }
    if (g.phase === 'end') { g.endT += dt; if (g.endT < 1) g.gap = B0.th; }
}

// ---- できあがったおせちの中身
export function tally(g) {
    const c = {}, all = g.bodies.filter(b => b.st === 'live' && b.in); for (const b of all) { const q = c[b.k] || (c[b.k] = {k: b.k, n: 0, v: 0, gold: 0, best: 0}); q.n++; q.v += worth(b); if (b.gold) q.gold++; q.best = max(q.best, b.k === 'ebi' ? floor(b.years) : b.k === 'buri' ? b.rise : b.k === 'kuwai' ? b.len : 0); }
    return {list: Object.values(c).sort((a, b) => b.v - a.v), score: all.reduce((a, b) => a + worth(b), 0), n: all.length, gold: all.filter(b => b.gold).length, tied: all.filter(b => b.tied).length, lost: g.bodies.filter(b => b.st === 'out').length, suns: g.suns || 0, gap: g.gap || 0};
}
