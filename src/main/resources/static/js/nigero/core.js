// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の core.js を tools/to-web100.js で写したもの
// ゴールのあとの追いかけっこの決まり（絵なし。ブラウザでも Node でも動く）
// 座標：x は右、z は手前（+）。ゴールラインが z=0、ピッチは奥（z がマイナス）へ広がる。長さの単位は m、時間は秒
export const FIELD = {x: 24, zMin: -59.8, zMax: 4.4, goalW: 3.66, goalD: 2.3};
export const RULE = {
    speed: 7.7, accel: 9,
    slow: [1, 0.8, 0.65, 0.52, 0.42, 0.34],   // しがみつかれた重さごとの足の速さ
    slots: 5,                                 // 5人までは引きずれる。次で潰れる
    shakeFloor: 2.4, shakeGain: 7,            // 振りの量（棒の動き／秒）がここから効く
    need: n => 0.24 + 0.12 * n,               // 振りほどくのに要る時間（しっかり振ったとき）
    shakeDecay: 0.45,
    freeAfterFling: 0.7, boost: 1.22, boostTime: 0.9,
    last: 90                                  // ここまで逃げたら主審が試合を再開する
};
// セレブレーション。やっている間は逃げられない（隙）。途中でつかまると点は入らない
export const CEL = {
    slide: {name: 'ヒザスラ', pts: 300, dur: 1.0},
    suu: {name: 'スー', pts: 500, dur: 0.95, up: 0.12, land: 0.66, h: 1.45},
    cradle: {name: 'ゆりかご', pts: 100, beat: 0.55, join: 2.5, max: 4, tell: 0.55} // 1ゆれごとに 100×（自分＋並んだ人数）。並んだ仲間は、しばらくすると我慢できずに抱きつく（tell 秒前に両手を広げる）
};
// fresh：使った技は半分の点になり、fresh 秒でひとつ分もどる（連打が得にならないように）。stagger：技の途中でつかまると、振りほどくのに余計にかかる
export const SCORE = {sec: 20, fling: n => 20 * n * (n + 1), near: 4.5, nearStep: 0.5, nearMax: 3, chain: 0.5, chainMax: 4, over: 300, fresh: 6, tire: 0.5, stagger: 1.6};
export const worth = (g, k) => Math.pow(SCORE.tire, g.p.used[k]); // いまの技の値打ち（1が満点）
export const chain = g => 1 + Math.min(SCORE.chainMax, g.p.chain) * SCORE.chain; // つかまらずに技を決め続けるほど上がり、抱きつかれると戻る
// 難しさの調整（ease・breath：練習のあと、残りの仲間が走り出すまでの余裕と、抱きつかれない秒数。sim.js で比べて決めた）
export const TUNE = {ease: 4, breath: 2, turn: 1.5, spd: 0.96, need: 0.85, late: 1.1, hug: 1};
// 種類ごとの足の速さ・飛びつく距離・重さ
export const KIND = {
    field: {spd: [5.9, 7.0], lunge: 2.3, w: 1, r: 0.42},
    gk: {spd: [7.1, 7.1], lunge: 3.7, w: 1, r: 0.45},
    sub: {spd: [6.1, 7.2], lunge: 2.3, w: 1, r: 0.42},
    boss: {spd: [7.2, 7.2], lunge: 2.0, w: 1, r: 0.42},
    staff: {spd: [6.0, 6.4], lunge: 2.0, w: 1, r: 0.42},
    mascot: {spd: [5.9, 5.9], lunge: 2.2, w: 2, r: 0.72},
    fan: {spd: [6.2, 7.6], lunge: 2.2, w: 1, r: 0.42}
};
// 出てくる順番：[秒, 種類, x, z]。近くの仲間 → 中盤・後ろ → ベンチと監督 → キーパー → マスコット → 客
const NEAR = [[0, 'field', -6.5, -19], [0, 'field', 7, -21], [0, 'field', 0.5, -26]];
const REST = [[1.5, 'field', -15, -31], [2.5, 'field', 14, -33], [4, 'field', -3, -41], [5.5, 'field', 9, -45], [7, 'field', -12, -49], [8, 'field', 3, -52]];
const LATER = [
    [13, 'sub', -26.6, -23.6], [13.4, 'sub', -26.6, -25.2], [13.8, 'boss', -26.5, -21.8], [14.6, 'sub', -26.6, -28.4], [15.4, 'staff', -26.6, -26.8],
    [21, 'gk', 0.5, -55.5],
    [27, 'sub', 26.6, -20], [27.4, 'sub', 26.6, -22],
    [33, 'mascot', 26.8, -8],
    [41, 'fan', -10, 6.3], [41.6, 'fan', 10, 6.3], [47, 'fan', 26.6, -32], [48, 'fan', -26.6, -14], [54, 'fan', 12, 6.3], [55, 'fan', -13, 6.3], [60, 'fan', 26.6, -12], [61, 'fan', -26.6, -36]
];
export const NOTICE = {boss: 'ベンチと監督も来た', gk: 'キーパーも来た', mascot: 'マスコットも来た', fan: '客も入ってきた'};

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const lerpAngle = (a, b, k) => a + wrap(b - a) * k;
// 向き：dir=0 が手前（+z）、x は sin、z は cos

export function createGame(seed = 1, opt = {}) {
    let s = (seed >>> 0) || 1;
    const rand = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const g = {
        phase: 'run', t: 0, rand, tut: opt.tut ? 1 : 0, ev: [], nextId: 1,
        p: {x: 0, z: -9, vx: 0, vz: 0, dir: opt.dir === undefined ? Math.PI : opt.dir, wx: 0, wz: -1, meter: 0, rate: 0, P: 0, free: 1.1, boost: 0, n: 0, w: 0, sinceCling: 0, y: 0, cel: null, used: {slide: 0, suu: 0, cradle: 0}, stag: 1, chain: 0}, score: 0,
        mates: [], groups: [], opps: [], queue: [],
        stats: {flung: 0, maxFling: 0, maxCling: 0, hugs: 0, dodged: 0, bowled: 0, wrong: 0, pile: 0, dist: 0, slide: 0, suu: 0, cradle: 0, rocks: 0, maxJoin: 0, bigCradle: 0, over: 0, fail: 0, celPts: 0, kinds: {}}
    };
    for (const e of NEAR) g.queue.push(e);
    const wait = g.tut ? 1e6 : 0; // 練習のあいだは、ほかの人は場所で待っている
    for (const e of REST) g.queue.push([e[0] + wait, e[1], e[2], e[3]]);
    for (const e of LATER) g.queue.push([e[0] * TUNE.late + wait, e[1], e[2], e[3]]);
    // うなだれている相手の選手（動かない。ぶつかった仲間が間違えて抱きつく）
    for (const [x, z] of [[-9.5, -10], [4.5, -13.5], [11.5, -17], [-3.5, -20.5], [-15, -22], [7, -29], [-8, -36], [16, -40], [1.5, -47]]) g.opps.push({x, z, cool: 0, busy: null, dir: rand() * TAU});
    spawnDue(g);
    return g;
}
function spawnDue(g) {
    while (g.queue.length && (g.queue[0][0] <= g.t || g.queue[0][1] !== 'fan')) {
        const [at, kind, x, z] = g.queue.shift();
        const K = KIND[kind];
        const m = {
            id: g.nextId++, kind, x, z, y: 0, vx: 0, vz: 0, vy: 0, dir: Math.atan2(g.p.x - x, g.p.z - z), st: 'run', t: 0,
            spd: K.spd[0] + (K.spd[1] - K.spd[0]) * g.rand(), lunge: K.lunge, w: K.w, r: K.r, slot: -1, cool: 0, hugCool: 0, flung: 0, lead: g.rand() * 0.45, out: Math.abs(x) > FIELD.x || z > FIELD.zMax || z < FIELD.zMin, grp: null, spin: 0, at
        };
        if (at > g.t) m.st = 'wait'; else came(g, m);
        g.mates.push(m);
    }
}
// 出番が来て走り出す
function came(g, m) {
    m.st = 'run'; g.stats.kinds[m.kind] = (g.stats.kinds[m.kind] || 0) + 1;
    const key = m.kind === 'sub' ? 'boss' : m.kind;
    if (NOTICE[key] && !g['said_' + key]) { g['said_' + key] = true; g.ev.push({k: 'notice', key, text: NOTICE[key]}); }
}
// 練習が済んだら、残りの仲間も来る
export function endTutorial(g) {
    if (!g.tut) return;
    g.tut = 0;
    // ここから本番：点も秒も 0 から
    for (const m of g.mates) if (m.at > 9e5) m.at += TUNE.ease - 1e6;
    for (const e of g.queue) if (e[0] > 9e5) e[0] += TUNE.ease - 1e6;
    g.t = 0; g.score = 0; for (const k in g.stats) if (k !== 'kinds') g.stats[k] = 0;
    for (const k in g.p.used) g.p.used[k] = 0;
    g.p.chain = 0; g.p.free = Math.max(g.p.free, TUNE.breath);
    if (g.p.cel) g.p.cel.got = g.p.cel.rocks = 0, g.p.cel.t = 0;
    spawnDue(g);
}

export function nextTut(g) { if (!g.tut) return; g.tt = 0; if (g.tut >= 4) endTutorial(g); else g.tut++; g.ev.push({k: 'tut', n: g.tut}); }

// ---- 点
function gain(g, pts, o) { pts = Math.round(pts / 10) * 10; g.score += pts; g.ev.push({k: 'score', pts, ...o}); return pts; }
// 近くにいる仲間の数で倍率が上がる
function nerve(g) { let n = 0; for (const m of g.mates) if ((m.st === 'run' || m.st === 'dive' || m.st === 'down' && m.how === 'slide') && Math.hypot(m.x - g.p.x, m.z - g.p.z) < SCORE.near) n++; return Math.min(SCORE.nearMax, 1 + n * SCORE.nearStep); }
function startCel(g, k, x, z) {
    const p = g.p; if (p.cel || p.n) return false;
    if (k === 'slide') { const l = Math.hypot(x, z); if (l > 0.1) { p.wx = x / l; p.wz = z / l; } }
    p.cel = {k, t: 0, dx: p.wx, dz: p.wz, worth: worth(g, k), rocks: 0, got: 0, over: 0, d0: p.dir}; p.used[k]++;
    g.ev.push({k: 'cel', cel: p.cel}); return true;
}
function endCel(g, ok) {
    const p = g.p, c = p.cel; if (!c) return; p.cel = null; p.y = 0;
    if (c.k === 'cradle') { if (c.rocks) { if (ok) { const pts = gain(g, c.got, {type: 'cradle', n: c.most || 0, rocks: c.rocks}); p.chain++; g.stats.cradle++; g.stats.celPts += pts; g.stats.bigCradle = Math.max(g.stats.bigCradle, pts); } } else if (ok) p.used.cradle = Math.max(0, p.used.cradle - 1); for (const m of g.mates) if (m.st === 'join') m.fuse = Math.min(m.fuse, m.fuse < CEL.cradle.tell ? 0.12 : 0.38 + g.rand() * 0.25), m.bye = true; }
    else if (ok) { const near = nerve(g), mult = near + chain(g) - 1, pts = gain(g, CEL[c.k].pts * mult * c.worth, {type: c.k, mult, near, chain: chain(g)}); p.chain++; g.stats[c.k]++; g.stats.celPts += pts; }
    if (!ok) { g.stats.fail++; p.stag = SCORE.stagger; }
    g.ev.push({k: 'celend', cel: c, ok});
    if (g.tut >= 2 && (c.k !== 'cradle' || c.rocks >= 3) && ['', '', 'slide', 'suu', 'cradle'][g.tut] === c.k) nextTut(g);
}

// ゴールの網（左・右・奥の3枚）と看板で止まる
function walls(o, r) {
    const F = FIELD, W = F.goalW, D = F.goalD;
    if (o.z > -r && o.z < D + r && Math.abs(o.x) < W + r) {
        const pz = o.pz === undefined ? o.z : o.pz, px = o.px === undefined ? o.x : o.px;
        const inside = Math.abs(px) < W && pz < D;
        if (inside) { // 中にいる：手前（ピッチ側）にしか出られない
            o.x = clamp(o.x, -W + r, W - r);
            if (o.z > D - r) o.z = D - r;
        } else if (Math.abs(px) >= W && o.z > 0) { o.x = Math.sign(px) * Math.max(Math.abs(o.x), W + r); }
        else if (pz >= D) { o.z = Math.max(o.z, D + r); }
    }
    if (!o.out) { o.x = clamp(o.x, -F.x + r, F.x - r); o.z = clamp(o.z, F.zMin + r, F.zMax - r); }
    else if (Math.abs(o.x) < F.x - r && o.z < F.zMax - r && o.z > F.zMin + r) o.out = false;
    o.px = o.x; o.pz = o.z;
}
// ゴールの裏へ回るときの曲がり角
function aim(m, tx, tz) {
    const W = FIELD.goalW + 0.9, D = FIELD.goalD + 0.7;
    const behind = tz > FIELD.goalD && Math.abs(tx) < W, mBehind = m.z > FIELD.goalD && Math.abs(m.x) < W + 0.4;
    if (behind && !mBehind && m.z < D) {
        const side = m.x + tx >= 0 ? 1 : -1;
        if (Math.abs(m.x) < W - 0.2 || m.z < 0) { if (Math.abs(m.x) < W || m.z < -0.3) return [side * W, m.z < 0 && Math.abs(m.x) < W - 0.3 ? -0.5 : D]; }
        return [side * W, D];
    }
    if (mBehind && tz < FIELD.goalD) return [(m.x + tx >= 0 ? 1 : -1) * (W + 0.5), tz < 0 && Math.abs(m.x) > W - 0.2 ? -0.5 : D];
    return [tx, tz];
}

function cling(g, m) {
    const p = g.p;
    if (p.w + m.w > RULE.slots) { if (g.tut) return false; crush(g, m); return true; }
    // 来た方向に近い持ち場をとる（0:背中 1:右腰 2:左腰 3:右足 4:左足）
    const used = new Set(g.mates.filter(o => o.st === 'cling').map(o => o.slot));
    const a = wrap(Math.atan2(m.x - p.x, m.z - p.z) - p.dir);
    const order = a < 0 ? [1, 2, 0, 3, 4] : [2, 1, 0, 4, 3];
    m.slot = order.find(i => !used.has(i));
    m.st = 'cling'; m.t = 0; m.y = 0;
    if (p.cel) endCel(g, false);
    if (p.chain) { g.ev.push({k: 'unchain', n: p.chain}); p.chain = 0; }
    p.n++; p.w += m.w; p.sinceCling = 0;
    p.meter *= 0.75; // 新しく来た分だけ、振りほどくのが遠のく
    g.stats.maxCling = Math.max(g.stats.maxCling, p.n);
    g.ev.push({k: 'cling', m, n: p.n, w: p.w});
    return true;
}
function flingAll(g) {
    const p = g.p, list = g.mates.filter(m => m.st === 'cling'), n = list.length;
    const base = g.rand() * TAU;
    list.forEach((m, i) => {
        const a = base + i / n * TAU + (g.rand() - 0.5) * 0.5, v = 6.6 + g.rand() * 1.6 + n * 0.45;
        m.x = p.x + Math.sin(a) * 0.9; m.z = p.z + Math.cos(a) * 0.9; m.y = 0.9;
        m.px = p.x; m.pz = p.z;
        m.vx = Math.sin(a) * v + p.vx * 0.3; m.vz = Math.cos(a) * v + p.vz * 0.3; m.vy = 4.6 + g.rand() * 1.4 + n * 0.25;
        m.st = 'fly'; m.t = 0; m.slot = -1; m.flung++; m.dir = a + Math.PI; m.spin = (g.rand() < 0.5 ? -1 : 1) * (7 + g.rand() * 6);
    });
    p.n = p.w = 0; p.meter = 0; p.stag = 1; p.free = RULE.freeAfterFling; p.boost = RULE.boostTime;
    gain(g, SCORE.fling(n), {type: 'fling', n}); g.stats.flung += n; g.stats.maxFling = Math.max(g.stats.maxFling, n);
    g.ev.push({k: 'fling', n, list});
}
function hug(g, a, b) {
    const grp = {x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, t: (3.2 + g.rand() * 1.4) * TUNE.hug, a0: g.rand() * TAU, list: [a, b], opp: null};
    for (const m of grp.list) { m.st = 'hug'; m.grp = grp; m.t = 0; m.y = 0; m.vx = m.vz = 0; }
    g.groups.push(grp); g.stats.hugs++;
    g.ev.push({k: 'hug', grp});
}
function hugOpp(g, m, o) {
    const grp = {x: o.x, z: o.z, t: 2.4, a0: Math.atan2(m.x - o.x, m.z - o.z), list: [m], opp: o};
    m.st = 'hug'; m.grp = grp; m.t = 0; m.y = 0; m.vx = m.vz = 0;
    o.busy = grp; o.cool = 5;
    g.groups.push(grp); g.stats.wrong++;
    g.ev.push({k: 'wrong', grp, m, o});
}

// 潰れる：まわりの全員が順番に飛び乗って山になる
export function heapSpot(i) {
    if (i < 5) return {r: 0.66, a: (i + 0.5) / 5 * TAU, y: 0.42};
    if (i < 10) return {r: 0.5, a: (i - 5) / 5 * TAU + 0.6, y: 0.8};
    if (i < 14) return {r: 0.42, a: (i - 10) / 4 * TAU + 0.2, y: 1.18};
    if (i < 17) return {r: 0.34, a: (i - 14) / 3 * TAU + 0.9, y: 1.55};
    if (i < 19) return {r: 0.24, a: (i - 17) / 2 * TAU + 0.3, y: 1.9};
    return {r: 0.06, a: i * 1.7, y: 1.9 + (i - 18) * 0.33};
}
function crush(g, last) {
    const p = g.p;
    g.phase = 'crush'; g.ct = 0; p.vx = p.vz = 0; p.cel = null; p.y = 0;
    for (const o of g.opps) o.busy = null;
    g.groups.length = 0;
    const near = m => m === last ? -1 : m.st === 'cling' ? -2 : Math.hypot(m.x - p.x, m.z - p.z);
    const list = g.mates.filter(m => m.st !== 'wait' || (Math.hypot(m.x - p.x, m.z - p.z) < 45 && ['field', 'sub', 'boss', 'staff'].includes(m.kind))).sort((a, b) => near(a) - near(b));
    // 監督・キーパー・マスコットは後ろの方（上に乗る）
    const top = m => m.st === 'cling' || m === last ? 0 : m.kind === 'mascot' ? 3 : m.kind === 'boss' ? 2 : m.kind === 'gk' ? 1 : 0;
    list.sort((a, b) => top(a) - top(b));
    for (const m of list) if (m.st === 'wait') g.stats.kinds[m.kind] = (g.stats.kinds[m.kind] || 0) + 1;
    let at = 0.12;
    list.forEach((m, i) => {
        const d = Math.max(0, Math.hypot(m.x - p.x, m.z - p.z) - 1);
        const held = m.st === 'cling' || m === last;
        at = Math.max(at + (held ? 0.05 : Math.max(0.075, 0.16 - i * 0.004)), held ? 0 : 0.35 + Math.min(1.5, d / 13));
        m.st = 'pile'; m.t = 0; m.land = at; m.landed = false; m.spot = heapSpot(i); m.fx = m.x; m.fz = m.z; m.fy = held ? 0.5 : 0; m.grp = null; m.rot = g.rand() * TAU; m.idx = i;
    });
    g.heapEnd = at + 0.55;
    g.stats.pile = list.length;
    g.ev.push({k: 'crush', last, n: list.length});
}
function stepCrush(g, dt) {
    g.ct += dt;
    const p = g.p;
    for (const m of g.mates) {
        if (m.landed || m.st !== 'pile') continue;
        const jump = 0.38, u = clamp((g.ct - (m.land - jump)) / jump, 0, 1);
        const tx = p.x + Math.sin(m.spot.a) * m.spot.r, tz = p.z + Math.cos(m.spot.a) * m.spot.r;
        // 飛ぶまでは山のそばまで走る
        const run = clamp(g.ct / Math.max(0.01, m.land - jump), 0, 1);
        const a = Math.atan2(m.fx - p.x, m.fz - p.z), d0 = Math.hypot(m.fx - p.x, m.fz - p.z), stop = Math.min(d0, 1.9);
        const d = d0 + (stop - d0) * run;
        const gx = p.x + Math.sin(a) * d, gz = p.z + Math.cos(a) * d;
        m.x = gx + (tx - gx) * u; m.z = gz + (tz - gz) * u;
        m.y = m.fy * (1 - u) + m.spot.y * u + Math.sin(u * Math.PI) * (0.9 + m.spot.y * 0.35);
        m.dir = a + Math.PI; m.u = u; m.run = run < 1 && d0 > stop;
        if (u >= 1) { m.landed = true; m.y = m.spot.y; m.landAt = g.ct; g.landed = (g.landed || 0) + 1; g.ev.push({k: 'land', m, n: g.landed}); }
    }
    if (g.ct > g.heapEnd && !g.done) { g.done = true; g.ev.push({k: 'end', how: 'crush'}); }
}

// input：{x, y}（x 右、y 下。長さ1まで）、path（棒がどれだけ動いたか）
export function step(g, input, dt) {
    if (g.phase === 'crush') { stepCrush(g, dt); return; }
    if (g.phase !== 'run') return;
    g.t += dt;
    if (g.t >= RULE.last && !g.tut) { whistle(g); return; }
    // 練習：1 つかまる → 2 ヒザスラ → 3 スー → 4 ゆりかご。うまくかわす人・やらない人は待たせない
    if (g.tut) { g.tt = (g.tt || 0) + dt; if (g.tut === 1 ? g.tt > 6 && !g.p.n : g.tut === 4 ? g.tt > 8 && !g.p.cel || g.tt > 13 : g.tt > 6 && !g.p.cel) nextTut(g); }
    spawnDue(g);
    const p = g.p;

    // ---- 自分
    const il = Math.hypot(input.x, input.y);
    if (il > 0.18) { p.wx = input.x / il; p.wz = input.y / il; }
    const k = 1 - Math.exp(-dt / 0.16);
    p.rate += ((input.path || 0) / dt - p.rate) * k;
    p.P = clamp((p.rate - RULE.shakeFloor) / RULE.shakeGain, 0, 1.25);
    p.free = Math.max(0, p.free - dt); p.boost = Math.max(0, p.boost - dt); p.sinceCling += dt;
    if (p.n) {
        p.meter += p.P * dt / (RULE.need(p.w) * TUNE.need * p.stag);
        if (p.P < 0.05) p.meter = Math.max(0, p.meter - RULE.shakeDecay * dt);
        if (p.meter >= 1) flingAll(g);
    } else p.meter = 0;
    g.score += SCORE.sec * dt;
    for (const k in p.used) if (!p.cel || p.cel.k !== k) p.used[k] = Math.max(0, p.used[k] - dt / SCORE.fresh);
    if (!p.cel && !p.n) { if (input.act && (!g.tut || g.tut > 1)) startCel(g, input.act, input.ax || 0, input.ay || 0); else if (input.cradle && (!g.tut || g.tut === 4)) startCel(g, 'cradle'); }
    const c = p.cel;
    if (c) {
        c.t += dt;
        if (c.k === 'slide') { const q = 11 * Math.exp(-1.15 * c.t); p.vx = c.dx * q; p.vz = c.dz * q; if (c.t >= CEL.slide.dur) endCel(g, true); }
        else if (c.k === 'suu') {
            const S = CEL.suu, u = clamp((c.t - S.up) / (S.land - S.up), 0, 1), q = c.t < S.land ? 4.6 : 0;
            p.y = Math.sin(u * Math.PI) * S.h; p.vx += (c.dx * q - p.vx) * (1 - Math.exp(-dt * 14)); p.vz += (c.dz * q - p.vz) * (1 - Math.exp(-dt * 14));
            if (c.t >= S.land && !c.down) { c.down = true; p.dir = 0; g.ev.push({k: 'suu', cel: c}); }
            if (c.t >= S.dur) endCel(g, true);
        } else {
            const f = Math.exp(-dt * 9); p.vx *= f; p.vz *= f;
            const n = g.mates.filter(m => m.st === 'join' && m.set).length; c.join = n;
            if (c.t >= (c.rocks + 1) * CEL.cradle.beat) { c.rocks++; g.stats.rocks++; g.stats.maxJoin = Math.max(g.stats.maxJoin, n); c.most = Math.max(c.most || 0, n); c.got += Math.round(CEL.cradle.pts * (1 + n) * c.worth * chain(g) / 10) * 10; g.ev.push({k: 'pot', pts: c.got, n, rocks: c.rocks}); } // たまるだけ。逃げきれたら手に入る
            if (!input.cradle || input.act) endCel(g, true);
        }
    } else {
        const v = RULE.speed * RULE.slow[p.w] * (p.boost > 0 ? RULE.boost : 1);
        const ka = 1 - Math.exp(-dt * RULE.accel / (1 + p.w * 0.25));
        p.vx += (p.wx * v - p.vx) * ka; p.vz += (p.wz * v - p.vz) * ka;
    }
    p.x += p.vx * dt; p.z += p.vz * dt;
    const bx = p.x, bz = p.z;
    walls(p, 0.45);
    if (Math.abs(p.x - bx) > 1e-6) p.vx = 0;
    if (Math.abs(p.z - bz) > 1e-6) p.vz = 0;
    for (const o of g.opps) push(p, o, 0.85);
    const sp = Math.hypot(p.vx, p.vz);
    g.stats.dist += sp * dt;
    if (p.cel && p.cel.k === 'cradle') p.dir = lerpAngle(p.dir, 0, 1 - Math.exp(-dt * 9)); // ゆりかごは手前を向く
    else if (sp > 0.8) p.dir = lerpAngle(p.dir, Math.atan2(p.vx, p.vz), 1 - Math.exp(-dt * 14));

    // ---- 仲間
    for (const o of g.opps) o.cool = Math.max(0, o.cool - dt);
    for (const grp of g.groups) {
        grp.t -= dt;
        grp.list.forEach((m, i) => {
            const a = grp.a0 + i / Math.max(2, grp.list.length) * TAU + (grp.opp ? 0 : m.t * 1.6), r = grp.opp ? 0.62 : 0.4 + grp.list.length * 0.06;
            m.x = grp.x + Math.sin(a) * r; m.z = grp.z + Math.cos(a) * r; m.dir = a + Math.PI; m.t += dt; m.px = m.x; m.pz = m.z;
        });
        if (grp.t <= 0) {
            for (const m of grp.list) { m.st = 'run'; m.t = 0; m.grp = null; m.hugCool = 1.4; m.cool = 0.2; }
            if (grp.opp) grp.opp.busy = null;
        }
    }
    g.groups = g.groups.filter(q => q.t > 0);

    for (const m of g.mates) {
        m.cool = Math.max(0, m.cool - dt); m.hugCool = Math.max(0, m.hugCool - dt);
        if (m.st === 'wait') { // 近くまで来たら、出番の前でも走り出す
            m.dir = Math.atan2(p.x - m.x, p.z - m.z);
            if (g.t >= m.at || Math.hypot(p.x - m.x, p.z - m.z) < (g.tut ? -1 : m.kind === 'field' ? 9 : 5)) came(g, m); else continue;
        }
        if (m.st === 'run') {
            const dx0 = p.x - m.x, dz0 = p.z - m.z, d0 = Math.hypot(dx0, dz0);
            const lead = Math.min(m.lead, d0 / 12);
            const [tx, tz] = aim(m, p.x + p.vx * lead, p.z + p.vz * lead);
            const want = Math.atan2(tx - m.x, tz - m.z);
            const sp0 = Math.hypot(m.vx, m.vz);
            const turn = (TUNE.turn + 5.5 * (1 - sp0 / 8)) * dt; // 全力で走っているほど曲がれない（かわせる理由）
            m.dir += clamp(wrap(want - m.dir), -turn, turn);
            const off = Math.abs(wrap(want - m.dir));
            // ゆりかごの最中に追いつくと、横に並んで一緒に揺らしてしまう
            if (p.cel && p.cel.k === 'cradle' && d0 < CEL.cradle.join && m.cool <= 0 && (!g.tut || g.tut === 4)) {
                const used = new Set(g.mates.filter(o => o.st === 'join').map(o => o.pos)), side = m.x >= p.x ? 1 : -1, free = [side, -side, side * 2, -side * 2].find(i => !used.has(i));
                if (free && used.size < CEL.cradle.max) { m.st = 'join'; m.t = 0; m.pos = free; m.set = false; m.bye = false; m.told = false; m.fuse = (g.tut ? 2.6 : 1.35) + g.rand() * 1.2; m.vx = m.vz = 0; g.ev.push({k: 'join', m, n: used.size + 1}); continue; }
            }
            // 遠いと急ぐ。1回目の練習では、最初の1人だけ少し速い
            let vmax = m.spd * TUNE.spd * (d0 > 16 ? 1.3 : 1) * (off > 1.1 ? 0.55 : 1);
            if (g.tut === 1) vmax = m.id === 1 ? 8.6 : Math.min(vmax, d0 < 7 ? 3.2 : 6);
            else if (g.tut) vmax = p.cel && p.cel.k === 'cradle' ? vmax : d0 < 3 ? 0 : d0 < 5.5 ? 1.5 : 6;
            const nv = sp0 + clamp(vmax - sp0, -14 * dt, 11 * dt);
            m.vx = Math.sin(m.dir) * nv; m.vz = Math.cos(m.dir) * nv;
            if (d0 < m.lunge && off < 0.5 && m.cool <= 0 && p.free <= 0 && !(g.tut && (m.id !== 1 || g.tut > 1))) {
                const a = Math.atan2(dx0 + p.vx * 0.12, dz0 + p.vz * 0.12), dv = Math.max(nv, 6) + 2.6;
                m.st = 'dive'; m.t = 0; m.dir = lerpAngle(m.dir, a, 0.7); m.vx = Math.sin(m.dir) * dv; m.vz = Math.cos(m.dir) * dv;
                m.len = m.kind === 'gk' ? 0.55 : 0.4;
                g.ev.push({k: 'dive', m});
            }
        } else if (m.st === 'dive') {
            m.t += dt; m.y = Math.sin(clamp(m.t / m.len, 0, 1) * Math.PI) * 0.45;
            if (m.t >= m.len) { m.st = 'down'; m.t = 0; m.y = 0; m.stay = 1.1 + g.rand() * 0.6; m.how = 'slide'; g.stats.dodged++; g.ev.push({k: 'miss', m}); }
        } else if (m.st === 'fly') {
            m.t += dt; m.vy -= 15 * dt; m.y += m.vy * dt;
            if (m.y <= 0 && m.vy < 0) { m.y = 0; m.st = 'down'; m.t = 0; m.stay = 1.7 + g.rand() * 1.0; m.how = 'roll'; g.ev.push({k: 'thud', m}); }
        } else if (m.st === 'down') {
            m.t += dt;
            const f = Math.exp(-dt * (m.how === 'slide' ? 3.2 : 4.5)); m.vx *= f; m.vz *= f;
            if (m.t >= m.stay) { m.st = 'up'; m.t = 0; m.vx = m.vz = 0; }
        } else if (m.st === 'up') {
            m.t += dt; m.dir = lerpAngle(m.dir, Math.atan2(p.x - m.x, p.z - m.z), 1 - Math.exp(-dt * 8));
            if (m.t >= 0.35) { m.st = 'run'; m.t = 0; m.cool = 0.25; }
        } else if (m.st === 'join') {
            m.t += dt; m.fuse -= dt; if (!m.told && !m.bye && m.fuse < CEL.cradle.tell) { m.told = true; g.ev.push({k: 'tell', m}); } const k = 1 - Math.exp(-dt * 11), w = m.kind === 'mascot' ? 0.25 : 0, tx = p.x + m.pos * 0.98 + Math.sign(m.pos) * w;
            m.x += (tx - m.x) * k; m.z += (p.z - 0.05 - m.z) * k; m.dir = lerpAngle(m.dir, m.fuse < CEL.cradle.tell || m.bye ? Math.atan2(p.x - m.x, p.z - m.z) : 0, k); if (m.t > 0.25) m.set = true;
            if (m.bye) { m.x = m.px; m.z = m.pz; } m.px = m.x; m.pz = m.z;
            if (m.fuse <= 0) { m.st = 'run'; m.t = 0; m.dir = Math.atan2(p.x - m.x, p.z - m.z); m.cool = 0; if (!m.bye) { m.st = 'dive'; m.len = 0.4; m.vx = Math.sin(m.dir) * 7; m.vz = Math.cos(m.dir) * 7; } }
            continue;
        } else if (m.st === 'cling') { m.t += dt; m.x = p.x; m.z = p.z; m.px = p.x; m.pz = p.z; continue; }
        else continue;
        m.x += m.vx * dt; m.z += m.vz * dt;
        walls(m, m.r);
        // 抱きつく
        if ((m.st === 'run' || m.st === 'dive') && p.free <= 0) {
            const d = Math.hypot(m.x - p.x, m.z - p.z), reach = (m.st === 'dive' ? 1.0 : 0.72) + (m.r - 0.42);
            if (p.y > 0.6) { // 飛んでいる足の下を、飛びついた仲間が抜けていく
                if (d < 1.15 && m.st === 'dive' && p.cel && m.overOf !== p.cel) { m.overOf = p.cel; p.cel.over++; g.stats.over++; g.stats.celPts += gain(g, SCORE.over, {type: 'over'}); }
                continue;
            }
            if (d < reach && !(g.tut && (m.id !== 1 || g.tut > 1))) { if (cling(g, m) && g.phase !== 'run') return; }
        }
    }

    // ---- 仲間どうし・相手の選手との当たり
    const act = g.mates;
    for (let i = 0; i < act.length; i++) {
        const a = act[i];
        const ra = a.st === 'run' || a.st === 'dive';
        if (ra && a.kind !== 'mascot') for (const o of g.opps) {
            const d = Math.hypot(a.x - o.x, a.z - o.z);
            if (d < 0.85) {
                const hit = (a.vx * (o.x - a.x) + a.vz * (o.z - a.z)) / (d || 1);
                if (!o.busy && o.cool <= 0 && hit > 4.6 && a.hugCool <= 0 && !g.tut) { hugOpp(g, a, o); break; }
                push(a, o, 0.85);
            }
        }
        if (a.st !== 'run' && a.st !== 'dive' && a.st !== 'fly') continue;
        for (let j = 0; j < act.length; j++) {
            const b = act[j];
            if (a === b) continue;
            const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.001;
            if (d > 1.25) continue;
            if (a.st === 'fly') { // 飛んだ仲間が、次に来る仲間をなぎ倒す
                if ((b.st === 'run' || b.st === 'dive') && a.t > 0.05 && a.y < 1.7 && b.kind !== 'mascot') {
                    b.st = 'down'; b.t = 0; b.y = 0; b.how = 'roll'; b.stay = 1.4 + g.rand() * 0.7; b.vx = a.vx * 0.6; b.vz = a.vz * 0.6; b.dir = Math.atan2(-a.vx, -a.vz);
                    g.stats.bowled++; g.ev.push({k: 'bowl', m: b});
                }
                continue;
            }
            if (b.st !== 'run' && b.st !== 'dive') continue;
            const close = ((a.vx - b.vx) * dx + (a.vz - b.vz) * dz) / d; // 近づく速さ
            if (a.st !== 'run' && a.st !== 'dive') continue;
            if (d < 1.0 && close > 4.2 && a.hugCool <= 0 && b.hugCool <= 0 && a.kind !== 'mascot' && b.kind !== 'mascot') { hug(g, a, b); break; }
            if (d < 0.95 && a.st === 'run' && b.st === 'run') { const q = (0.95 - d) * 0.5; a.x -= dx / d * q; a.z -= dz / d * q; b.x += dx / d * q; b.z += dz / d * q; }
        }
    }
}
function push(o, c, r) {
    const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz);
    if (d < r && d > 1e-4) { o.x = c.x + dx / d * r; o.z = c.z + dz / d * r; }
}
function whistle(g) {
    g.phase = 'whistle'; g.t = RULE.last; if (g.p.cel) endCel(g, false);
    g.p.vx = g.p.vz = 0;
    for (const m of g.mates) { if (m.st === 'cling') { const a = g.p.dir + Math.PI + (m.slot - 2) * 0.6; m.x = g.p.x + Math.sin(a) * 1.3; m.z = g.p.z + Math.cos(a) * 1.3; } m.st = 'stop'; m.t = 0; m.y = 0; m.vx = m.vz = 0; m.grp = null; }
    g.groups.length = 0;
    g.ev.push({k: 'whistle'});
}
export function takeEvents(g) { const e = g.ev; g.ev = []; return e; }
