// No.010「無限凧揚げ」。試作 C:\Claude\tako-age の core.js を tools/to-web100.js で写したもの
// 決まり：ゆるめると凧は首をふり、引くと向いているほうへ走る。引きすぎると糸が切れる。高さに上限はない
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, rng = s => { s = Math.floor(s) % 2147483646 + 1; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
export const H0 = 15, DEC = 0.2, KR = 0.085, LY = 9.4607e15; // 画面を1進むと、高さは 10^0.2 倍（5進むと10倍）
export const alt = y => H0 * Math.pow(10, DEC * y), yOf = h => Math.log10(h / H0) / DEC;
const c3 = v => { const n = v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100; return n.toLocaleString('ja-JP'); };
const UNIT = ['', '万', '億', '兆', '京', '垓', '秭', '穣', '溝', '澗', '正', '載', '極', '恒河沙', '阿僧祇', '那由他', '不可思議', '無量大数'];
// 高さの言い方：m → km → 万km → 億km → 光年 → 万光年 → 億光年 → 兆光年 …
export function say(h) { if (h < 1e4) return [Math.round(h).toLocaleString('ja-JP'), 'm']; if (h < 1e7) return [c3(h / 1e3), 'km']; if (h < 1e11) return [c3(h / 1e7), '万km']; if (h < 0.1 * LY) return [c3(h / 1e11), '億km']; let l = h / LY; for (const u of UNIT) { if (l < 1e4) return [c3(l), u + '光年']; l /= 1e4; } return [c3(l * 1e4), UNIT[UNIT.length - 1] + '光年']; }

// よける物。どれも動いていて、絵では赤いふちが付く。高さごとに1〜2種類だけ。a〜b＝出る高さ、mv＝動き方、r＝当たる大きさ
const K = {
    karasu: {a: 1.8, b: 7, mv: 'cross', v: 0.42, r: 0.075, end: 'カラスに、つつかれました。'}, tako: {a: 6, b: 11.6, mv: 'swing', v: 1.3, r: 0.12, end: 'よその凧と、からまりました。'}, tonbi: {a: 7.5, b: 11.6, mv: 'circle', v: 1.7, r: 0.10, end: 'トンビに、持っていかれました。'},
    jet: {a: 11.6, b: 17, mv: 'cross', v: 0.95, r: 0.085, w: 0.15, end: '旅客機に、引っかかりました。'}, ryusei: {a: 17, b: 25, mv: 'fall', v: 1.5, r: 0.07, end: '流れ星に、当たりました。'}, eisei: {a: 20, b: 36, mv: 'cross', v: 0.5, r: 0.07, w: 0.20, end: '人工衛星に、引っかかりました。'}, hito: {a: 24, b: 36, mv: 'float', r: 0.13, end: '宇宙飛行士に、つかまりました。'},
    iwa: {a: 36, b: 84, mv: 'float', r: 0.15, end: '小惑星に、ぶつかりました。'}, suisei: {a: 56, b: 104, mv: 'fall', v: 1.2, r: 0.09, end: 'ほうき星に、さらわれました。'}, ana: {a: 84, b: 127, mv: 'hole', r: 0.10, end: 'ブラックホールに、吸いこまれました。'}, ufo: {a: 100, b: 127, mv: 'swing', v: 1.7, r: 0.11, w: 0.12, end: 'UFOに、さらわれました。'}
}; export const KIND = K;
// 高さを見せる物（奥の景色。当たらない）：実際の高さ・地球からの距離。惑星は、地球にいちばん近づいたときの距離（NASA Planetary Fact Sheet）
const B = (k, h, name, x = 0) => ({k, y: yOf(h), h, name, x}); export const MARK = [
    B('tower', 333, '東京タワー', -1), B('tree', 634, '東京スカイツリー', 1), B('fuji', 3776, '富士山', -1), B('', 4879.54, '凧の世界記録'), B('everest', 8849, 'エベレスト', 1), B('', 1e5, '宇宙の入口'), B('iss', 4e5, '国際宇宙ステーション', -1), B('himawari', 3.58e7, '気象衛星ひまわり', -1), B('tsuki', 3.844e8, '月', 1), B('kasei', 5.46e10, '火星', -1),
    B('taiyo', 1.496e11, '太陽', 1), B('mokusei', 5.885e11, '木星', -1), B('dosei', 1.2055e12, '土星', 1), B('kaiosei', 4.319e12, '海王星', -1), B('voyager', 2.6e13, 'ボイジャー1号', 1), B('prox', 4.2 * LY, 'いちばん近い、よその星', -1), B('', 1e5 * LY, '天の川の外'), B('andro', 2.5e6 * LY, 'アンドロメダ銀河', 1), B('', 4.65e10 * LY, '宇宙の、見える果て')
]; export const EDGE = MARK[MARK.length - 1].y; export const nextMark = y => MARK.find(m => m.y > y);

export function newGame({seed = 1} = {}) { return {t: 0, mode: 'ready', r: rng(seed), x: 0, y: 0, vx: 0, vy: 0, ph: 0.4, th: 0, pull: false, ten: 0, tail: 2, safe: -9, top: 0, pulls: 0, near: 0, q: [], sp: 4.2, mi: 0, gi: 4.5, id: 0, ev: [], end: null, lim: 1.35, inGust: 0}; }
export const hard = y => 1 - Math.exp(-Math.max(0, y) / 42); // 切れ目なく上がる難しさ
export const swing = g => { const k = hard(g.top); return {A: Math.min(1.95, mix(0.80, 1.18, k) + (2 - g.tail) * 0.24), w: mix(3.5, 5.6, k)}; };
function put(g, o) { const e = {id: g.id++, t0: g.t, ...o}; g.q.push(e); return e; }
function spawn(g) { // 画面の少し上まで、先に置いておく
    const r = g.r, far = g.top + 6;
    while (g.sp < far) { const y = g.sp, k = hard(y); g.sp += mix(1.45, 0.78, k) * (0.8 + r() * 0.4); const over = y > EDGE + 0.6, L = Object.entries(K).filter(([n, q]) => over || y >= q.a && y < q.b); if (!L.length) continue; const [n, q] = L[Math.floor(r() * L.length)], x = (r() * 2 - 1) * 0.78, s = r() < 0.5 ? -1 : 1, big = q.mv === 'float' ? 0.85 + r() * 0.4 : 1; put(g, {k: n, mv: q.mv, v: (q.v || 0) * mix(1, 1.4, k), r: q.r * big, w: q.w, size: big, end: q.end, x, x0: x, y, y0: y, ph: r() * 6.28, dir: s}); }
    while (g.gi < far) { const y = g.gi; g.gi += 4.2 + r() * 3.4; put(g, {k: 'kaze', mv: 'gust', x: (r() * 2 - 1) * 0.62, y, y0: y, w: 0.24, len: 1.5 + r() * 0.8, r: 0}); }
}
export function place(e, t, g) { // その時刻に、物がどこにいるか
    const u = t - e.t0; if (e.mv === 'cross') { const s = 2.9 / e.v, p = ((u + e.ph / 6.28 * s) % s) / s; e.x = (p * 2 - 1) * 1.45 * e.dir; e.y = e.y0 + Math.sin(u * 1.3 + e.ph) * 0.04; } else if (e.mv === 'swing') { e.x = clamp(e.x0, -0.45, 0.45) + Math.sin(u * e.v + e.ph) * 0.42; e.y = e.y0 + Math.cos(u * e.v * 2 + e.ph) * 0.10; e.a = Math.cos(u * e.v + e.ph) * 0.7; }
    else if (e.mv === 'circle') { e.x = clamp(e.x0, -0.55, 0.55) + Math.cos(u * e.v * e.dir + e.ph) * 0.34; e.y = e.y0 + Math.sin(u * e.v * e.dir + e.ph) * 0.24; e.a = u * e.v * e.dir + e.ph; } else if (e.mv === 'float') { e.x = e.x0 + Math.sin(u * 0.6 + e.ph) * 0.10; e.y = e.y0 + Math.cos(u * 0.5 + e.ph) * 0.07; }
    else if (e.mv === 'fall') { if (e.go === undefined) { e.x = 9; e.y = e.y0 + 9; if (g && e.y0 - g.y < 1.5) { e.go = t; e.x0 = g.x + e.dir * 1.1 + (g.r() - 0.5) * 0.5; } return; } const w = t - e.go - 0.55; e.wait = w < 0; e.x = e.x0 - e.dir * 0.78 * e.v * w; e.y = e.y0 + 1.15 - 1.0 * e.v * w; }
}
const seg = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, u = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(px - ax - dx * u, py - ay - dy * u); };
export function gap(e, x, y) { // 凧の真ん中から、物のふちまでのあき
    if (e.mv === 'gust' || e.wait) return 9; return (e.w ? seg(x, y, e.x - e.w, e.y, e.x + e.w, e.y) : Math.hypot(x - e.x, y - e.y)) - e.r;
}
export function press(g, on) { if (g.mode === 'end') return; if (on && g.mode === 'ready') { g.mode = 'play'; g.ev.push({k: 'start'}); } if (on && !g.pull) { g.pulls++; g.ev.push({k: 'pull'}); } if (!on && g.pull) g.ev.push({k: 'slack'}); g.pull = on; }
export const WHY = ['snap', 'fall', ...Object.keys(K)]; // 終わり方の番号（シェアの URL と、web100 の TakoResult.java と同じ並び）
function over(g, why, text, e) { g.mode = 'end'; g.pull = false; const n = Math.round(g.top * 1e4), top = n / 1e4, m = MARK.filter(m => m.y <= top).pop(); g.end = {why, text: (m ? m.name + 'をこえて、' : '') + text, e, n, code: n + '-' + WHY.indexOf(e ? e.k : why), y: Math.max(g.y, 0), h: alt(top)}; g.ev.push({k: 'over', why, e}); }
export function step(g, h) {
    g.t += h; const S = swing(g), k = hard(g.top); if (g.mode === 'end') return; spawn(g); if (!g.pull) { g.ph += S.w * h; const to = S.A * Math.sin(g.ph); g.th += (to - g.th) * (1 - Math.exp(-h * 22)); }
    if (g.mode === 'ready') return; if (g.pull) { g.ten += h / g.lim; const v = mix(1.15, 2.05, g.ten), q = 1 - Math.exp(-h * 13); g.vx += (Math.sin(g.th) * v - g.vx) * q; g.vy += (Math.cos(g.th) * v - g.vy) * q; } else { g.ten = Math.max(0, g.ten - h / 0.55); const q = 1 - Math.exp(-h * 3.0); g.vx -= g.vx * q; g.vy += (-mix(0.34, 0.62, k) - g.vy) * q; }
    let gu = 0; for (const e of g.q) { if (e.mv === 'gust') { if (Math.abs(g.x - e.x) < e.w && g.y > e.y - 0.1 && g.y < e.y + e.len) gu = 1; } else if (e.mv === 'hole') { place(e, g.t, g); const dx = e.x - g.x, dy = e.y - g.y, d = Math.hypot(dx, dy); if (d < 0.85) { const f = 1.5 * (1 - d / 0.85) * h / d; g.vx += dx * f * 2; g.vy += dy * f * 2; } } else place(e, g.t, g); }
    if (gu) { g.vy += 4.6 * h; if (!g.inGust) g.ev.push({k: 'gust'}); } g.inGust = gu;
    g.x += g.vx * h; g.y += g.vy * h; if (Math.abs(g.x) > 0.87) { g.x = Math.sign(g.x) * 0.87; g.vx *= -0.3; } if (g.top < 1.8 && g.y < -0.1) { g.y = -0.1; g.vy = Math.max(0, g.vy); } // 上がりはじめは、落ちない
    const was = g.top; if (g.y > g.top) g.top = g.y; for (const m of MARK) if (m.y > was && m.y <= g.top) g.ev.push({k: 'mark', m});
    if (g.ten >= 1) { over(g, 'snap', '糸が、切れました。'); return; } if (g.y < g.top - 1.45 || g.y < -0.6) { over(g, 'fall', '凧が、落ちました。'); return; }
    for (const e of g.q) { if (e.y0 - g.y > 3 || g.y - e.y0 > 3.4) continue; const d = gap(e, g.x, g.y); if (d < KR && g.t > g.safe) { g.ev.push({k: 'hit', e}); if (g.tail === 0) { over(g, 'caught', e.end, e); return; } g.tail--; g.safe = g.t + 1.25; const a = Math.atan2(g.x - e.x || 0.01, g.y - e.y || 0.01); g.vx = Math.sin(a) * 0.9; g.vy = Math.max(-0.5, Math.cos(a) * 0.7); g.pull = false; g.ten = 0; g.ph += 1.2; e.hitAt = g.t; } else if (d < KR + 0.055 && g.t > g.safe && !e.nr) { e.nr = 1; g.near++; g.ev.push({k: 'near', e}); } }
}
