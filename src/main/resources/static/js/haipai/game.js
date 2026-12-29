// No.008「配牌ガチャ」の本体。試作 C:\Claude\haipai-gacha の game.js を tools/to-web100.js で写したもの
// 配牌ガチャ（12/6）。引くたびに親の配牌14枚を1回配る。手の形がそのままレア度（天和＝虹）。
// 人気のガチャの作り（C:\Claude\knowledge\gacha_pull_presentation.md）：色の予告 → 自分の手で開ける → 最後に昇格 → 当たりは飛ばしても止まる
// three.js r187（vendor/three.module.js、MIT）・cannon-es（vendor/cannon-es.js、MIT）。麻雀の計算は mj-engine.js（window.MJ）
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const MJ = window.MJ;
const Q = new URLSearchParams(location.search);
// web100 の中では、シェアの URL と遊ばれた数を play.js に任せる（試作では何もしない）
const W100 = window.WEB100 || {rival: 0, record: '', tell() {}, versus: () => ''};
const FONT = '"Hiragino Kaku Gothic ProN", "Hiragino Sans", "Noto Sans JP", "Yu Gothic", "Meiryo", sans-serif';
const $ = id => document.getElementById(id);
const kindOf = id => id >> 2;
const isRed = id => MJ.RED.includes(id);
const clock = () => performance.now();

// 乱数（?seed= で決まった並びにできる。確かめ用）
let seedV = Q.get('seed') ? +Q.get('seed') : 0;
const rnd = seedV ? () => { seedV = seedV + 0x6D2B79F5 | 0; let t = Math.imul(seedV ^ seedV >>> 15, 1 | seedV); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; } : Math.random;

// ------------------------------------------------------------ レア度
// rank：大きいほど良い。黒（六向聴）はいちばん下だが、めったに出ない「ひどい配牌」の珍品
// 出る割合は本物の親の配牌そのもの（tools/measure-real.js で300万回配って数えた。天和だけは少なすぎるので、よく知られた値）
const TIERS = {
    rainbow: {rank: 5, name: '天和', color: '#ff7ad9', odds: '約33万局に1回'},
    // 配った時点でそろうローカル役満（十三不塔など）。演出は天和と同じ虹、文字は翠
    local: {rank: 5, name: 'ローカル役満', color: '#3ff0c0', odds: '0.0097%（約1万300局に1回）'},
    gold: {rank: 4, name: '聴牌', color: '#ffc531', odds: '0.069%（約1,450局に1回）'},
    purple: {rank: 3, name: '一向聴', color: '#b77bff', odds: '2.3%（約43局に1回）'},
    blue: {rank: 2, name: '二向聴', color: '#4fb0ff', odds: '19.5%（約5局に1回）'},
    white: {rank: 1, name: '三〜五向聴', color: '#e9eef3', odds: '77.9%'},
    black: {rank: 0, name: '六向聴', color: '#8a7fa6', odds: '0.15%（約660局に1回）'}
};
const BY_RANK = ['black', 'white', 'blue', 'purple', 'gold', 'rainbow'];
const SH_NAME = ['聴牌', '一向聴', '二向聴', '三向聴', '四向聴', '五向聴', '六向聴'];
const YAKUMAN_DEX = ['国士無双', '四暗刻', '大三元', '字一色', '緑一色', '清老頭', '小四喜', '大四喜', '九蓮宝燈'];
// 天和の手を、天和なしでツモ上がりとして見たときの役（図鑑に集める）。親なので東はダブ東、南西北は役にならない
const TENHOU_YAKU = ['門前清自摸和', '平和', '断幺九', '一盃口', '役牌 白', '役牌 發', '役牌 中', 'ダブ東', '七対子', '三色同順', '一気通貫', '混全帯幺九',
    '三暗刻', '三色同刻', '小三元', '混老頭', '二盃口', '純全帯幺九', '混一色', '清一色', '数え役満'];
// 配った時点で成立するローカル役満（mj-engine.js の localYakuman）。割合は tools/count-local.js で組み合わせを数えた値
// 出典：ja.wikipedia「十三不塔」（約10,837局に1回）、ABEMA TIMES の十三不塔の記事
const LOCAL = {
    十三不塔: {desc: '対子が1つだけ、ほかの12枚は全部バラバラ', short: '対子1つ＋バラバラ12枚', odds: '0.0092%（約1万800局に1回）', score: 5},
    十四不塔: {desc: '14枚が全部バラバラで、対子もない', short: '14枚全部バラバラ', odds: '約20万局に1回', score: 6},
    七星無靠: {desc: '字牌7種類と、色ちがいの147・258・369がバラバラ', short: '字牌7種＋147・258・369', odds: '約7,330万局に1回', score: 8}
};
// 「最高」の並び（めずらしい順）：十三不塔 < 十四不塔 < 天和 < 七星無靠
const scoreOf = p => p.tier === 'local' ? LOCAL[p.local].score : p.tier === 'rainbow' ? 7 : TIERS[p.tier].rank;
const nameOf = p => p.tier === 'local' ? p.local : TIERS[p.tier].name;

// ------------------------------------------------------------ 記録（この端末だけ）
// 確かめ用の指定（?tier= / ?seed= / ?fresh=1）で開いたときは、本当の記録・図鑑とは別の場所を使う（?fresh=1 で本当の記録が消えないように）
const REC_KEY = 'haipai-gacha-v1' + (Q.has('tier') || Q.has('seed') || Q.has('fresh') || Q.has('date') ? '-test' : '');
if (Q.get('fresh') === '1') { try { localStorage.removeItem(REC_KEY); } catch (e) { /* なにもしない */ } }
const rec = Object.assign({pulls: 0, best: -1, dex: {}, hands: {}}, (() => { try { return JSON.parse(localStorage.getItem(REC_KEY) || '{}'); } catch (e) { return {}; } })());
// 前の記録（best は色の段だけ）を、めずらしい順の点と名前に直す
if (rec.bestScore === undefined) {
    rec.bestScore = rec.best >= 0 ? (rec.best === 5 ? 7 : rec.best) : -1;
    rec.bestName = rec.best >= 0 ? TIERS[BY_RANK[rec.best]].name : '';
}
// 1月のあいだ、その年にまだ1局も引いていなければ、最初の1局は「〇〇年の初配牌」になる（?date=2027-01-01 で確かめる）
const newYear = () => { const d = Q.get('date') ? new Date(Q.get('date')) : new Date(), y = d.getFullYear(); return d.getMonth() === 0 && rec.newYear !== y ? y : 0; };
const saveRec = () => { try { localStorage.setItem(REC_KEY, JSON.stringify(rec)); } catch (e) { /* なにもしない */ } };

// ------------------------------------------------------------ 配牌（本物と同じ：136枚をまぜた山から、サイコロの目の所から取る）
function shuffleWall() {
    const w = [];
    for (let i = 0; i < 136; i++) w.push(i);
    for (let i = w.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [w[i], w[j]] = [w[j], w[i]]; }
    return w;
}
// 見えている山は17幢×2段。幢 j の段 lv（0＝下・1＝上）の牌は wall[j * 2 + lv]
// 親が取る場所：幢 s0 から2幢ずつ（上・下）を3回、最後に s0+6 の上と下。s0 はサイコロの目 − 2（0〜10）
function takePos(s0) {
    const take = [];
    for (let b = 0; b < 3; b++) for (const j of [s0 + 2 * b, s0 + 2 * b + 1]) take.push([j, 1], [j, 0]);
    take.push([s0 + 6, 1], [s0 + 6, 0]);
    return take;
}
const dealFrom = (wall, sum) => takePos(sum - 2).map(([j, lv]) => wall[j * 2 + lv]);
const shOf = ids => MJ.shanten(MJ.counts(ids.map(kindOf)), 0);
// 確かめ用だけ：?tier=gold,rainbow で、引く順にその形の手を山の取る場所へ入れておく（ふだんは使わない）
// ローカル役満は l13（十三不塔）・l14（十四不塔）・l7（七星無靠）。天和の役満は yk（役満の形を多めに）
const FORCE_LOCAL = {l13: '十三不塔', l14: '十四不塔', l7: '七星無靠'};
const FORCE = (Q.get('tier') || '').split(',').filter(k => TIERS[k] || FORCE_LOCAL[k] || k === 'yk');
// 4枚ある中から1枚ずつ、ばらばらに選んで手の順もまぜる
function idsOfKinds(kinds) {
    const used = new Set();
    const ids = kinds.map(k => { let id; do { id = k * 4 + Math.floor(rnd() * 4); } while (used.has(id)); used.add(id); return id; });
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return ids;
}
function genHand(tier) {
    if (tier === 'rainbow') return MJ.luckyDeal(rnd, {tenhou: 1, tenpai: 0, yakuman: 15}).hand;
    if (tier === 'yk') {
        // 天和のほかにも役満がつく手ができるまで作る
        for (let t = 0; t < 500; t++) {
            const h = MJ.luckyDeal(rnd, {tenhou: 1, tenpai: 0, yakuman: 500}).hand, k = h.map(kindOf);
            const e = MJ.evaluate({kinds: k, win: k[13], tsumo: true, tenhou: true, dora: [], ura: [], aka: 0});
            if (e && e.yakuman.length > 1) return h;
        }
        throw new Error('配牌を作れませんでした yk');
    }
    if (tier === 'l7') {
        // 147・258・369 を3色にわりあて、その9種から7種＋字牌7種
        const r = [0, 1, 2];
        for (let i = 2; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
        const nine = [];
        for (let s = 0; s < 3; s++) for (let j = 0; j < 3; j++) nine.push(s * 9 + r[s] + 3 * j);
        while (nine.length > 7) nine.splice(Math.floor(rnd() * nine.length), 1);
        return idsOfKinds(nine.concat([27, 28, 29, 30, 31, 32, 33]));
    }
    if (FORCE_LOCAL[tier]) {
        for (let t = 0; t < 3000000; t++) {
            const h = shuffleWall().slice(0, 14);
            if (MJ.localYakuman(MJ.counts(h.map(kindOf))) === FORCE_LOCAL[tier]) return h;
        }
        throw new Error('配牌を作れませんでした ' + tier);
    }
    const want = {gold: [0, 0], purple: [1, 1], blue: [2, 2], white: [3, 5], black: [6, 9]}[tier];
    for (let t = 0; t < 600000; t++) {
        const h = shuffleWall().slice(0, 14);
        const sv = shOf(h);
        if (sv >= want[0] && sv <= want[1]) return h;
    }
    throw new Error('配牌を作れませんでした ' + tier);
}
let forced = false;
const FORCE_USED = () => { const f = forced; forced = false; return f; };
function forceInto(wall, sum) {
    if (!FORCE.length) return;
    forced = true;
    const hand = genHand(FORCE.shift());
    takePos(sum - 2).forEach(([j, lv], i) => {
        const at = j * 2 + lv, from = wall.indexOf(hand[i]);
        [wall[at], wall[from]] = [wall[from], wall[at]];
    });
}
// 聴牌と天和のとき、最後にめくる1枚の前の13枚が必ず聴牌（待ちがある形）になるようにする（12/7）
// 親が取る14枚は同じまま。14枚の中で「最後の場所」に置く牌を入れかえるだけなので、出る割合は変わらない。
// 天和はどの1枚を抜いても聴牌なので、もとのまま。聴牌は、もとの最後の1枚で聴牌が残るならそのまま、残らなければ待ちがいちばん広くなる牌と入れかえる
function waitsWithout(kinds, i) {
    const c = MJ.counts(kinds);
    c[kinds[i]]--;
    const ws = MJ.waits(c, []);
    return {ws, left: ws.reduce((a, w) => a + 4 - c[w], 0)};
}
function tenpaiFirst(wall, sum) {
    const take = takePos(sum - 2).map(([j, lv]) => j * 2 + lv);
    const kinds = take.map(at => kindOf(wall[at]));
    if (MJ.shanten(MJ.counts(kinds), 0) > 0) return false;
    if (waitsWithout(kinds, 13).ws.length) return false;
    let best = -1, bestLeft = -1;
    for (let i = 0; i < 13; i++) {
        const w = waitsWithout(kinds, i);
        if (w.ws.length && w.left > bestLeft) { best = i; bestLeft = w.left; }
    }
    if (best < 0) return false;
    [wall[take[best]], wall[take[13]]] = [wall[take[13]], wall[take[best]]];
    return true;
}
// 最後の1枚の前の13枚の待ち（聴牌でなければ空）
const waits13 = order => waitsWithout(order.map(kindOf), 13).ws;
// 予告の色（サイコロの光）。本当の色より低く光ることがある（最後に昇格する）
function preRank(tier) {
    const r = rnd();
    switch (tier) {
        case 'rainbow': return r < 0.3 ? 5 : r < 0.75 ? 4 : 3;
        // ローカル役満は手がバラバラなので、ひどい配牌のように暗く光ることもある（最後に虹まで上がる）
        case 'local': return r < 0.35 ? 0 : r < 0.75 ? 1 : 3;
        case 'gold': return r < 0.6 ? 4 : 3;
        case 'purple': return r < 0.7 ? 3 : 2;
        case 'blue': return r < 0.8 ? 2 : 1;
        case 'black': return r < 0.6 ? 1 : 0;
        default: return 1;
    }
}
function yaochuKinds(ids) { return new Set(ids.map(kindOf).filter(k => MJ.isYaochu(k))).size; }
// 手の中身：向聴・待ち・役
function handInfo(order) {
    const kinds = order.map(kindOf);
    const c = MJ.counts(kinds);
    const sh = MJ.shanten(c, 0);
    const info = {sh, kyuushu: yaochuKinds(order) >= 9, local: MJ.localYakuman(c)};
    if (sh === -1) {
        info.eval = MJ.evaluate({kinds, win: kinds[13], tsumo: true, tenhou: true, dora: [], ura: [], aka: order.filter(isRed).length});
        // 天和の手を、天和なしのツモ上がりとして見たときの役（上がり牌は、いちばん高くなる見方を選ぶ）
        let best = null;
        for (const w of new Set(kinds)) {
            const e = MJ.evaluate({kinds, win: w, tsumo: true, tenhou: false, dora: [], ura: [], aka: 0, seat: 27});
            if (e && (!best || e.total > best.total || (e.total === best.total && (e.han || 0) > (best.han || 0)))) best = e;
        }
        info.yaku = best ? best.yaku.map(y => y.name).filter(n => TENHOU_YAKU.includes(n)) : [];
        if (best && best.yakuman.some(y => y.name === '数え役満')) info.yaku.push('数え役満');
    } else if (sh === 0) {
        // 何を切って何待ちがいちばん広いか
        let best = null;
        for (let k = 0; k < 34; k++) {
            if (!c[k]) continue;
            c[k]--;
            const ws = MJ.waits(c, []);
            const left = ws.reduce((a, w) => a + 4 - c[w], 0);
            // 同じ広さなら、最後にめくった牌を切る見方にする
            if (ws.length && (!best || left > best.left || (left === best.left && k === kinds[13]))) best = {cut: k, waits: ws.slice(), left};
            c[k]++;
        }
        info.tenpai = best;
    }
    return info;
}
function tierOfInfo(info) {
    if (info.sh === -1) return 'rainbow';
    if (info.local) return 'local';
    if (info.sh === 0) return 'gold';
    if (info.sh === 1) return 'purple';
    if (info.sh === 2) return 'blue';
    if (info.sh >= 6) return 'black';
    return 'white';
}
// 図鑑に入る物
function dexKeys(info, tier) {
    const keys = [tier === 'local' ? 'lk:' + info.local : 'tier:' + tier];
    if (info.kyuushu) keys.push('kyuushu');
    (info.yaku || []).forEach(n => keys.push('ty:' + n));
    if (info.eval) {
        info.eval.yakuman.forEach(y => {
            if (y.name === '天和') return;
            const n = y.name.startsWith('四暗刻') ? '四暗刻' : y.name.includes('九蓮') ? '九蓮宝燈' : y.name.startsWith('国士') ? '国士無双' : y.name;
            if (YAKUMAN_DEX.includes(n) && !keys.includes('yk:' + n)) keys.push('yk:' + n);
        });
    }
    return keys;
}
// 配った14枚（取った順）から1回ぶんを決めて、記録にも入れる
function makePull(order) {
    const info = handInfo(order);
    const tier = tierOfInfo(info);
    const keys = dexKeys(info, tier);
    const isNew = keys.filter(k => !rec.dex[k]);
    // 図鑑には、その形で最後に出た手牌も残す
    keys.forEach(k => { rec.dex[k] = (rec.dex[k] || 0) + 1; rec.hands[k] = order.slice(); });
    rec.pulls++;
    const p = {tier, order, info, local: info.local, pre: preRank(tier), isNew, no: rec.pulls};
    if (scoreOf(p) > rec.bestScore) { rec.bestScore = scoreOf(p); rec.bestName = nameOf(p); }
    rec.best = Math.max(rec.best ?? -1, TIERS[tier].rank);
    saveRec();
    return p;
}

// ------------------------------------------------------------ 音（WebAudio で作る。?mute=1 か「音なし」で鳴らさない）
const MUTE_KEY = 'haipai-gacha-muted';
let muted = Q.get('mute') === '1' || (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; } })();
let AC = null;
function audio() {
    if (muted) return null;
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (AC.state === 'suspended') AC.resume();
    return AC;
}
// 最後の出口：0.8 までは素通しで、それより大きい山だけ丸めて 1 を超えないようにする（天和で音が重なっても割れない）
function master(ac) {
    if (!ac._master) {
        const pre = ac.createGain(), sh = ac.createWaveShaper(), N = 4096, c = new Float32Array(N);
        pre.gain.value = 1 / 1.5;
        for (let i = 0; i < N; i++) { const u = (i / (N - 1) * 2 - 1) * 1.5, a = Math.abs(u); c[i] = Math.sign(u) * (a < 0.8 ? a : 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)); }
        sh.curve = c;
        pre.connect(sh).connect(ac.destination);
        ac._master = {in: pre, out: sh};
    }
    return ac._master.in;
}
function noiseBuf(ac) {
    if (noiseBuf.b) return noiseBuf.b;
    const b = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBuf.b = b);
}
// 牌どうしが当たる「カチッ」
function click(vol = 0.3, freq = 2400) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf(ac);
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 2.5;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    src.connect(f).connect(g).connect(master(ac));
    src.start(t);
    src.stop(t + 0.08);
}
function tone(freq, at, dur, vol = 0.12, type = 'triangle') {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master(ac));
    o.start(t);
    o.stop(t + dur + 0.02);
}
function whoosh(vol = 0.18, up = true) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf(ac);
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(up ? 500 : 2500, t);
    f.frequency.exponentialRampToValueAtTime(up ? 3000 : 400, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    src.connect(f).connect(g).connect(master(ac));
    src.start(t);
    src.stop(t + 0.35);
}
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
// 色が上がるたびの「キラーン」。rank が上がるほど高い
function chime(rank) {
    const base = 72 + rank * 2;
    [0, 4, 7, 12].forEach((d, i) => tone(NOTE(base + d), i * 0.06, 0.5, 0.1));
    tone(NOTE(base + 24), 0.24, 0.8, 0.05, 'sine');
}
function fanfare() {
    [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [79, 0.5], [84, 0.62]].forEach(([n, at]) => tone(NOTE(n), at, 0.5, 0.11, 'square'));
    [84, 88, 91, 96].forEach((n, i) => tone(NOTE(n), 0.8 + i * 0.05, 1.4, 0.06, 'sine'));
}
function sad() { [[64, 0], [60, 0.25], [55, 0.5]].forEach(([n, at]) => tone(NOTE(n), at, 0.45, 0.1, 'sawtooth')); }
function sparkle() { [0, 7, 12].forEach((d, i) => tone(NOTE(86 + d), i * 0.04, 0.25, 0.05, 'sine')); }

// ---------- 天和の音：響き（残響）を足した太い音
// 出口：そのままの音と、残響に送る音。最後に音量の山をならす
function bus() {
    const ac = audio();
    if (!ac) return null;
    if (!ac._bus) {
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.ratio.value = 4;
        comp.connect(master(ac));
        const dry = ac.createGain();
        dry.connect(comp);
        const verb = ac.createConvolver();
        const n = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, n, ac.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.4); }
        verb.buffer = ir;
        const wet = ac.createGain();
        wet.gain.value = 0.3;
        verb.connect(wet).connect(comp);
        master(ac);
        ac._bus = {dry, verb, out: ac._master.out};
    }
    return ac._bus;
}
function toBus(node, wet = 0.5) {
    const b = bus();
    if (!b) return;
    node.connect(b.dry);
    if (wet) { const g = node.context.createGain(); g.gain.value = wet; node.connect(g).connect(b.verb); }
}
function longNoise(ac) {
    if (longNoise.b) return longNoise.b;
    const b = ac.createBuffer(1, ac.sampleRate * 2.5, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (longNoise.b = b);
}
// 雑音を形づくって鳴らす（シンバル・ドン）
function noiseHit(at, dur, vol, type, freq, wet = 0.6) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + at, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = longNoise(ac);
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g);
    toBus(g, wet);
    src.start(t);
    src.stop(t + dur + 0.05);
}
// めくれた瞬間の「ドーン」：低い音が沈み、シンバルが広がる
function boom(vol = 1) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 1.0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9 * vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g);
    toBus(g, 0.25);
    o.start(t);
    o.stop(t + 1.7);
    noiseHit(0, 0.3, 0.55 * vol, 'bandpass', 380, 0.4);
    noiseHit(0, 2.4, 0.32 * vol, 'highpass', 3200, 0.9);
}
// 金管のような音（のこぎり波3本を少しずらして重ね、明るさを動かす）
function brass(freq, at, dur, vol = 0.06) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + at, f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'lowpass';
    f.Q.value = 1.1;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(4200, t + 0.05);
    f.frequency.exponentialRampToValueAtTime(1900, t + Math.max(0.08, Math.min(dur, 0.5)));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.025);
    g.gain.exponentialRampToValueAtTime(vol * 0.7, t + Math.max(0.05, dur * 0.8));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
    [-8, 0, 8].forEach(c => {
        const o = ac.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = freq;
        o.detune.value = c;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.35);
    });
    f.connect(g);
    toBus(g, 0.45);
}
// 鉄琴のような「キーン」
function bell(freq, at, vol = 0.05, dur = 1.4) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + at;
    [[1, 1], [2.76, 0.35], [5.4, 0.15]].forEach(([r, a]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o.frequency.value = freq * r;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * a, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur / r);
        o.connect(g);
        toBus(g, 0.6);
        o.start(t);
        o.stop(t + dur / r + 0.05);
    });
}
function timpani(at, freq, vol = 0.5) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.08);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g);
    toBus(g, 0.35);
    o.start(t);
    o.stop(t + 1);
    noiseHit(at, 0.12, vol * 0.3, 'lowpass', 600, 0.2);
}
const chord = (notes, at, dur, vol) => notes.forEach(n => brass(NOTE(n), at, dur, vol));
// 天和のファンファーレ：3連の呼び込み → ド・ミ・ソの和音 → ファ → ソ → 大きなド（Ⅰ-Ⅳ-Ⅴ-Ⅰ）
// tr は半音いくつ上げるか（七星無靠は2つ上げて使う）
function tenhouFanfare(tr = 0) {
    const N = n => NOTE(n + tr), C = (ns, at, d, v) => chord(ns.map(n => n + tr), at, d, v), T = (at, f, v) => timpani(at, f * Math.pow(2, tr / 12), v);
    [[67, 0], [72, 0.12], [76, 0.24]].forEach(([n, at]) => brass(N(n), at, 0.1, 0.07));
    C([48, 60, 64, 67], 0.36, 0.8, 0.045);
    brass(N(79), 0.36, 0.8, 0.07);
    T(0.36, 65);
    noiseHit(0.36, 1.2, 0.18, 'highpass', 4000, 0.9);
    C([53, 65, 69, 72], 1.24, 0.26, 0.045);
    brass(N(81), 1.24, 0.26, 0.06);
    T(1.24, 87);
    C([55, 67, 71, 74], 1.56, 0.26, 0.045);
    brass(N(83), 1.56, 0.26, 0.06);
    T(1.56, 98);
    C([48, 60, 64, 67, 72], 1.88, 2.1, 0.045);
    brass(N(84), 1.88, 2.1, 0.07);
    T(1.88, 65, 0.6);
    noiseHit(1.88, 2.4, 0.26, 'highpass', 3200, 0.9);
    [84, 88, 91, 96, 100, 103].forEach((n, i) => bell(N(n), 1.95 + i * 0.07, 0.045));
}
// 点数が数え上がる「チチチ」と、止まったときの「ジャン」
const countTick = () => tone(NOTE(98), 0, 0.03, 0.025, 'square');
function jan() {
    chord([60, 64, 67, 72], 0, 0.5, 0.05);
    timpani(0, 65, 0.45);
    noiseHit(0, 1.3, 0.2, 'highpass', 3500, 0.9);
    [96, 100, 103, 108].forEach((n, i) => bell(NOTE(n), 0.03 + i * 0.05, 0.04));
}
// 「ツモ」の掛け声の代わりの「カーン」
const kaan = () => { bell(NOTE(88), 0, 0.09, 1.8); bell(NOTE(95), 0.01, 0.05, 1.5); click(0.4, 2200); };

// ------------------------------------------------------------ 3D の場
const T3 = {w: 1, h: 1.36, d: 0.78};
const PITCH = 1.04;
const HAND_Z = 3.2, WALL_Z = -3.9, WALL_N = 17;
let HAND_TILT = 0.36; // 手牌を後ろへ倒す角度。カメラの見下ろす角度に合わせて fitCamera で決め直す
const V = {tiles: [], fx: [], pillars: []};
let renderer, scene, cam, W = 1, H = 1, FOOT = 0, LOW = false;
const qE = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const stdMat = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({color: new THREE.Color(color), roughness: 0.6, metalness: 0}, o));
const Q_DOWN = qE(Math.PI / 2, 0, 0); // 伏せて寝かせる
let Q_STAND = qE(-HAND_TILT, 0, 0); // 手牌：後ろへ倒して立てる（顔がカメラの方を向く）
const handX = i => (i - 6.5) * PITCH + (i === 13 ? 0.4 : 0);
const standY = tilt => (T3.h / 2) * Math.cos(tilt) + (T3.d / 2) * Math.sin(tilt);

function init3d() {
    try {
        renderer = new THREE.WebGLRenderer({canvas: $('g3d'), antialias: true, powerPreference: 'high-performance'});
    } catch (e) {
        document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;top:40%;width:100%;text-align:center">この端末では3Dが使えません</p>');
        return false;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#0d0a1f');
    scene.fog = new THREE.Fog('#0d0a1f', 24, 48);
    cam = new THREE.PerspectiveCamera(44, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight('#fff6e6', '#1d1838', 1.25));
    const sun = new THREE.DirectionalLight('#fffaf0', 2.2);
    sun.position.set(-6, 22, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left: -14, right: 14, top: 14, bottom: -14, near: 4, far: 60});
    sun.shadow.bias = -0.0004;
    scene.add(sun);
    buildTable();
    buildTiles();
    buildDice();
    buildFx();
    return true;
}
function canvasTex(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
}
function buildTable() {
    const felt = canvasTex(512, 512, (c, w, h) => {
        const g = c.createRadialGradient(w / 2, h * 0.55, 30, w / 2, h / 2, w * 0.7);
        g.addColorStop(0, '#1f7a52');
        g.addColorStop(1, '#0b3324');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        let s = 7;
        const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 9000; i++) {
            c.fillStyle = r() < 0.5 ? 'rgba(0, 0, 0, .07)' : 'rgba(255, 255, 255, .04)';
            c.fillRect(r() * w, r() * h, 1.5, 1.5);
        }
    });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), stdMat('#ffffff', {map: felt, roughness: 0.95}));
    top.rotation.x = -Math.PI / 2;
    top.position.z = 0;
    top.receiveShadow = true;
    scene.add(top);
    const wood = stdMat('#5a3118', {roughness: 0.5});
    [[0, -11.4, 31, 0], [0, 11.4, 31, 0], [-15.4, 0, 23.6, Math.PI / 2], [15.4, 0, 23.6, Math.PI / 2]].forEach(([x, z, len, ry]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.9), wood);
        m.position.set(x, 0.2, z);
        m.rotation.y = ry;
        m.castShadow = m.receiveShadow = true;
        scene.add(m);
    });
}

// ---------- 牌（イカサマ麻雀の c3_scene.js から。136枚を1つの InstancedMesh で描く）
const PIN = {
    1: [[0.5, 0.5]], 2: [[0.5, 0.25], [0.5, 0.75]], 3: [[0.24, 0.2], [0.5, 0.5], [0.76, 0.8]],
    4: [[0.28, 0.27], [0.72, 0.27], [0.28, 0.73], [0.72, 0.73]], 5: [[0.26, 0.22], [0.74, 0.22], [0.5, 0.5], [0.26, 0.78], [0.74, 0.78]],
    6: [[0.28, 0.18], [0.72, 0.18], [0.28, 0.55], [0.72, 0.55], [0.28, 0.85], [0.72, 0.85]],
    7: [[0.2, 0.12], [0.5, 0.22], [0.8, 0.32], [0.28, 0.6], [0.72, 0.6], [0.28, 0.86], [0.72, 0.86]],
    8: [[0.28, 0.12], [0.72, 0.12], [0.28, 0.38], [0.72, 0.38], [0.28, 0.63], [0.72, 0.63], [0.28, 0.88], [0.72, 0.88]],
    9: [[0.2, 0.17], [0.5, 0.17], [0.8, 0.17], [0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.2, 0.83], [0.5, 0.83], [0.8, 0.83]]
};
const SOU = {
    2: [[0.5, 0.25], [0.5, 0.75]], 3: [[0.5, 0.25], [0.28, 0.75], [0.72, 0.75]], 4: [[0.3, 0.25], [0.7, 0.25], [0.3, 0.75], [0.7, 0.75]],
    5: [[0.24, 0.25], [0.76, 0.25], [0.5, 0.5], [0.24, 0.75], [0.76, 0.75]], 6: [[0.2, 0.25], [0.5, 0.25], [0.8, 0.25], [0.2, 0.75], [0.5, 0.75], [0.8, 0.75]],
    7: [[0.5, 0.15], [0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.2, 0.84], [0.5, 0.84], [0.8, 0.84]],
    8: [[0.15, 0.27], [0.37, 0.27], [0.63, 0.27], [0.85, 0.27], [0.15, 0.73], [0.37, 0.73], [0.63, 0.73], [0.85, 0.73]],
    9: [[0.2, 0.17], [0.5, 0.17], [0.8, 0.17], [0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.2, 0.83], [0.5, 0.83], [0.8, 0.83]]
};
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
// 牌を1枚描く（2D。x, y は左上、w×h は表の大きさ）
function drawTile(c, x, y, w, h, id, o = {}) {
    const r = w * 0.16;
    c.fillStyle = o.back ? '#b5741e' : '#cfc3a5';
    roundRect(c, x, y + h * 0.07, w, h, r);
    c.fill();
    c.fillStyle = o.back ? '#e8a23a' : '#fbf7ec';
    roundRect(c, x, y, w, h, r);
    c.fill();
    c.lineWidth = Math.max(1, w * 0.04);
    c.strokeStyle = 'rgba(80, 70, 50, .55)';
    c.stroke();
    if (o.back) return;
    const k = kindOf(id), red = isRed(id);
    const fx = x + w * 0.1, fy = y + h * 0.08, fw = w * 0.8, fh = h * 0.84;
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (k < 9) {
        c.fillStyle = red ? '#d21f1f' : '#1b1b1b';
        c.font = '900 ' + Math.round(fh * 0.42) + 'px ' + FONT;
        c.fillText('一二三四五六七八九'[k], fx + fw / 2, fy + fh * 0.27);
        c.fillStyle = '#c21d1d';
        c.font = '900 ' + Math.round(fh * 0.4) + 'px ' + FONT;
        c.fillText('萬', fx + fw / 2, fy + fh * 0.74);
    } else if (k < 18) {
        const n = k - 8;
        const rad = fw * (n === 1 ? 0.36 : n >= 7 ? 0.12 : 0.15);
        PIN[n].forEach(([px, py], i) => {
            c.fillStyle = red ? '#d21f1f' : n === 1 ? '#c21d1d' : n === 8 ? '#1b1b1b' : (n === 5 && i === 2) ? '#c21d1d' : (n >= 7 && i < (n === 7 ? 3 : 0)) ? '#1f7a3a' : (i % 2 ? '#1f7a3a' : '#1d4fa3');
            c.beginPath();
            c.arc(fx + px * fw, fy + py * fh, rad, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = '#fbf7ec';
            c.beginPath();
            c.arc(fx + px * fw, fy + py * fh, rad * 0.45, 0, Math.PI * 2);
            c.fill();
        });
    } else if (k < 27) {
        const n = k - 17;
        if (n === 1) {
            c.fillStyle = '#1f7a3a';
            c.beginPath();
            c.ellipse(fx + fw * 0.5, fy + fh * 0.58, fw * 0.3, fh * 0.26, 0, 0, Math.PI * 2);
            c.fill();
            c.beginPath();
            c.arc(fx + fw * 0.5, fy + fh * 0.26, fw * 0.17, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = '#c21d1d';
            c.beginPath();
            c.moveTo(fx + fw * 0.62, fy + fh * 0.24);
            c.lineTo(fx + fw * 0.85, fy + fh * 0.3);
            c.lineTo(fx + fw * 0.62, fy + fh * 0.32);
            c.fill();
        } else {
            const sw = fw * (n >= 6 ? 0.14 : 0.17), sh = fh * (n >= 7 ? 0.24 : 0.36);
            SOU[n].forEach(([px, py], i) => {
                const special = (n === 5 && i === 2) || (n === 7 && i === 0) || (n === 9 && (i === 1 || i === 4 || i === 7));
                c.fillStyle = red ? '#d21f1f' : special ? '#c21d1d' : '#1f7a3a';
                const tilt = n === 8 ? [0, 0.45, -0.45, 0, 0, -0.45, 0.45, 0][i] : 0;
                c.save();
                c.translate(fx + px * fw, fy + py * fh);
                if (tilt) c.rotate(tilt);
                roundRect(c, -sw / 2, -sh / 2, sw, sh, sw * 0.4);
                c.fill();
                c.restore();
            });
        }
    } else if (k === 31) {
        c.strokeStyle = '#3a6fd1';
        c.lineWidth = Math.max(1, w * 0.07);
        roundRect(c, fx + fw * 0.15, fy + fh * 0.15, fw * 0.7, fh * 0.7, fw * 0.08);
        c.stroke();
    } else {
        c.fillStyle = k === 32 ? '#137a3a' : k === 33 ? '#c21d1d' : '#1b1b1b';
        c.font = '900 ' + Math.round(fh * 0.62) + 'px ' + FONT;
        c.fillText('東南西北白發中'[k - 27], fx + fw / 2, fy + fh * 0.52);
    }
    c.restore();
}
function roundedBox(w, h, d, r, seg) {
    const S2 = seg * 2 + 1;
    const g = new THREE.BoxGeometry(1, 1, 1, S2, S2, S2).toNonIndexed();
    const pos = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv.array;
    const box = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    const half = 0.5 / S2, v = new THREE.Vector3(), n = new THREE.Vector3();
    const perFace = pos.length / 6;
    for (let i = 0, j = 0; i < pos.length; i += 3, j += 2) {
        v.fromArray(pos, i);
        n.copy(v);
        n.x -= Math.sign(n.x) * half;
        n.y -= Math.sign(n.y) * half;
        n.z -= Math.sign(n.z) * half;
        n.normalize();
        const x = box.x * Math.sign(v.x) + n.x * r, y = box.y * Math.sign(v.y) + n.y * r, z = box.z * Math.sign(v.z) + n.z * r;
        pos[i] = x; pos[i + 1] = y; pos[i + 2] = z;
        nor[i] = n.x; nor[i + 1] = n.y; nor[i + 2] = n.z;
        const side = Math.floor(i / perFace);
        if (side === 4) { uv[j] = x / w + 0.5; uv[j + 1] = y / h + 0.5; }
        else if (side === 5) { uv[j] = 0.5 - x / w; uv[j + 1] = y / h + 0.5; }
    }
    g.computeBoundingSphere();
    return g;
}
const ATLAS = {cols: 8, rows: 5, cw: 160, ch: Math.round(160 * T3.h)};
const cellOf = id => { const k = kindOf(id); return isRed(id) ? 34 + [4, 13, 22].indexOf(k) : k; };
function buildAtlas() {
    const W2 = ATLAS.cols * ATLAS.cw, H2 = ATLAS.rows * ATLAS.ch;
    return canvasTex(W2, H2, (c) => {
        const bg = '#f7f3e8', w = ATLAS.cw, h = ATLAS.ch;
        c.fillStyle = bg;
        c.fillRect(0, 0, W2, H2);
        const draw = (cell, id) => {
            c.save();
            c.translate((cell % ATLAS.cols) * w, Math.floor(cell / ATLAS.cols) * h);
            c.beginPath();
            c.rect(0, 0, w, h);
            c.clip();
            const ix = w * 0.07, iy = h * 0.06, fw = w - 2 * ix, fh = h - 2 * iy, r = fw * 0.16;
            drawTile(c, ix, iy, fw, fh, id, {});
            c.beginPath();
            c.rect(0, 0, w, h);
            c.moveTo(ix + r, iy);
            c.arcTo(ix + fw, iy, ix + fw, iy + fh, r);
            c.arcTo(ix + fw, iy + fh, ix, iy + fh, r);
            c.arcTo(ix, iy + fh, ix, iy, r);
            c.arcTo(ix, iy, ix + fw, iy, r);
            c.closePath();
            c.fillStyle = bg;
            c.fill('evenodd');
            c.restore();
        };
        for (let k = 0; k < 34; k++) draw(k, [0, 1, 2, 3].map(i => k * 4 + i).find(i => !isRed(i)));
        [4, 13, 22].forEach((k, i) => { const id = [0, 1, 2, 3].map(j => k * 4 + j).find(isRed); if (id !== undefined) draw(34 + i, id); });
        const last = ATLAS.cols * ATLAS.rows - 1;
        c.fillStyle = '#ffffff';
        c.fillRect((last % ATLAS.cols) * w, Math.floor(last / ATLAS.cols) * h, w, h);
    });
}
function tileGeometry() {
    const front = roundedBox(T3.w, T3.h, 0.47, 0.085, 2), back = roundedBox(T3.w, T3.h, 0.34, 0.085, 2);
    const parts = [[front, T3.d / 2 - 0.235, new THREE.Color('#f1ecdf')], [back, -T3.d / 2 + 0.17, new THREE.Color('#e0952e')]];
    const n = parts.reduce((a, [g]) => a + g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), face = new Float32Array(n);
    let o = 0;
    parts.forEach(([g, dz, color], pi) => {
        const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, cnt = g.attributes.position.count, perFace = cnt / 6;
        for (let i = 0; i < cnt; i++) {
            pos[(o + i) * 3] = P[i * 3];
            pos[(o + i) * 3 + 1] = P[i * 3 + 1];
            pos[(o + i) * 3 + 2] = P[i * 3 + 2] + dz;
            nor.set(N.subarray(i * 3, i * 3 + 3), (o + i) * 3);
            uv.set(U.subarray(i * 2, i * 2 + 2), (o + i) * 2);
            const isFace = pi === 0 && Math.floor(i / perFace) === 4;
            face[o + i] = isFace ? 1 : 0;
            const c = isFace ? {r: 1, g: 1, b: 1} : color;
            col[(o + i) * 3] = c.r;
            col[(o + i) * 3 + 1] = c.g;
            col[(o + i) * 3 + 2] = c.b;
        }
        o += cnt;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aFace', new THREE.BufferAttribute(face, 1));
    g.computeBoundingSphere();
    return g;
}
function buildTiles() {
    const geo = tileGeometry();
    const cells = new Float32Array(136 * 2), glow = new Float32Array(136 * 3);
    const cu = 1 / ATLAS.cols, cv = 1 / ATLAS.rows;
    for (let id = 0; id < 136; id++) {
        const cell = cellOf(id);
        cells[id * 2] = (cell % ATLAS.cols) * cu;
        cells[id * 2 + 1] = 1 - (Math.floor(cell / ATLAS.cols) + 1) * cv;
    }
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
    const glowAttr = new THREE.InstancedBufferAttribute(glow, 3);
    glowAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aGlow', glowAttr);
    const last = ATLAS.cols * ATLAS.rows - 1;
    const mat = stdMat('#ffffff', {map: buildAtlas(), vertexColors: true, roughness: 0.4});
    // 光らせるのは面だけでなく牌全体（ふちどりに見えるよう、面は弱め・まわりは強め）
    mat.onBeforeCompile = sh => {
        sh.uniforms.uCell = {value: new THREE.Vector2(cu, cv)};
        sh.uniforms.uWhite = {value: new THREE.Vector2(((last % ATLAS.cols) + 0.5) * cu, 1 - (Math.floor(last / ATLAS.cols) + 0.5) * cv)};
        sh.vertexShader = 'attribute vec2 aCell;\nattribute float aFace;\nattribute vec3 aGlow;\nuniform vec2 uCell;\nuniform vec2 uWhite;\nvarying vec3 vGlow;\nvarying float vFace;\nvarying vec2 vFUv;\n' +
            sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n    vMapUv = mix(uWhite, uv * uCell + aCell, aFace);\n    vGlow = aGlow;\n    vFace = aFace;\n    vFUv = uv;');
        // 面は外周だけ強く光らせる（ふちどり）。面の中は薄く色を足すだけにして、牌の絵は読めるまま
        // 面は白いので光を足すだけでは白のまま。ふちの色そのものを光の色に塗ってから光らせる
        sh.fragmentShader = 'varying vec3 vGlow;\nvarying float vFace;\nvarying vec2 vFUv;\n' + sh.fragmentShader
            .replace('#include <color_fragment>', '#include <color_fragment>\n    float ed = min(min(vFUv.x, 1.0 - vFUv.x), min(vFUv.y, 1.0 - vFUv.y));\n    float fr = vFace * (1.0 - smoothstep(0.065, 0.11, ed));\n    float gl = clamp(length(vGlow) * 3.0, 0.0, 1.0);\n    diffuseColor.rgb = mix(diffuseColor.rgb, normalize(vGlow + 1e-4) * 0.95, fr * gl);')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n    totalEmissiveRadiance += vGlow * ((1.0 - vFace) + vFace * 0.15 + fr * 1.6);');
    };
    const mesh = new THREE.InstancedMesh(geo, mat, 136);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    V.tileMesh = mesh;
    V.glowAttr = glowAttr;
    for (let id = 0; id < 136; id++) V.tiles[id] = {vis: false, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, tw: null, glow: new THREE.Color(0, 0, 0), glowKey: ''};
}
// 牌を動かす（弧を描いて移る）。とばしたときは、すぐ行き先へ
function tileTo(id, p, q, ms, o = {}) {
    const t = V.tiles[id];
    if (t.tw) { const r = t.tw.res; t.tw = null; r(); }
    t.vis = true;
    return new Promise(res => {
        const dur = ms * S.timeScale;
        if (S.skip || dur < 2) { t.p.copy(p); t.q.copy(q); t.s = o.s ?? 1; res(); return; }
        t.tw = {fp: t.p.clone(), fq: t.q.clone(), fs: t.s, tp: p.clone(), tq: q.clone(), ts: o.s ?? 1, t0: clock() + (o.delay || 0) * S.timeScale, dur, arc: o.arc || 0, res, land: o.land};
    });
}
function tileSet(id, p, q, s = 1) {
    const t = V.tiles[id];
    if (t.tw) { const r = t.tw.res; t.tw = null; r(); }
    t.vis = true;
    t.p.copy(p);
    t.q.copy(q);
    t.s = s;
}
function hideAllTiles() {
    V.tiles.forEach(t => { if (t.tw) { const r = t.tw.res; t.tw = null; r(); } t.vis = false; t.glow.setRGB(0, 0, 0); });
}
const easeOut = k => 1 - Math.pow(1 - k, 3);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4(), _s = new THREE.Vector3();
function updateTiles(now) {
    const mesh = V.tileMesh;
    let glowDirty = false;
    for (let id = 0; id < 136; id++) {
        const t = V.tiles[id];
        if (!t.vis) { mesh.setMatrixAt(id, ZERO); continue; }
        const w = t.tw;
        if (w) {
            const k = S.skip ? 1 : Math.max(0, Math.min(1, (now - w.t0) / w.dur));
            const e = easeOut(k);
            t.p.lerpVectors(w.fp, w.tp, e);
            t.p.y += w.arc * Math.sin(Math.PI * k);
            t.q.slerpQuaternions(w.fq, w.tq, e);
            t.s = w.fs + (w.ts - w.fs) * e;
            if (k >= 1) { t.tw = null; if (w.land) click(w.land, 2600 + Math.random() * 600); w.res(); }
        }
        mesh.setMatrixAt(id, _m.compose(t.p, t.q, _s.setScalar(t.s)));
        const g = t.glow, key = g.r.toFixed(3) + g.g.toFixed(3) + g.b.toFixed(3);
        if (key !== t.glowKey) { t.glowKey = key; V.glowAttr.setXYZ(id, g.r, g.g, g.b); glowDirty = true; }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (glowDirty) V.glowAttr.needsUpdate = true;
}

// ---------- サイコロ（cannon-es で本当に転がす）
function buildDice() {
    const face = n => canvasTex(128, 128, (c, w, h) => {
        c.fillStyle = '#fbfbf6';
        c.fillRect(0, 0, w, h);
        const at = {1: [[0.5, 0.5]], 2: [[0.28, 0.28], [0.72, 0.72]], 3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]], 4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
            5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]], 6: [[0.28, 0.22], [0.72, 0.22], [0.28, 0.5], [0.72, 0.5], [0.28, 0.78], [0.72, 0.78]]}[n];
        at.forEach(([x, y]) => {
            c.fillStyle = n === 1 || n === 4 ? '#d4202a' : '#1b1b1b';
            c.beginPath();
            c.arc(x * w, y * h, n === 1 ? w * 0.17 : w * 0.1, 0, Math.PI * 2);
            c.fill();
        });
    });
    // 箱の面の順：+x, -x, +y, -y, +z, -z
    V.diceFaces = [1, 6, 2, 5, 3, 4];
    const mats = V.diceFaces.map(n => stdMat('#ffffff', {map: face(n), roughness: 0.35, emissive: new THREE.Color(0, 0, 0)}));
    V.diceMats = mats;
    const geo = new THREE.BoxGeometry(0.72, 0.72, 0.72);
    V.dice = [0, 1].map(() => { const m = new THREE.Mesh(geo, mats); m.castShadow = true; m.visible = false; scene.add(m); return m; });
    const world = new CANNON.World({gravity: new CANNON.Vec3(0, -42, 0)});
    world.allowSleep = true;
    const mat = new CANNON.Material('m');
    world.addContactMaterial(new CANNON.ContactMaterial(mat, mat, {friction: 0.32, restitution: 0.38}));
    const plane = (pos, rot) => { const b = new CANNON.Body({mass: 0, material: mat, shape: new CANNON.Plane()}); b.position.set(...pos); b.quaternion.setFromEuler(...rot); world.addBody(b); };
    plane([0, 0, 0], [-Math.PI / 2, 0, 0]);
    plane([-5.2, 0, 0], [0, Math.PI / 2, 0]);
    plane([5.2, 0, 0], [0, -Math.PI / 2, 0]);
    plane([0, 0, -2.4], [0, 0, 0]);
    plane([0, 0, 1.8], [0, Math.PI, 0]);
    V.world = world;
    V.diceBodies = [0, 1].map(() => {
        const b = new CANNON.Body({mass: 1, material: mat, shape: new CANNON.Box(new CANNON.Vec3(0.36, 0.36, 0.36)), linearDamping: 0.22, angularDamping: 0.3});
        b.sleepSpeedLimit = 0.25;
        b.sleepTimeLimit = 0.25;
        world.addBody(b);
        return b;
    });
}
function diceTop(b) {
    const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    let best = 0, by = -9;
    axes.forEach((a, i) => { const v = b.quaternion.vmult(new CANNON.Vec3(...a)); if (v.y > by) { by = v.y; best = i; } });
    return V.diceFaces[best];
}
function rollDice() {
    V.dice.forEach(m => { m.visible = true; });
    V.diceBodies.forEach((b, i) => {
        b.wakeUp();
        b.position.set(4.2 + i * 0.5, 2.4 + i * 0.6, 0.6 - i * 1.1);
        b.velocity.set(-10 - rnd() * 4, 1 + rnd() * 2, -0.8 + rnd() * 1.6);
        b.angularVelocity.set((rnd() - 0.5) * 30, (rnd() - 0.5) * 30, (rnd() - 0.5) * 30);
        b.quaternion.setFromEuler(rnd() * 6, rnd() * 6, rnd() * 6);
    });
    V.diceT0 = clock();
    V.diceRolling = true;
    V.diceLastHit = 0;
    whoosh(0.15);
    return new Promise(res => { V.diceDone = res; });
}
function updateDice(now, dt) {
    if (!V.diceRolling) return;
    if (S.skip) {
        // 飛ばしたら、すぐ止まった形にする
        // 向きだけ回すと毎回同じ目になるので、上に来る面を6面からばらばらに選ぶ
        const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
        V.diceBodies.forEach((b, i) => {
            b.position.set(-0.6 + i * 1.2, 0.36, -0.4); b.velocity.setZero(); b.angularVelocity.setZero();
            const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...axes[Math.floor(rnd() * 6)]), new THREE.Vector3(0, 1, 0));
            q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28));
            b.quaternion.set(q.x, q.y, q.z, q.w);
        });
    } else {
        V.world.step(1 / 60, Math.min(0.05, dt), 4);
        // 転がる音（速さが急に落ちたとき）
        V.diceBodies.forEach(b => {
            const v = b.velocity.length();
            if (b.lastV !== undefined && b.lastV - v > 3 && now - V.diceLastHit > 60) { V.diceLastHit = now; click(Math.min(0.35, (b.lastV - v) * 0.04), 1600 + Math.random() * 900); }
            b.lastV = v;
        });
    }
    V.dice.forEach((m, i) => { const b = V.diceBodies[i]; m.position.copy(b.position); m.quaternion.copy(b.quaternion); });
    const asleep = V.diceBodies.every(b => b.sleepState === CANNON.Body.SLEEPING || (b.velocity.length() < 0.05 && b.angularVelocity.length() < 0.05));
    if (S.skip || asleep || now - V.diceT0 > 2400) {
        V.diceRolling = false;
        const sum = V.diceBodies.reduce((a, b) => a + diceTop(b), 0);
        const r = V.diceDone;
        V.diceDone = null;
        if (r) r(sum);
    }
}

// ---------- 光の演出（粒・光の柱・下からの光）
function glowTex() {
    return canvasTex(128, 128, (c, w, h) => {
        const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.25, 'rgba(255,255,255,.65)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
    });
}
const N_PART = 700;
function buildFx() {
    const gt = glowTex();
    V.glowT = gt;
    // サイコロの下の光（予告の色）
    V.diceGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), new THREE.MeshBasicMaterial({map: gt, transparent: true, depthWrite: false, opacity: 0}));
    V.diceGlow.rotation.x = -Math.PI / 2;
    V.diceGlow.position.set(0, 0.02, -0.4);
    scene.add(V.diceGlow);
    // 最後の1枚の後ろから漏れる光
    V.leak = new THREE.Sprite(new THREE.SpriteMaterial({map: gt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0}));
    scene.add(V.leak);
    // 光の柱（虹と金）
    const pt = canvasTex(64, 256, (c, w, h) => {
        for (let x = 0; x < w; x++) {
            const a = Math.pow(1 - Math.abs(x / (w - 1) - 0.5) * 2, 2);
            const g = c.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, 'rgba(255,255,255,0)');
            g.addColorStop(0.7, 'rgba(255,255,255,' + a * 0.9 + ')');
            g.addColorStop(1, 'rgba(255,255,255,' + a + ')');
            c.fillStyle = g;
            c.fillRect(x, 0, 1, h);
        }
    });
    for (let i = 0; i < 7; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 26), new THREE.MeshBasicMaterial({map: pt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide}));
        m.position.set((i - 3) * 2.6, 13, -2 - Math.abs(i - 3) * 0.6);
        scene.add(m);
        V.pillars.push(m);
    }
    // 粒
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_PART * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N_PART * 3), 3));
    geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(N_PART), 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(N_PART), 1));
    const mat = new THREE.ShaderMaterial({
        uniforms: {map: {value: gt}, scale: {value: 300}},
        vertexShader: 'attribute float size; attribute vec3 color; attribute float alpha; uniform float scale; varying vec3 vC; varying float vA;\n' +
            'void main() { vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main() { vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * 1.4, t.a * vA); }',
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    V.points = new THREE.Points(geo, mat);
    V.points.frustumCulled = false;
    scene.add(V.points);
    V.parts = [];
}
const hueColor = (t, off = 0) => new THREE.Color().setHSL(((t / 1600 + off) % 1 + 1) % 1, 0.9, 0.62);
function tierColor(rank, now, off = 0) {
    if (rank >= 5) return hueColor(now, off);
    return new THREE.Color(TIERS[BY_RANK[Math.max(0, rank)]].color);
}
// 粒をはじけさせる。rank が 5 なら虹色
function burst(pos, n, rank, o = {}) {
    if (S.skip && !o.force) return;
    const now = clock();
    for (let i = 0; i < n; i++) {
        if (V.parts.length >= N_PART) V.parts.shift();
        const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * Math.PI;
        const sp = (o.speed || 4) * (0.4 + Math.random() * 0.8);
        V.parts.push({p: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * (o.spread || 0.3), (Math.random() - 0.5) * (o.spread || 0.3), (Math.random() - 0.5) * (o.spread || 0.3))),
            v: new THREE.Vector3(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + (o.up || 1.5), Math.sin(a) * Math.cos(e) * sp),
            c: rank >= 5 ? hueColor(now, Math.random()) : tierColor(rank, now).lerp(new THREE.Color('#ffffff'), Math.random() * 0.4),
            size: (o.size || 0.22) * (0.5 + Math.random()), t0: now, life: (o.life || 900) * (0.6 + Math.random() * 0.6), g: o.g ?? 6});
    }
}
function updateFx(now, dt) {
    const pos = V.points.geometry.attributes.position, col = V.points.geometry.attributes.color, size = V.points.geometry.attributes.size, alpha = V.points.geometry.attributes.alpha;
    V.parts = V.parts.filter(p => now - p.t0 < p.life);
    for (let i = 0; i < N_PART; i++) {
        const p = V.parts[i];
        if (!p) { alpha.array[i] = 0; continue; }
        p.v.y -= p.g * dt;
        p.v.multiplyScalar(1 - 1.2 * dt);
        p.p.addScaledVector(p.v, dt);
        pos.array[i * 3] = p.p.x; pos.array[i * 3 + 1] = p.p.y; pos.array[i * 3 + 2] = p.p.z;
        col.array[i * 3] = p.c.r; col.array[i * 3 + 1] = p.c.g; col.array[i * 3 + 2] = p.c.b;
        size.array[i] = p.size;
        alpha.array[i] = Math.max(0, 1 - (now - p.t0) / p.life);
    }
    pos.needsUpdate = col.needsUpdate = size.needsUpdate = alpha.needsUpdate = true;
    V.points.material.uniforms.scale.value = H * 0.9 * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    // サイコロの下の光
    const dg = V.diceGlow.material;
    // 2つのサイコロの真ん中の下
    if (V.dice[0].visible) { V.diceGlow.position.x = (V.dice[0].position.x + V.dice[1].position.x) / 2; V.diceGlow.position.z = (V.dice[0].position.z + V.dice[1].position.z) / 2; }
    const want = S.diceRank === null || S.diceRank === undefined ? 0 : S.diceRank >= 1 ? 0.85 : 0.6;
    dg.opacity += (want - dg.opacity) * Math.min(1, dt * 6);
    if (S.diceRank !== null && S.diceRank !== undefined) {
        dg.color.copy(tierColor(S.diceRank, now));
        if (S.diceRank === 0) dg.color.set('#3a2f55');
        const pulse = 1 + Math.sin(now / 180) * 0.08;
        V.diceGlow.scale.setScalar(pulse * (S.diceRank >= 4 ? 1.25 : 1));
        V.diceMats.forEach(m => m.emissive.copy(dg.color).multiplyScalar(S.diceRank >= 1 ? 0.45 : 0));
    } else V.diceMats.forEach(m => m.emissive.setRGB(0, 0, 0));
    // 光の柱
    V.pillars.forEach((m, i) => {
        const want2 = S.pillars ? (0.55 + Math.sin(now / 260 + i) * 0.2) : 0;
        m.material.opacity += (want2 - m.material.opacity) * Math.min(1, dt * 5);
        if (S.pillars) m.material.color.copy(S.pillars >= 5 ? hueColor(now, i / 7) : tierColor(S.pillars, now));
        m.lookAt(cam.position.x, m.position.y, cam.position.z);
    });
    // 最後の1枚の後ろの光
    const lk = V.leak.material;
    lk.opacity += ((S.leak || 0) - lk.opacity) * Math.min(1, dt * 10);
    if (S.leakColor !== undefined) lk.color.copy(tierColor(S.leakColor, now));
}

// web100 の中では、ゲームは上の「戻る」帯の下の枠（.haipai-stage）に入る。枠は transform で固定表示の基準になるので、
// 画面の大きさは枠で測り、getBoundingClientRect の位置は枠の左上からの位置に直して使う（試作では画面全体）
const STAGE = document.querySelector('.haipai-stage');
const RINGS = STAGE || document.body; // 衝撃の輪を足す所。枠の外（body の直下）に足すと、web100 では形の指定が効かず、輪が見えない
function rectIn(e) {
    const r = e.getBoundingClientRect(), o = STAGE ? STAGE.getBoundingClientRect() : {left: 0, top: 0};
    return {left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height};
}
// ---------- カメラ（縦長でも横長でも、手牌が画面の幅の約94%。手牌の下のふちは画面の下から少し上）
function fitCamera() {
    W = STAGE ? STAGE.clientWidth : window.innerWidth;
    H = STAGE ? STAGE.clientHeight : window.innerHeight;
    // 下の空き（--foot）：枠の下に、台の絵だけを伸ばす高さ。位置の計算はどれも枠（W×H）のままで、描くときだけ下へ伸ばす（frame）
    const css = getComputedStyle($('g3d'));
    FOOT = parseFloat(css.getPropertyValue('--foot')) || 0;
    LOW = css.getPropertyValue('--low').trim() === '1'; // 背の低い縦（文字の大きさは index.html の側で変えている）
    renderer.setSize(W, H + FOOT, false);
    const aspect = W / H, tall = W <= H;
    cam.aspect = aspect;
    cam.fov = tall ? 50 : 40;
    const pitch = tall ? 1.12 : 0.86;
    // 手牌の顔がカメラにほぼ正対するように倒す（立てたままだと縦長で牌の絵が潰れて読めない）
    HAND_TILT = pitch - 0.2;
    Q_STAND = qE(-HAND_TILT, 0, 0);
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const target = new THREE.Vector3(0, 0, 0);
    const place = (d, tz) => { target.set(0, 0, tz); cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
    const ndc = (x, y, z) => new THREE.Vector3(x, y, z).project(cam);
    // 手牌が幅の94%（横長は80%）に収まる距離と、手牌の下のふちが下から9%に来る見る点を、交互に詰める
    const wf = tall ? 0.94 : 0.8, bf = tall ? -0.82 : -0.8;
    let tz = 0.5, d = 30;
    for (let pass = 0; pass < 6; pass++) {
        let lo = 4, hi = 120;
        for (let i = 0; i < 40; i++) {
            d = (lo + hi) / 2;
            place(d, tz);
            if (Math.abs(ndc(handX(13) + 0.55, 0.3, HAND_Z).x) > wf || Math.abs(ndc(handX(0) - 0.55, 0.3, HAND_Z).x) > wf) lo = d; else hi = d;
        }
        d = hi;
        let zl = -20, zh = HAND_Z;
        for (let i = 0; i < 40; i++) {
            tz = (zl + zh) / 2;
            place(d, tz);
            if (ndc(0, 0, HAND_Z + 0.5).y > bf) zh = tz; else zl = tz;
        }
        tz = (zl + zh) / 2;
        place(d, tz);
    }
    V.camD = cam.position.distanceTo(target);
    // 霧はカメラからの距離に合わせる（縦長はカメラが遠いので、決まった距離だと全体が霧で暗くなる）
    scene.fog.near = V.camD + 8;
    scene.fog.far = V.camD + 40;
}
// 画面の前（カメラの前）の場所：n 枚を横に並べたときの i 枚目。big は最後の1枚（大きく）
function stage(i, n, big) {
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    let d;
    if (big) d = Math.max(T3.h / (0.46 * 2 * tanH), T3.w / (0.42 * 2 * tanH * cam.aspect));
    else d = Math.max((n * PITCH) / (0.84 * 2 * tanH * cam.aspect), T3.h / (0.3 * 2 * tanH));
    const visH = 2 * d * tanH;
    const p = new THREE.Vector3((i - (n - 1) / 2) * PITCH, visH * (big ? 0.05 : 0.08), -d).applyMatrix4(cam.matrixWorld);
    return {p, d};
}
const camFace = () => cam.quaternion.clone();
const camBack = () => cam.quaternion.clone().multiply(qE(0, Math.PI, 0));

// ------------------------------------------------------------ 遊びの流れ
const S = {mode: 'home', busy: false, skip: false, timeScale: 1, timers: [], tapRes: null, squeeze: null, diceRank: null, pillars: 0, leak: 0, cur: null};
function wait(ms) {
    return new Promise(res => {
        if (S.skip || ms <= 0) return res();
        S.timers.push({at: clock() + ms * S.timeScale, res});
    });
}
function tapOnce(text) {
    if (S.skip || S.auto) return S.auto ? wait(260) : Promise.resolve();
    hint(text);
    return new Promise(res => { S.tapRes = res; });
}
function hint(text) {
    const h = $('hint');
    if (!text) { h.classList.remove('on'); return; }
    h.textContent = text;
    h.classList.add('on');
}
function setSkip(on) { $('b-skip').hidden = !on; }
function flash(alpha = 0.85, ms = 380) {
    const f = $('flash');
    f.style.transition = 'none';
    f.style.opacity = alpha;
    requestAnimationFrame(() => { f.style.transition = 'opacity ' + ms + 'ms'; f.style.opacity = 0; });
}
function aura(rank, strength = 0.75) {
    const a = $('aura');
    if (rank === null) { a.style.opacity = 0; return; }
    const c = rank >= 5 ? 'conic-gradient(from 0deg at 50% 45%, #ff5f6d, #ffc371, #f9f871, #6dffb0, #5ec8ff, #b88bff, #ff6ad5, #ff5f6d)' : TIERS[BY_RANK[rank]].color;
    a.style.background = rank >= 5 ? 'radial-gradient(circle at 50% 45%, rgba(255,255,255,.55), transparent 55%), ' + c : 'radial-gradient(circle at 50% 45%, ' + c + ' 0%, transparent 62%)';
    a.style.opacity = rank === 0 ? 0.25 : strength * (rank >= 5 ? 0.45 : 0.6);
}
function banner(tierKey, title, sub, isNew, small) {
    const b = $('banner');
    b.hidden = false;
    b.className = 'stamp' + (tierKey === 'rainbow' ? ' rainbow' : '') + (small ? ' small' : '');
    b.style.setProperty('--c', TIERS[tierKey].color);
    b.querySelector('.tier').textContent = title;
    b.querySelector('.sub').textContent = sub || '';
    b.querySelector('.new').hidden = !isNew;
    // 同じ文字でも押し直すたびに動くように
    const t = b.querySelector('.tier');
    t.style.animation = 'none';
    void t.offsetWidth;
    t.style.animation = '';
}
function hideBanner() { $('banner').hidden = true; }
function updateHud() {
    const y = newYear();
    $('b-one').textContent = y ? y + '年の初配牌を引く' : '1局引く';
    $('b-one').classList.toggle('year', !!y);
    $('pulls').textContent = '通算 ' + rec.pulls.toLocaleString('ja-JP') + '局';
    $('best').innerHTML = '最高 <b></b>';
    $('best').querySelector('b').textContent = rec.bestScore >= 0 ? rec.bestName : '—';
    $('b-mute').textContent = muted ? '音なし' : '音あり';
}
function showHome() {
    endTenhou();
    S.mode = 'home';
    $('home').hidden = false;
    $('result').hidden = true;
    hideBanner();
    hint('');
    aura(null);
    S.diceRank = null;
    S.pillars = 0;
    updateHud();
}
const tileName = k => MJ.name(k);
// 結果の文言
function resultText(pull) {
    const {tier, info} = pull;
    if (tier === 'rainbow') {
        const e = info.eval;
        const names = e.yakuman.map(y => y.name).join('・');
        const yk = info.yaku && info.yaku.length ? '\n手の役：' + info.yaku.join('・') : '';
        return {title: '天和', sub: names + '　' + e.label + '　' + e.total.toLocaleString('ja-JP') + '点' + yk};
    }
    if (tier === 'local') return {title: pull.local, sub: LOCAL[pull.local].desc + '\nローカル役満　48,000点'};
    if (tier === 'gold') {
        const t = info.tenpai;
        return {title: '聴牌', sub: t ? '「' + tileName(t.cut) + '」を切ると ' + t.waits.map(tileName).join('・') + ' 待ち' : 'あと1枚で上がり'};
    }
    if (info.kyuushu && tier !== 'black') return {title: '九種九牌', sub: '么九牌が' + yaochuKinds(pull.order) + '種類。流せる配牌（' + SH_NAME[info.sh] + '）'};
    if (tier === 'black') return {title: '六向聴', sub: 'いちばんひどい配牌（約660局に1回）'};
    return {title: SH_NAME[info.sh], sub: 'あと' + info.sh + '枚で聴牌'};
}

// 山：奥に17幢×2段。配牌はサイコロの目から決まる幢から、4枚ずつ取る
const wallPos = (j, lv) => ({p: new THREE.Vector3((j - (WALL_N - 1) / 2) * PITCH, T3.d / 2 + lv * T3.d, WALL_Z), q: Q_DOWN.clone()});
const lieAt = i => ({p: new THREE.Vector3(handX(i), T3.d / 2, HAND_Z + 0.15), q: Q_DOWN.clone()});
const standAt = i => ({p: new THREE.Vector3(handX(i), standY(HAND_TILT), HAND_Z), q: Q_STAND.clone()});
function layWall(wall) {
    hideAllTiles();
    for (let j = 0; j < WALL_N; j++) for (const lv of [0, 1]) {
        const w = wallPos(j, lv);
        tileSet(wall[j * 2 + lv], w.p, w.q);
    }
}
// 1回の配牌：配る → めくる → 最後の1枚 → 昇格 → 理牌
async function dealAndReveal(pull, o) {
    const {order} = pull;
    if (o.flash) {
        // 100回のとき、一向聴より下のふつうの形：14枚をそのまま表で手元へ（色の文字も出さずに次へ）
        const sorted = order.slice(0, 13).sort((x, y) => kindOf(x) - kindOf(y) || (isRed(x) ? -1 : 0)).concat([order[13]]);
        const ps = sorted.map((id, i) => { const to = standAt(i); return tileTo(id, to.p, to.q, 130, {arc: 0.5, delay: i * 5}); });
        await Promise.all(ps);
        glowSets(sorted, false);
        return;
    }
    if (o.quick) {
        // 10回のとき：14枚を一度に配り、13枚をその場で起こしてめくる
        const ps = [];
        for (let i = 0; i < 14; i++) { const to = lieAt(i); ps.push(tileTo(order[i], to.p, to.q, 260, {arc: 0.9, delay: i * 22, land: i === 13 ? 0.2 : 0})); }
        await Promise.all(ps);
        const fl = [];
        for (let i = 0; i < 13; i++) { const to = standAt(i); fl.push(tileTo(order[i], to.p, to.q, 220, {arc: 0.4, delay: i * 22})); }
        await Promise.all(fl);
        glowSets(order.slice(0, 13), false);
        if (isSeven(pull)) lightHonors(order.slice(0, 13), true);
        await revealLast(pull, o);
        await riipai(pull);
        return;
    }
    // 配る（4枚ずつ3回、最後に2枚）
    const groups = [[0, 4], [4, 8], [8, 12], [12, 14]];
    for (const [a, b] of groups) {
        const ps = [];
        for (let i = a; i < b; i++) { const to = lieAt(i); ps.push(tileTo(order[i], to.p, to.q, 230, {arc: 1.1, delay: (i - a) * 32, land: i === b - 1 ? 0.22 : 0})); }
        await Promise.all(ps);
        await wait(40);
    }
    // めくる：4枚ずつ（タップで）、13枚目
    const revealed = [];
    const blocks = [[0, 4], [4, 8], [8, 12], [12, 13]];
    for (let bi = 0; bi < blocks.length; bi++) {
        const [a, b] = blocks[bi];
        const n = b - a;
        // 伏せたまま画面の前へ上がってくる → タップでめくる → 手元へ立てて並ぶ
        const ups = [];
        for (let i = a; i < b; i++) { const st = stage(i - a, n, false); ups.push(tileTo(order[i], st.p, camBack(), 260, {delay: (i - a) * 40})); }
        await Promise.all(ups);
        await tapOnce(bi === 0 ? 'タップでめくる' : bi === 3 ? 'タップで13枚目' : 'タップでめくる（' + (bi + 1) + '/3）');
        hint('');
        whoosh(0.12);
        const flips = [];
        for (let i = a; i < b; i++) { const st = stage(i - a, n, false); flips.push(tileTo(order[i], st.p, camFace(), 260, {arc: 0.25, delay: (i - a) * 70, s: 1.06})); }
        await Promise.all(flips);
        for (let i = a; i < b; i++) revealed.push(order[i]);
        if (isSeven(pull)) lightHonors(order.slice(a, b));
        const newSets = glowSets(revealed, true);
        if (newSets) sparkle();
        await wait(newSets ? 520 : 380);
        const downs = [];
        for (let i = a; i < b; i++) { const to = standAt(i); downs.push(tileTo(order[i], to.p, to.q, 260, {delay: (i - a) * 35, land: i === b - 1 ? 0.2 : 0})); }
        await Promise.all(downs);
    }
    // 最後の1枚
    await revealLast(pull, o);
    await riipai(pull);
}
// 理牌（13枚を並べ替え、最後の1枚は右に少し離す）
async function riipai(pull) {
    // 天和は演出の中で並べ終えている（真ん中に並んだまま）
    if (S.showcase) return;
    const {order} = pull;
    const sorted = order.slice(0, 13).sort((x, y) => kindOf(x) - kindOf(y) || (isRed(x) ? -1 : 0));
    const ps = sorted.map((id, i) => { const to = standAt(i); return tileTo(id, to.p, to.q, 320, {arc: 0.35, delay: i * 18}); });
    const lt = standAt(13);
    ps.push(tileTo(order[13], lt.p, lt.q, 320, {arc: 0.6}));
    await Promise.all(ps);
    click(0.25, 2200);
    // 上がり・聴牌は、使う牌をそれぞれの色で光らせたまま
    const all = sorted.concat([order[13]]);
    if (pull.tier === 'rainbow') all.forEach(id => V.tiles[id].glow.copy(new THREE.Color('#ffd9f2').multiplyScalar(0.25)));
    else if (pull.tier === 'local') all.forEach(id => V.tiles[id].glow.copy(new THREE.Color(TIERS.local.color).multiplyScalar(0.3)));
    else glowSets(all, false);
}
// しぼる前の理牌（13枚が聴牌のとき）。最後の1枚はまだ伏せたまま
async function riipai13(pull) {
    const sorted = pull.order.slice(0, 13).sort((x, y) => kindOf(x) - kindOf(y) || (isRed(x) ? -1 : 0));
    const ps = sorted.map((id, i) => { const to = standAt(i); return tileTo(id, to.p, to.q, 320, {arc: 0.35, delay: i * 18}); });
    await Promise.all(ps);
    click(0.25, 2200);
    glowSets(sorted, false);
    await wait(160);
}
// 待ちの枠：待ちの牌を絵で並べ、それぞれの残り枚数も出す。縦長は最後の1枚の下、横長は左のあいた所
let waitsBig = null;
function showWaits(ws, order, big) {
    const c = MJ.counts(order.slice(0, 13).map(kindOf));
    const box = $('waits');
    const list = box.querySelector('.wl');
    list.textContent = '';
    const total = ws.reduce((a, k) => a + 4 - c[k], 0);
    box.querySelector('.wn').textContent = ws.length > 1 ? '待ち ' + ws.length + '種類・残り 合わせて' + total + '枚' : '';
    // 牌の大きさ：1段に入りきる大きさ。入らないほど多い待ち（九蓮・国士の13面など）は2段にする
    const n = ws.length, many = n > 5, gap = many ? 5 : 8;
    const room = W > H ? Math.max(180, waitsRoom(big) - 28) : Math.min(W - 24, 460) - 28;
    const fit = k => Math.floor((room - (k - 1) * gap) / k);
    const tw = fit(n) >= (LOW ? 20 : 24) ? Math.min(LOW ? 30 : 44, fit(n)) : Math.min(28, fit(Math.ceil(n / 2)));
    const th = Math.round(tw * 1.36);
    list.style.gap = (many ? 4 : 6) + 'px ' + gap + 'px';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ws.forEach(k => {
        const it = document.createElement('div');
        it.className = 'wi';
        const cv = document.createElement('canvas');
        cv.width = (tw + 2) * dpr;
        cv.height = (th * 1.08 + 2) * dpr;
        cv.style.width = (tw + 2) + 'px';
        cv.style.height = (th * 1.08 + 2) + 'px';
        const x = cv.getContext('2d');
        x.scale(dpr, dpr);
        drawTile(x, 1, 1, tw, th, k * 4 + 1, {});
        const s = document.createElement('span');
        // 多いときは「3枚」だけ（「残り」は下の合計の行に書く）
        s.textContent = (many ? '' : '残り') + (4 - c[k]) + '枚';
        it.append(cv, s);
        list.appendChild(it);
    });
    box.style.maxWidth = (room + 28) + 'px';
    box.hidden = false;
    waitsBig = big;
    placeWaits();
}
// 最後の1枚が画面のどこにあるか（px）
function bigRect(big) {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), rt = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const scr = v => { const p = v.project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; };
    return {top: scr(big.p.clone().addScaledVector(up, T3.h / 2))[1], bottom: scr(big.p.clone().addScaledVector(up, -T3.h / 2))[1], left: scr(big.p.clone().addScaledVector(rt, -T3.w / 2))[0]};
}
const waitsRoom = big => bigRect(big).left - 30;
function placeWaits() {
    const box = $('waits'), h = $('hint');
    if (box.hidden || !waitsBig) return;
    const r = bigRect(waitsBig);
    // 幅は左端に置いた状態で測る（右に寄せたままだと、残りの幅に合わせて縮んでしまう）
    box.style.left = '0px';
    const bw = box.offsetWidth, bh = box.offsetHeight;
    if (W > H) {
        // 横長：最後の1枚の左。案内はいつもの場所（手牌の上）
        box.style.left = Math.max(10, (r.left - 18 - bw) / 2 + 6) + 'px';
        box.style.top = Math.max(60, (r.top + r.bottom) / 2 - bh / 2) + 'px';
        h.style.top = '';
        h.style.bottom = '';
    } else {
        // 縦長：最後の1枚の下（しぼると牌は上へ上がるので、下なら重ならない）。案内はその下
        // 待ちが多くて手牌まで届くときだけ、案内は最後の1枚の上へ
        // 背の低い画面では、枠が画面の下へはみ出さない所まで上げる
        const top = Math.min(r.bottom + (LOW ? 7 : 14), H - 14 - bh);
        // 手牌の上端：後ろへ倒して立てた牌の、上の角（手前と奥）の高い方
        const handTop = Math.min(...[-1, 1].map(s => (1 - new THREE.Vector3(0, T3.h / 2, s * T3.d / 2).applyQuaternion(Q_STAND).add(standAt(6).p).project(cam).y) / 2 * H));
        box.style.left = (W - bw) / 2 + 'px';
        box.style.top = top + 'px';
        const under = top + bh + 10 + 28 <= handTop;
        h.style.top = (under ? top + bh + 10 : r.top - 40) + 'px';
        h.style.bottom = 'auto';
        h.style.right = !under && r.top - 40 < 104 ? '146px' : ''; // 上に出すとき、右上のスキップと重ねない
    }
}
function hideWaits() {
    $('waits').hidden = true;
    waitsBig = null;
    $('hint').style.top = '';
    $('hint').style.bottom = '';
    $('hint').style.right = '';
}
// そろった面子（順子・刻子）を金色にふちどる。新しくそろった面子があれば粒も出す
function glowSets(ids, fx) {
    const groups = maxSets(ids.map(kindOf));
    const lit = new Set();
    const pool = ids.slice();
    groups.forEach(g => g.forEach(k => { const i = pool.findIndex(id => kindOf(id) === k); if (i >= 0) { lit.add(pool[i]); pool.splice(i, 1); } }));
    let fresh = 0;
    ids.forEach(id => {
        const t = V.tiles[id];
        const on = lit.has(id);
        const newly = on && t.glow.r === 0;
        if (newly) fresh++;
        t.glow.copy(on ? new THREE.Color('#ffb300').multiplyScalar(0.32) : new THREE.Color(0, 0, 0));
        if (newly && fx) burst(t.p, 6, 4, {speed: 1.6, size: 0.14, life: 600, g: 2, up: 0.8});
    });
    return fresh;
}
// いちばん多く面子が取れる分け方（種類の並び）
function maxSets(kinds) {
    const c = MJ.counts(kinds);
    let best = [];
    const cur = [];
    (function dfs(i) {
        while (i < 34 && c[i] === 0) i++;
        if (i >= 34) { if (cur.length > best.length) best = cur.slice(); return; }
        if (c[i] >= 3) { c[i] -= 3; cur.push([i, i, i]); dfs(i); cur.pop(); c[i] += 3; }
        if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) { c[i]--; c[i + 1]--; c[i + 2]--; cur.push([i, i + 1, i + 2]); dfs(i); cur.pop(); c[i]++; c[i + 1]++; c[i + 2]++; }
        const keep = c[i];
        c[i] = 0;
        dfs(i + 1);
        c[i] = keep;
    })(0);
    return best;
}
// 最後の1枚：画面の真ん中に大きく。上へなぞるとめくれる（しぼり）。金と虹は、とばしていてもここで止まる
async function revealLast(pull, o) {
    const id = pull.order[13];
    const final = TIERS[pull.tier].rank;
    const big = stage(0, 1, true);
    const stop = final >= 4;
    if (S.skip && stop) S.skip = false;
    if (o.quick && !stop) {
        // 10回で金未満：手元でぽんと起こすだけ。真ん中へ飛んでくるのは金と虹だけ（それ自体が当たりの合図）
        const to = standAt(13);
        await tileTo(id, to.p.clone().add(new THREE.Vector3(0, 0.7, 0.2)), to.q, 200, {arc: 0.3, s: 1.18});
        await tileTo(id, to.p, to.q, 130, {});
        await promote(pull, to.p);
        return;
    }
    // 13枚が聴牌なら、しぼる前に理牌して、待ちを牌の絵で見せる（来れば天和）
    const ws = waits13(pull.order);
    if (ws.length) await riipai13(pull);
    if (isSeven(pull)) await sevenHype(pull);
    await tileTo(id, big.p, camFace().multiply(qE(Math.PI, 0, 0)), 380, {arc: 0.4, s: 1});
    if (ws.length) showWaits(ws, pull.order, big);
    // 光の漏れ（色は本当の色。虹と金は強く）
    S.leakColor = final;
    S.leakBase = final >= 4 ? 1 : final >= 2 ? 0.55 : final === 0 ? 0 : 0.25;
    V.leak.position.copy(big.p).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), 0.6);
    V.leak.scale.setScalar(T3.h * 3.2);
    if (S.skip || (o.quick && !stop) || S.auto) {
        await squeezeAuto(id, big, S.auto ? 900 : 260);
    } else {
        hint('上へなぞって めくる');
        await new Promise(res => { S.squeeze = {id, big, theta: 0, drag: null, res}; });
        hint('');
    }
    hideWaits();
    S.leak = 0;
    await promote(pull, big.p);
}
// しぼりの角度 theta（0＝伏せ、π＝表）で、最後の1枚の向きを決める
function squeezePose(id, big, theta) {
    const q = camFace().multiply(qE(Math.PI - theta, 0, 0));
    const p = big.p.clone().add(new THREE.Vector3(0, Math.sin(theta) * 0.25, 0).applyQuaternion(cam.quaternion));
    tileSet(id, p, q, 1 + Math.sin(theta) * 0.06);
    S.leak = (S.leakBase || 0) * Math.max(0, Math.min(1, (theta / Math.PI - 0.12) * 2.2)) * (theta >= Math.PI - 1e-3 ? 0.6 : 1);
    // 天和の予感：めくるほど手牌の13枚が虹色に光りだし、画面が小さく震える
    if (S.cur && (S.cur.tier === 'rainbow' || isSeven(S.cur))) {
        const k = Math.max(0, Math.min(1, (theta / Math.PI - 0.2) / 0.7));
        S.tremble = k;
        const now = clock();
        S.cur.order.slice(0, 13).forEach((tid, i) => V.tiles[tid].glow.copy(hueColor(now, i / 13)).multiplyScalar(0.05 + 0.35 * k));
    }
}
function squeezeAuto(id, big, ms) {
    return new Promise(res => {
        const t0 = clock();
        const step = () => {
            const k = S.skip ? 1 : Math.min(1, (clock() - t0) / ms);
            squeezePose(id, big, Math.PI * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2));
            if (k < 1) requestAnimationFrame(step); else res();
        };
        step();
    });
}
// 色が決まる：予告より上なら1段ずつ上がる。虹は光の柱と紙吹雪。黒は色が抜ける
async function promote(pull, at) {
    const final = TIERS[pull.tier].rank;
    let cur = S.diceRank ?? 1;
    click(0.35, 2000);
    // 天和は段を1つずつ上げず、めくれた瞬間から専用の演出へ
    if (pull.tier === 'rainbow') { await tenhouShow(pull, at); return; }
    if (isSeven(pull)) { await sevenShow(pull, at); return; }
    if (final === 0) {
        if (cur > 0) { await wait(250); sad(); }
        S.diceRank = 0;
        aura(0);
    } else {
        if (final > cur) {
            for (let r = cur + 1; r <= final; r++) {
                S.diceRank = r;
                aura(r);
                flash(r >= 5 ? 0.9 : 0.55, r >= 5 ? 600 : 320);
                chime(r);
                burst(at, r >= 5 ? 140 : r >= 4 ? 70 : 30, r, {speed: r >= 4 ? 6 : 3.5, size: 0.26});
                await wait(r === final ? 260 : 420);
            }
        } else {
            aura(final);
            if (final >= 2) { burst(at, final >= 4 ? 70 : 24, final, {speed: final >= 4 ? 6 : 3.5}); chime(final); }
            if (final >= 4) flash(0.5, 320);
        }
        S.diceRank = final;
    }
    if (final >= 4) {
        S.pillars = final;
        if (final >= 5) {
            fanfare();
            for (let i = 0; i < 4; i++) setTimeout(() => burst(at, 90, 5, {speed: 7, size: 0.3, life: 1600, g: 4}), i * 260);
        }
    }
    cur = final;
    const lt = standAt(13);
    if (V.tiles[pull.order[13]].p.distanceTo(lt.p) > 0.1) tileTo(pull.order[13], lt.p, lt.q, 340, {arc: 0.6});
    const t = resultText(pull);
    if (pull.year) t.sub = pull.year + '年の初配牌\n' + t.sub;
    // 10回・100回の途中は、金未満は小さく出す
    banner(pull.tier, t.title, t.sub, pull.isNew.includes('tier:' + pull.tier) || pull.isNew.some(k => /^(yk|lk|ty):/.test(k) || k === 'kyuushu'), S.ten && final < 4);
    await wait(final >= 4 ? 1500 : final >= 2 ? 900 : 650);
}

// ---------- 天和の演出（ほかの色とは別物にする。約33万局に1回なので、数秒かけて祝う）
// 縦長：手牌を画面の真ん中へ大きく2段（7枚＋7枚）。横長：手牌はもともと大きいので、その場で跳ねて光る
function showAt(i) {
    if (W > H) return standAt(i);
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const row = i < 7 ? 0 : 1, col = i % 7;
    const x = (col - 3) * PITCH + (i === 13 ? 0.3 : 0) - (row ? 0.15 : 0);
    // 2段の真ん中は、上の文字（天和・役満・点数・役・めずらしさ 約135px）の下と、下のボタン（2段 約96px）の上のまん中
    const textBottom = S.showText || H * 0.09 + (LOW ? H * 0.15 : Math.min(W * 0.31, 170, H * 0.22)) * 1.05 + (LOW ? 96 : 135), btnTop = LOW ? H - 18 - 92 : H * 0.97 - 96;
    // 幅の86%に7枚。文字とボタンの間に入りきらないときは、入る大きさまで小さくする
    const d = Math.max((7 * PITCH + 0.3) / (0.86 * 2 * tanH * cam.aspect), T3.h * 2.12 * H / (2 * tanH * Math.max(60, btnTop - textBottom - 12)));
    const visH = 2 * d * tanH;
    const sy = (textBottom + btnTop) / 2 / H + (row ? 1 : -1) * (T3.h * 0.56) / visH;
    const p = new THREE.Vector3(x, (1 - 2 * sy) * visH / 2, -d).applyMatrix4(cam.matrixWorld);
    return {p, q: camFace()};
}
// 画面を揺らす（amp は強さ。1 で画面の高さの約1%）
function shake(amp, ms) { if (!S.skip) S.shake = {amp, t0: clock(), dur: ms}; }
function scr(p) { const v = p.clone().project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
// 衝撃の輪
function ring(at, color, delay = 0) {
    if (S.skip) return;
    const [x, y] = scr(at), d = document.createElement('div');
    d.className = 'ring';
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    d.style.borderColor = color;
    d.style.boxShadow = '0 0 24px ' + color + ', inset 0 0 24px ' + color;
    RINGS.appendChild(d);
    d.animate([{transform: 'translate(-50%, -50%) scale(.2)', opacity: 1}, {transform: 'translate(-50%, -50%) scale(16)', opacity: 0}], {duration: 800, delay, easing: 'cubic-bezier(.1, .7, .3, 1)', fill: 'both'}).onfinish = () => d.remove();
}
// 紙吹雪（画面の上から降る）
function confetti(n) {
    const box = $('confetti'), cols = ['#ff5f6d', '#ffc371', '#f9f871', '#6dffb0', '#5ec8ff', '#b88bff', '#ff6ad5', '#ffffff', '#ffd84d'];
    for (let i = 0; i < n; i++) {
        const d = document.createElement('i'), w = 6 + Math.random() * 6;
        d.style.left = Math.random() * 100 + '%';
        d.style.width = w + 'px';
        d.style.height = w * (1.4 + Math.random()) + 'px';
        d.style.background = cols[i % cols.length];
        box.appendChild(d);
        const dx = (Math.random() - 0.5) * 180, rot = (Math.random() - 0.5) * 1440;
        d.animate([{transform: 'translate(0, -40px) rotate(0deg) rotateY(0deg)'}, {transform: 'translate(' + dx + 'px, ' + (H + FOOT + 60) + 'px) rotate(' + rot + 'deg) rotateY(900deg)'}],
            {duration: 2600 + Math.random() * 2400, delay: Math.random() * 900, easing: 'cubic-bezier(.25, .4, .5, 1)', fill: 'both'}).onfinish = () => d.remove();
    }
}
// 打ち上げ花火（画面の上半分のどこか）
function firework(snd) {
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), d = 14, visH = 2 * d * tanH;
    const x = (Math.random() * 1.6 - 0.8) * visH * cam.aspect / 2, y = (0.15 + Math.random() * 0.7) * visH / 2;
    const p = new THREE.Vector3(x, y, -d).applyMatrix4(cam.matrixWorld);
    burst(p, 80, 5, {speed: 5, size: 0.34, life: 1500, g: 1.6, up: 0.4, spread: 0.1});
    if (snd) { noiseHit(0, 0.5, 0.12, 'bandpass', 900, 0.8); bell(NOTE(91 + Math.floor(Math.random() * 3) * 2), 0.02, 0.025, 0.9); }
}
(function drawRays() {
    const c = document.querySelector('#rays .r'), x = c.getContext('2d'), N = c.width, m = N / 2;
    const cols = ['255,160,228', '160,228,255', '255,238,150'];
    for (let k = 0; k < 30; k++) {
        const a = k / 30 * Math.PI * 2;
        [[0.075, 0.09], [0.052, 0.11], [0.032, 0.13], [0.014, 0.16]].forEach(([w, al]) => {
            x.fillStyle = 'rgba(' + cols[k % 3] + ',' + al + ')';
            x.beginPath();
            x.moveTo(m, m);
            x.arc(m, m, m, a - w, a + w);
            x.closePath();
            x.fill();
        });
    }
    x.globalCompositeOperation = 'destination-in';
    const g = x.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.06, 'rgba(0,0,0,.95)');
    g.addColorStop(0.4, 'rgba(0,0,0,.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, N, N);
})();
function endTenhou() {
    if (S.fwTimer) { clearInterval(S.fwTimer); S.fwTimer = null; }
    S.showcase = null;
    S.shake = null;
    S.tremble = 0;
    $('rays').classList.remove('on');
    $('confetti').textContent = '';
    $('callout').hidden = true;
    $('banner').classList.remove('tenhou');
    $('banner').querySelector('.tglow').hidden = true;
    $('result').classList.remove('low');
    // 七星無靠の部品
    S.carousel = false;
    S.showText = null;
    S.push = null;
    S.seven = false;
    ['frame', 'dim'].forEach(k => $(k).classList.remove('on'));
    ['dipper', 'stepup', 'cutin', 'yakumono', 'push', 'reels', 'blackout'].forEach(k => { $(k).hidden = true; });
    $('shoots').textContent = '';
    $('banner').classList.remove('seven', 'rb');
}
async function tenhouShow(pull, at) {
    const ts = S.timeScale;
    S.timeScale = 1;
    S.tremble = 0;
    const order = pull.order;
    const ids = order.slice(0, 13).sort((x, y) => kindOf(x) - kindOf(y) || (isRed(x) ? -1 : 0)).concat([order[13]]);
    const e = pull.info.eval;
    // 1) めくれた瞬間：画面がまっ白 → 「ドーン」。揺れ・輪・粒・光の筋・虹の柱
    const hEl = $('hint');
    hEl.style.transition = 'none';
    hint('');
    requestAnimationFrame(() => { hEl.style.transition = ''; });
    flash(1, 1100);
    boom();
    if (!muted && navigator.vibrate) { try { navigator.vibrate([70, 50, 220]); } catch (err) { /* なにもしない */ } }
    shake(2.2, 900);
    ring(at, '#ffffff');
    ring(at, '#ff9be0', 140);
    burst(at, 260, 5, {speed: 9, size: 0.34, life: 1900, g: 2.5});
    S.diceRank = 5;
    aura(5, 0.7);
    S.pillars = 5;
    $('rays').classList.add('on');
    // 「ツモ」の文字が大きく押される
    const co = $('callout');
    co.hidden = false;
    co.textContent = 'ツモ';
    co.style.animation = 'none';
    void co.offsetWidth;
    co.style.animation = '';
    await wait(760);
    co.hidden = true;
    // 2) 14枚がそろって画面の真ん中へ（縦長。横長は手元のまま）。最後の1枚は右端へ「カーン」
    whoosh(0.3, true);
    kaan();
    ids.forEach(id => V.tiles[id].glow.copy(new THREE.Color('#ffd9f2').multiplyScalar(0.25)));
    await Promise.all(ids.map((id, i) => { const s = showAt(i); return tileTo(id, s.p, s.q, i === 13 ? 420 : 480, {arc: i === 13 ? 0.5 : 0.8, delay: i === 13 ? 120 : i * 18}); }));
    shake(0.8, 250);
    await wait(120);
    // 3) 左から順に跳ねる（音が1つずつ上がる）。跳ねた牌から虹色に光る
    const scale = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96, 98, 100, 103];
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    for (let i = 0; i < 14; i++) {
        const id = ids[i], to = showAt(i);
        bell(NOTE(scale[i]), 0, 0.05, 0.8);
        click(0.16, 2600);
        V.tiles[id].glow.copy(hueColor(clock(), i / 14)).multiplyScalar(0.3);
        // 縦長は2段なので、下の段が上の段にかぶらない高さまで（横長は1段なので高く）
        tileTo(id, to.p.clone().addScaledVector(up, W > H ? 0.75 : 0.4), to.q, 100, {s: 1.15}).then(() => tileTo(id, to.p, to.q, 130, {}));
        await wait(52);
    }
    await wait(260);
    S.showcase = {ids};
    // 4) 「天和」が落ちてくる。ファンファーレ・紙吹雪・花火（スキップのボタンは文字と重なるので消す）
    setSkip(false);
    const isNew = pull.isNew.includes('tier:rainbow') || pull.isNew.some(k => /^(yk|ty):/.test(k));
    banner('rainbow', '天和', '', false, false);
    $('banner').classList.add('tenhou');
    const tg = $('banner').querySelector('.tglow');
    tg.textContent = '天和';
    tg.hidden = false;
    $('result').classList.toggle('low', W <= H);
    const sub = $('banner').querySelector('.sub');
    sub.textContent = '';
    tenhouFanfare();
    aura(5, 0.3);
    shake(1.4, 600);
    flash(0.6, 500);
    confetti(S.skip ? 40 : 80);
    setTimeout(() => { if (S.showcase) confetti(70); }, 180);
    const mid = showAt(6).p;
    burst(mid, 200, 5, {speed: 8, size: 0.32, life: 1800, g: 2});
    let fw = 0;
    S.fwTimer = setInterval(() => { if (!S.skip) firework(fw++ < 5); if (fw % 6 === 0) confetti(30); }, 650);
    await wait(650);
    // 5) 役満の札 → 点数が 0 から数え上がる → 「ジャン」
    const lb = document.createElement('div');
    lb.className = 'lb pop';
    lb.textContent = e.label;
    const row = document.createElement('div');
    row.className = 'lbrow';
    row.appendChild(lb);
    sub.appendChild(row);
    bell(NOTE(91), 0, 0.06);
    await wait(380);
    const pt = document.createElement('div');
    pt.className = 'pt';
    pt.innerHTML = '<span>0</span><small>点</small>';
    sub.appendChild(pt);
    const num = pt.querySelector('span');
    await new Promise(res => {
        const t0 = clock(), dur = S.skip ? 0 : 1150;
        let lastTick = 0;
        const step = () => {
            const k = S.skip || dur === 0 ? 1 : Math.min(1, (clock() - t0) / dur);
            num.textContent = (Math.floor(e.total * (1 - Math.pow(1 - k, 2)) / 100) * 100).toLocaleString('ja-JP');
            if (k < 1 && clock() - lastTick > 55) { lastTick = clock(); countTick(); }
            if (k < 1) requestAnimationFrame(step); else { num.textContent = e.total.toLocaleString('ja-JP'); res(); }
        };
        step();
    });
    jan();
    shake(1, 400);
    pt.classList.add('pop');
    burst(mid, 120, 5, {speed: 6, size: 0.3, life: 1400, g: 2});
    await wait(420);
    // 6) 重なった役満の名前・手の役と、めずらしさ
    if (e.yakuman.length > 1) {
        const yn = document.createElement('div');
        yn.className = 'ty pop';
        yn.textContent = e.yakuman.map(y => y.name).join(' ＋ ');
        sub.appendChild(yn);
        await wait(260);
    }
    if (pull.info.yaku && pull.info.yaku.length) {
        const ty = document.createElement('div');
        ty.className = 'ty pop';
        ty.textContent = '手の役：' + pull.info.yaku.join('・');
        sub.appendChild(ty);
        await wait(260);
    }
    const rr = document.createElement('div');
    rr.className = 'rr pop';
    rr.textContent = '約33万局に1回　通算 ' + pull.no.toLocaleString('ja-JP') + '局目・天和は' + (rec.dex['tier:rainbow'] || 1) + '回目';
    sub.appendChild(rr);
    // 初めてなら「NEW」は役満の札の横に（下に出すと横長でボタンと重なる）
    if (isNew) { const nw = document.createElement('span'); nw.className = 'nw pop'; nw.textContent = 'NEW'; row.appendChild(nw); sparkle(); }
    await wait(700);
    // 10局・100局・1000局の途中なら、見終わるまで次へ進まない
    if (S.ten) { await tapOnce('タップで つづける'); hint(''); setSkip(true); }
    S.timeScale = ts;
}

// ---------- 七星無靠の演出（約7,330万局に1回。いちばん特別なので、パチンコの激アツ演出を全部のせる）
// サイコロが止まる → プチュン（暗転）→ 流れ星7つ → サイコロの光がステップアップで虹 → 北斗七星（字牌がめくれるたびに星が灯る）
// → 最後の1枚の前に「激アツ」「超激アツ」→ 星の役物が落ちてくる → 「押せ！」7回連打 → 数字が 7・7・7 でそろう
// → しぼる → 星が字牌へ飛ぶ → 14枚が輪になって全回転 → 「七・星・無・靠」を1文字ずつ叩きつけ → 電飾・紙吹雪・花火 → 点数
// 演出が変えるのは見せ方だけ。出る割合（約7,330万局に1回）は変わらない
const isSeven = p => !!p && p.tier === 'local' && p.local === '七星無靠';
const HONOR_CH = ['東', '南', '西', '北', '白', '發', '中'];
// 北斗七星の形（枠の幅・高さに対する位置）。字牌の 東南西北白發中 を1つずつ割り当てる
const DIPPER = [[0.05, 0.18], [0.09, 0.8], [0.35, 0.94], [0.39, 0.42], [0.58, 0.3], [0.76, 0.18], [0.95, 0.48]];
const DIPPER_LINES = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]];
(function buildDipper() {
    const box = $('dipper'), svg = box.querySelector('svg');
    DIPPER_LINES.forEach(([a, b]) => {
        const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        l.setAttribute('x1', DIPPER[a][0] * 100);
        l.setAttribute('y1', DIPPER[a][1] * 100);
        l.setAttribute('x2', DIPPER[b][0] * 100);
        l.setAttribute('y2', DIPPER[b][1] * 100);
        l.dataset.a = a;
        l.dataset.b = b;
        svg.appendChild(l);
    });
    DIPPER.forEach(([x, y], i) => {
        const s = document.createElement('b');
        s.style.left = x * 100 + '%';
        s.style.top = y * 100 + '%';
        s.innerHTML = '<s>★</s><em>' + HONOR_CH[i] + '</em>';
        box.appendChild(s);
    });
})();
function vib(p) { if (!muted && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* なにもしない */ } } }
// パチンコの確定音のような「キュイン」（細かく震えながら駆け上がる）
function kyuin(n = 1, at = 0, vol = 0.05) {
    const ac = audio();
    if (!ac) return;
    for (let i = 0; i < n; i++) {
        const t = ac.currentTime + at + i * 0.21, o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(), g = ac.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(700, t);
        o.frequency.exponentialRampToValueAtTime(2700, t + 0.13);
        lfo.frequency.value = 30;
        lg.gain.value = 110;
        lfo.connect(lg).connect(o.frequency);
        f.type = 'lowpass';
        f.frequency.value = 5200;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
        g.gain.setValueAtTime(vol, t + 0.15);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(f).connect(g);
        toBus(g, 0.25);
        o.start(t);
        o.stop(t + 0.22);
        lfo.start(t);
        lfo.stop(t + 0.22);
    }
}
// テレビを消したときの「プチュン」
function puchunSnd() {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(2400, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.09);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(master(ac));
    o.start(t);
    o.stop(t + 0.14);
    click(0.25, 1200);
}
// 役物が落ちてきた「ガシャーン」
function gashan(vol = 1) {
    boom(0.55 * vol);
    noiseHit(0, 0.7, 0.22 * vol, 'highpass', 2600, 0.7);
    [96, 101, 105].forEach((n, i) => bell(NOTE(n), i * 0.012, 0.04 * vol, 0.7));
    timpani(0, 49, 0.32 * vol);
}
const piro = () => { tone(NOTE(88), 0, 0.07, 0.05, 'square'); tone(NOTE(93), 0.09, 0.07, 0.05, 'square'); };
const reelTick = () => click(0.07, 3200);
const reelStop = () => { timpani(0, 98, 0.32); click(0.3, 1500); };
const buzz = () => tone(NOTE(43), 0, 0.35, 0.07, 'sawtooth');
function sevenFanfare() {
    tenhouFanfare(2);
    // もう一段：3連の呼び込みから、さらに上の大きな和音と鉄琴の滝
    [[74, 3.7], [79, 3.82], [83, 3.94]].forEach(([n, at]) => brass(NOTE(n), at, 0.1, 0.07));
    chord([52, 64, 68, 71, 76], 4.06, 2.4, 0.04);
    brass(NOTE(88), 4.06, 2.4, 0.07);
    timpani(4.06, 82, 0.6);
    noiseHit(4.06, 2.6, 0.26, 'highpass', 3200, 0.9);
    kyuin(3, 4.06, 0.035);
    [88, 90, 92, 95, 97, 100, 102, 104, 107, 109, 112].forEach((n, i) => bell(NOTE(n), 4.12 + i * 0.06, 0.04));
}
// 画面の点に衝撃の輪
function ringXY(x, y, color, delay = 0) {
    if (S.skip) return;
    const d = document.createElement('div');
    d.className = 'ring';
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    d.style.borderColor = color;
    d.style.boxShadow = '0 0 24px ' + color + ', inset 0 0 24px ' + color;
    RINGS.appendChild(d);
    d.animate([{transform: 'translate(-50%, -50%) scale(.2)', opacity: 1}, {transform: 'translate(-50%, -50%) scale(16)', opacity: 0}], {duration: 800, delay, easing: 'cubic-bezier(.1, .7, .3, 1)', fill: 'both'}).onfinish = () => d.remove();
}
// 光の粒（または星）が画面の上を飛ぶ
function spark(x0, y0, x1, y1, ms, star) {
    const s = document.createElement('i');
    s.className = star ? 'spark big' : 'spark';
    if (star) s.textContent = '★';
    $('shoots').appendChild(s);
    const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * 80, my = Math.min(y0, y1) - 50;
    const a = s.animate([{transform: `translate(${x0}px, ${y0}px) scale(.6)`}, {transform: `translate(${mx}px, ${my}px) scale(1.25)`, offset: 0.5}, {transform: `translate(${x1}px, ${y1}px) scale(1)`}],
        {duration: ms, easing: 'ease-in-out', fill: 'both'});
    return new Promise(res => { a.onfinish = () => { s.remove(); res(); }; });
}
// 流れ星（群予告）
function shootingStars() {
    const box = $('shoots');
    for (let i = 0; i < 7; i++) {
        const s = document.createElement('i');
        s.className = 'shoot';
        box.appendChild(s);
        const y0 = (-0.05 + Math.random() * 0.45) * H, len = Math.hypot(W, H) * 1.15, ang = 0.42 + Math.random() * 0.28;
        const x0 = W + 60, dx = -Math.cos(ang) * len, dy = Math.sin(ang) * len, rot = Math.atan2(dy, dx) * 180 / Math.PI;
        s.animate([{transform: `translate(${x0}px, ${y0}px) rotate(${rot}deg)`, opacity: 0}, {opacity: 1, offset: 0.08}, {transform: `translate(${x0 + dx}px, ${y0 + dy}px) rotate(${rot}deg)`, opacity: 1}],
            {duration: 720, delay: i * 115, easing: 'cubic-bezier(.3, .1, .7, 1)', fill: 'both'}).onfinish = () => s.remove();
        setTimeout(() => { whoosh(0.06, false); bell(NOTE(91 + i), 0, 0.022, 0.6); }, i * 115);
    }
}
function showDipper() {
    const box = $('dipper');
    box.classList.remove('full', 'faint');
    box.querySelectorAll('b').forEach(b => { b.classList.remove('on', 'gone'); delete b.dataset.go; });
    box.querySelectorAll('line').forEach(l => l.classList.remove('on'));
    box.hidden = false;
    box.animate([{opacity: 0, transform: 'scale(.8)'}, {opacity: 1, transform: 'scale(1)'}], {duration: 400, easing: 'ease-out'});
}
// 字牌がめくれたら、その字の星へ光が飛んで灯る（7つそろうと北斗七星が瞬く）
function lightHonors(ids, fast) {
    const box = $('dipper');
    if (box.hidden) return 0;
    const stars = box.querySelectorAll('b');
    let n = 0;
    ids.forEach(id => {
        const k = kindOf(id) - 27;
        if (k < 0 || stars[k].dataset.go) return;
        stars[k].dataset.go = '1';
        setTimeout(() => {
            const [x0, y0] = scr(V.tiles[id].p), r = rectIn(stars[k]);
            spark(x0, y0, r.left + r.width / 2, r.top + r.height * 0.35, 300).then(() => {
                if (box.hidden) return;
                stars[k].classList.add('on');
                const lit = box.querySelectorAll('b.on').length;
                bell(NOTE([84, 86, 88, 91, 93, 96, 98][lit - 1]), 0, 0.055, 1.1);
                kyuin(1, 0, 0.02);
                box.querySelectorAll('line').forEach(l => l.classList.toggle('on', stars[l.dataset.a].classList.contains('on') && stars[l.dataset.b].classList.contains('on')));
                if (lit === 7) { box.classList.add('full'); kyuin(3, 0.1, 0.04); flash(0.3, 300); }
            });
        }, n++ * (fast ? 140 : 230));
    });
    return n;
}
// サイコロが止まった直後：プチュン → 流れ星 → ステップアップ → 北斗七星
async function sevenOpening() {
    const ts = S.timeScale;
    S.timeScale = 1;
    S.skip = false;
    S.seven = true;
    setSkip(false);
    hint('');
    const bo = $('blackout');
    bo.hidden = false;
    bo.classList.remove('off');
    void bo.offsetWidth;
    bo.classList.add('off');
    puchunSnd();
    vib(40);
    await wait(1500);
    bo.hidden = true;
    flash(0.95, 600);
    kyuin(2, 0, 0.045);
    shootingStars();
    await wait(1050);
    const su = $('stepup');
    for (let r = 1; r <= 5; r++) {
        S.diceRank = r;
        aura(r, 0.65);
        chime(r);
        su.hidden = false;
        su.textContent = 'ステップ' + r;
        su.style.setProperty('--c', TIERS[BY_RANK[r]].color);
        su.classList.toggle('rb', r === 5);
        su.style.animation = 'none';
        void su.offsetWidth;
        su.style.animation = '';
        if (r === 5) { flash(0.5, 400); kyuin(1, 0.05, 0.05); shake(0.8, 300); }
        await wait(r === 5 ? 800 : 420);
    }
    su.hidden = true;
    showDipper();
    await wait(300);
    S.timeScale = ts;
}
// 激アツのカットイン（帯が横から入り、文字を叩きつける）
async function cutin(text, kind) {
    const c = $('cutin'), band = c.querySelector('.band'), tx = c.querySelector('.tx');
    c.hidden = false;
    c.className = kind;
    tx.textContent = text;
    band.animate([{transform: 'translateX(110%) skewY(-7deg)'}, {transform: 'translateX(0) skewY(-7deg)'}], {duration: 180, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'both'});
    tx.animate([{transform: 'scale(3)', opacity: 0}, {transform: 'scale(.92)', opacity: 1, offset: 0.6}, {transform: 'scale(1)', opacity: 1}], {duration: 360, delay: 120, easing: 'ease-out', fill: 'both'});
    whoosh(0.25, true);
    await wait(170);
    if (kind === 'red') { gashan(0.7); shake(1.4, 500); vib(60); }
    else { gashan(0.85); kyuin(2, 0.05, 0.045); chord([60, 64, 67, 72], 0.05, 0.5, 0.04); shake(2, 700); flash(0.4, 300); vib([60, 40, 120]); }
    await wait(kind === 'red' ? 900 : 1150);
    band.animate([{transform: 'translateX(0) skewY(-7deg)'}, {transform: 'translateX(-110%) skewY(-7deg)'}], {duration: 180, easing: 'ease-in', fill: 'both'});
    await wait(190);
    c.hidden = true;
}
// 星の役物が上から落ちてくる
async function dropYakumono() {
    const y = $('yakumono');
    y.getAnimations().forEach(a => a.cancel());
    y.classList.remove('spin');
    y.hidden = false;
    whoosh(0.3, false);
    y.animate([{transform: 'translateY(-130vh) rotate(-20deg)', easing: 'cubic-bezier(.5, 0, .9, .5)'}, {transform: 'translateY(0) rotate(0deg)', offset: 0.55, easing: 'ease-out'},
        {transform: 'translateY(-7vh) rotate(4deg)', offset: 0.75, easing: 'ease-in'}, {transform: 'translateY(0) rotate(0deg)'}], {duration: 700, fill: 'both'});
    await wait(385);
    gashan(0.9);
    shake(2.4, 800);
    flash(0.55, 400);
    vib([90, 50, 90]);
    const r = rectIn(y);
    ringXY(r.left + r.width / 2, r.top + r.height / 2, '#ffd84d');
    await wait(700);
    y.classList.add('spin');
}
// 「押せ！」：7回連打で弾ける（押さなくても7秒で自動で進む）
function pushButton() {
    return new Promise(res => {
        const p = $('push'), pb = p.querySelector('.pb'), pl = p.querySelector('.pl'), cells = [...p.querySelectorAll('.gauge i')];
        pb.getAnimations().forEach(a => a.cancel());
        cells.forEach(c => c.classList.remove('on'));
        pl.textContent = '7回 押せ！';
        p.hidden = false;
        let n = 0, done = false, auto = null;
        piro();
        const piroT = setInterval(() => { if (!n) piro(); }, 700);
        const autoT = setTimeout(() => { auto = setInterval(hit, 110); }, S.auto ? 300 : 7000);
        function hit() {
            if (done) return;
            n++;
            cells[n - 1].classList.add('on');
            pb.classList.remove('hit');
            void pb.offsetWidth;
            pb.classList.add('hit');
            tone(NOTE(72 + n * 2), 0, 0.12, 0.08, 'square');
            click(0.3, 1800);
            shake(0.25 + n * 0.08, 150);
            pl.textContent = n < 7 ? '連打！ あと' + (7 - n) + '回' : '';
            if (n === 7) finish();
        }
        async function finish() {
            done = true;
            S.push = null;
            clearInterval(piroT);
            clearTimeout(autoT);
            if (auto) clearInterval(auto);
            p.onpointerdown = null;
            flash(1, 700);
            boom(0.75);
            kyuin(3, 0.05, 0.05);
            shake(2.4, 900);
            vib([80, 40, 200]);
            const r = rectIn(pb);
            ringXY(r.left + r.width / 2, r.top + r.height / 2, '#ffffff');
            ringXY(r.left + r.width / 2, r.top + r.height / 2, '#ffd84d', 120);
            pb.animate([{transform: 'scale(1)', opacity: 1}, {transform: 'scale(2.4)', opacity: 0}], {duration: 380, fill: 'both'});
            $('yakumono').animate([{transform: 'scale(1)', opacity: 1}, {transform: 'scale(1.8)', opacity: 0}], {duration: 450, fill: 'forwards'});
            await wait(650);
            p.hidden = true;
            $('yakumono').hidden = true;
            res();
        }
        p.onpointerdown = e => { e.stopPropagation(); e.preventDefault(); audio(); hit(); };
        S.push = {hit};
    });
}
// 数字が 7・7 でリーチ → 3つめは 7 を通りすぎて 8 → 戻って 7・7・7
async function reels777() {
    const R = $('reels'), rl = [...R.querySelectorAll('.rl')], rch = R.querySelector('.rch');
    R.classList.remove('win');
    rch.classList.remove('on');
    const val = [1, 4, 8], spinning = [true, true, true];
    rl.forEach((e, i) => { e.textContent = val[i]; e.classList.add('spin'); e.classList.remove('stop'); });
    R.hidden = false;
    const timer = setInterval(() => {
        for (let i = 0; i < 3; i++) if (spinning[i]) { val[i] = val[i] % 9 + 1; rl[i].textContent = val[i]; }
        if (spinning.some(Boolean)) reelTick();
    }, 60);
    const stopAt = (i, v) => { spinning[i] = false; rl[i].textContent = v; rl[i].classList.remove('spin'); rl[i].classList.add('stop'); reelStop(); shake(0.5, 160); };
    await wait(1100);
    stopAt(0, 7);
    await wait(650);
    stopAt(1, 7);
    rch.classList.add('on');
    chord([60, 63, 67, 70], 0, 0.22, 0.045);
    chord([62, 65, 69, 72], 0.26, 0.4, 0.045);
    kyuin(1, 0.05, 0.035);
    await wait(800);
    spinning[2] = false;
    rl[2].classList.remove('spin');
    let v = 3;
    for (const ms of [130, 170, 230, 320, 460]) {
        v = v % 9 + 1;
        rl[2].textContent = v;
        click(0.12, 2600);
        await wait(ms);
    }
    buzz();
    await wait(600);
    rl[2].textContent = 7;
    rl[2].classList.remove('stop');
    void rl[2].offsetWidth;
    rl[2].classList.add('stop');
    clearInterval(timer);
    gashan(0.8);
    shake(1.8, 600);
    await wait(260);
    rch.classList.remove('on');
    R.classList.add('win');
    kyuin(4, 0, 0.05);
    jan();
    flash(0.6, 500);
    confetti(40);
    vib([60, 40, 60, 40, 200]);
    await wait(1500);
    R.hidden = true;
}
// 最後の1枚の前：激アツ → 超激アツ → 役物 → 押せ！ → 7・7・7
async function sevenHype(pull) {
    const ts = S.timeScale;
    S.timeScale = 1;
    S.skip = false;
    setSkip(false);
    hint('');
    const lit = lightHonors(pull.order.slice(0, 13), true);
    await wait(lit ? lit * 140 + 650 : 450);
    $('dim').classList.add('on');
    $('dipper').classList.add('faint');
    await cutin('激アツ', 'red');
    await cutin('超激アツ', 'gold');
    await dropYakumono();
    await pushButton();
    await reels777();
    $('dim').classList.remove('on');
    $('dipper').classList.remove('faint');
    S.timeScale = ts;
}
// 7つの星が、それぞれの字牌へ飛んで灯す
async function starsToTiles(pull) {
    const stars = [...$('dipper').querySelectorAll('b')], scale = [79, 81, 84, 86, 88, 91, 96];
    for (let k = 0; k < 7; k++) {
        const id = pull.order.find(x => kindOf(x) === 27 + k);
        if (id === undefined) continue;
        const r = rectIn(stars[k]), t = V.tiles[id], [x1, y1] = scr(t.p);
        stars[k].classList.add('gone');
        spark(r.left + r.width / 2, r.top + r.height * 0.35, x1, y1, 300, true).then(() => {
            t.glow.set('#ffd84d').multiplyScalar(0.45);
            bell(NOTE(scale[k]), 0, 0.06, 1.2);
            click(0.2, 2600);
            burst(t.p, 40, 4, {speed: 4, size: 0.26, life: 900});
        });
        await wait(170);
    }
    await wait(500);
}
// 14枚が輪になって全回転してから、真ん中に並ぶ
function carousel(ids) {
    return new Promise(res => {
        const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
        const R = 2.5, d = (2 * R + T3.h * 1.4) / (2 * tanH * Math.min(1, cam.aspect));
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
        const c = cam.position.clone().addScaledVector(fwd, d), n = ids.length;
        const pos = (i, a) => { const th = a + i * 2 * Math.PI / n + Math.PI / 2; return c.clone().addScaledVector(right, R * Math.cos(th)).addScaledVector(up, R * Math.sin(th)); };
        whoosh(0.35, true);
        Promise.all(ids.map((id, i) => tileTo(id, pos(i, 0), camFace(), 420, {arc: 0.6, delay: i * 20}))).then(() => {
            S.carousel = true;
            const t0 = clock(), dur = 2300, turns = 2;
            let lastStep = -1;
            const step = () => {
                if (!S.carousel) { res(); return; }
                const k = Math.min(1, (clock() - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, a = -e * turns * 2 * Math.PI;
                ids.forEach((id, i) => { tileSet(id, pos(i, a), camFace()); V.tiles[id].glow.copy(hueColor(clock(), i / n)).multiplyScalar(0.3); });
                const s = Math.floor(e * turns * n);
                if (s !== lastStep) { lastStep = s; if (s % 2 === 0) tone(NOTE(72 + (s % 26)), 0, 0.05, 0.035, 'square'); }
                if (k < 1) { requestAnimationFrame(step); return; }
                S.carousel = false;
                kaan();
                shake(1, 300);
                Promise.all(ids.map((id, i) => { const s2 = showAt(i); return tileTo(id, s2.p, s2.q, 460, {arc: 0.5, delay: i * 25}); })).then(res);
            };
            step();
        });
    });
}
// めくれたあと：白・ドーン2回 → 星が字牌へ → 全回転 → 七・星・無・靠 → 札・点数・めずらしさ
async function sevenShow(pull, at) {
    const ts = S.timeScale;
    S.timeScale = 1;
    S.tremble = 0;
    setSkip(false);
    const order = pull.order;
    const ids = order.slice(0, 13).sort((x, y) => kindOf(x) - kindOf(y) || (isRed(x) ? -1 : 0)).concat([order[13]]);
    const hEl = $('hint');
    hEl.style.transition = 'none';
    hint('');
    requestAnimationFrame(() => { hEl.style.transition = ''; });
    flash(1, 1500);
    boom(0.85);
    setTimeout(() => boom(0.6), 280);
    vib([100, 60, 100, 60, 320]);
    shake(2.8, 1300);
    ['#ffffff', '#ffd84d', '#7af0ff', '#ff6ad5'].forEach((c, i) => ring(at, c, i * 140));
    burst(at, 320, 5, {speed: 10, size: 0.36, life: 2000, g: 2.5});
    S.diceRank = 5;
    aura(5, 0.8);
    S.pillars = 5;
    $('rays').classList.add('on');
    $('frame').classList.add('on');
    kyuin(4, 0.1, 0.05);
    lightHonors([order[13]], true);
    await wait(1150);
    await starsToTiles(pull);
    $('dipper').hidden = true;
    // 縦長の2段の位置：上の文字（七星無靠・札・点数・説明・めずらしさ 約165px）の下にそろえる
    S.showText = LOW ? H * 0.09 + H * 0.13 * 1.05 + 118 : H * 0.09 + Math.min(W * 0.21, 128, H * 0.17) * 1.05 + 165;
    await carousel(ids);
    S.showcase = {ids};
    const b = $('banner'), tier = b.querySelector('.tier'), sub = b.querySelector('.sub'), tg = b.querySelector('.tglow');
    b.className = 'seven';
    b.style.setProperty('--c', TIERS.local.color);
    tier.textContent = '';
    sub.textContent = '';
    b.querySelector('.new').hidden = true;
    tg.hidden = true;
    tg.textContent = '七星無靠';
    b.hidden = false;
    $('result').classList.toggle('low', W <= H);
    for (const ch of '七星無靠') {
        const s = document.createElement('span');
        s.textContent = ch;
        tier.appendChild(s);
        boom(0.55);
        shake(1.3, 380);
        flash(0.35, 260);
        vib(50);
        await wait(380);
    }
    b.classList.add('rb');
    tg.hidden = false;
    sevenFanfare();
    shake(1.6, 700);
    flash(0.7, 600);
    confetti(100);
    setTimeout(() => { if (S.showcase) confetti(90); }, 200);
    const mid = showAt(6).p;
    burst(mid, 240, 5, {speed: 8, size: 0.34, life: 1900, g: 2});
    let fw = 0;
    S.fwTimer = setInterval(() => { firework(fw++ < 8); if (fw % 2 === 0) firework(false); if (fw % 5 === 0) confetti(30); }, 450);
    await wait(750);
    const isNew = pull.isNew.includes('lk:七星無靠');
    const lb = document.createElement('div');
    lb.className = 'lb pop';
    lb.textContent = 'ローカル役満';
    const row = document.createElement('div');
    row.className = 'lbrow';
    row.appendChild(lb);
    sub.appendChild(row);
    bell(NOTE(91), 0, 0.06);
    await wait(380);
    const pt = document.createElement('div');
    pt.className = 'pt';
    pt.innerHTML = '<span>0</span><small>点</small>';
    sub.appendChild(pt);
    const num = pt.querySelector('span');
    await new Promise(res => {
        const t0 = clock(), dur = 1300;
        let lastTick = 0;
        const step = () => {
            const k = Math.min(1, (clock() - t0) / dur);
            num.textContent = (Math.floor(48000 * (1 - Math.pow(1 - k, 2)) / 100) * 100).toLocaleString('ja-JP');
            if (k < 1 && clock() - lastTick > 55) { lastTick = clock(); countTick(); }
            if (k < 1) requestAnimationFrame(step); else { num.textContent = '48,000'; res(); }
        };
        step();
    });
    jan();
    shake(1, 400);
    pt.classList.add('pop');
    burst(mid, 120, 5, {speed: 6, size: 0.3, life: 1400, g: 2});
    await wait(420);
    const ds = document.createElement('div');
    ds.className = 'ty pop';
    ds.textContent = LOCAL['七星無靠'].desc;
    sub.appendChild(ds);
    await wait(260);
    const rr = document.createElement('div');
    rr.className = 'rr pop';
    rr.textContent = '約7,330万局に1回　通算 ' + pull.no.toLocaleString('ja-JP') + '局目';
    sub.appendChild(rr);
    if (isNew) { const nw = document.createElement('span'); nw.className = 'nw pop'; nw.textContent = 'NEW'; row.appendChild(nw); sparkle(); }
    await wait(700);
    if (S.ten) { await tapOnce('タップで つづける'); hint(''); setSkip(true); }
    S.seven = false;
    S.timeScale = ts;
}

// ---------- 1回
async function pullOne() {
    if (S.busy) return;
    S.busy = true;
    W100.tell('start');
    const year = newYear();
    if (year) rec.newYear = year;
    S.skip = false;
    S.timeScale = 1;
    $('home').hidden = true;
    $('result').hidden = true;
    endTenhou();
    hideBanner();
    aura(null);
    S.pillars = 0;
    audio();
    setSkip(true);
    // 山をまぜて積み、サイコロの目の所から親の14枚を取る（形を選んだり作ったりはしない）
    const wall = shuffleWall();
    layWall(wall);
    S.diceRank = null;
    const sum = await rollDice();
    forceInto(wall, sum);
    // 伏せたままの山の中で入れかえるので、置き直しても見た目は変わらない
    const moved = tenpaiFirst(wall, sum);
    if (FORCE_USED() || moved) layWall(wall);
    const pull = makePull(dealFrom(wall, sum));
    pull.year = year;
    S.cur = pull;
    if (isSeven(pull)) await sevenOpening();
    else {
        S.diceRank = pull.pre;
        aura(pull.pre, 0.5);
        if (pull.pre >= 2) chime(pull.pre - 1);
        await wait(pull.pre >= 4 ? 700 : 350);
    }
    await dealAndReveal(pull, {});
    // 上の「通算」「最高」は、めくり終わってから変える（先に変えると結果がばれる）
    updateHud();
    setSkip(false);
    S.skip = false;
    $('result').hidden = false;
    W100.tell('end');
    S.mode = 'result';
    S.busy = false;
}
// ---------- 10回・100回（まとめて配るだけ。保証はない）
// 100回のときは、一向聴以上・六向聴・九種九牌だけ10回と同じ見せ方で止め、ほかはさっと流す
const notable = p => TIERS[p.tier].rank >= 3 || p.tier === 'black' || p.info.kyuushu;
async function pullMany(n) {
    if (S.busy) return;
    S.busy = true;
    W100.tell('start');
    if (newYear()) rec.newYear = newYear(); // まとめて引いたら、初配牌はその中の1局目だったことになる
    S.ten = true;
    S.skip = false;
    S.lastN = n;
    $('home').hidden = true;
    $('result').hidden = true;
    $('summary').hidden = true;
    endTenhou();
    hideBanner();
    aura(null);
    S.pillars = 0;
    audio();
    setSkip(true);
    // 1回目は見えているサイコロの目、2回目からは毎回まぜ直した山と、振り直した目（見せない）で取る
    const w0 = shuffleWall();
    layWall(w0);
    S.diceRank = null;
    const sum0 = await rollDice();
    const pulls = [];
    let moved0 = false;
    for (let i = 0; i < n; i++) {
        const wall = i ? shuffleWall() : w0;
        const sum = i ? 2 + Math.floor(rnd() * 6) + Math.floor(rnd() * 6) : sum0;
        forceInto(wall, sum);
        if (tenpaiFirst(wall, sum) && !i) moved0 = true;
        pulls.push(Object.assign(makePull(dealFrom(wall, sum)), {wall}));
    }
    if (FORCE_USED() || moved0) layWall(w0);
    const best = Math.max(...pulls.map(p => p.pre));
    S.diceRank = best;
    aura(best, 0.5);
    if (best >= 2) chime(best - 1);
    await wait(best >= 4 ? 700 : 400);
    const prog = $('prog');
    prog.hidden = false;
    // 1000局：聴牌より下は1局ずつ見せず、表のままの手を毎こま入れかえて流す（約8秒）。聴牌・天和・ローカル役満だけ止める
    const ticker = n >= 1000;
    const per = Math.max(1, Math.ceil(n / 480));
    for (let i = 0; i < n; i++) {
        const p = pulls[i];
        prog.textContent = (i + 1) + ' / ' + n;
        // スキップしている時は、聴牌・天和・ローカル役満のほかは何も描かずに数えるだけ
        if (S.skip && TIERS[p.tier].rank < 4) continue;
        if (ticker && TIERS[p.tier].rank < 4) {
            if (i % per === 0) { S.cur = p; endTenhou(); hideBanner(); S.pillars = 0; snapPull(p); await nextFrame(); }
            continue;
        }
        const skipping = S.skip;
        S.cur = p;
        endTenhou();
        hideBanner();
        S.pillars = 0;
        if (i) layWall(p.wall);
        S.diceRank = Math.min(best, Math.max(1, p.pre));
        if (isSeven(p)) { prog.hidden = true; await sevenOpening(); prog.hidden = false; }
        const flash = n > 10 && !notable(p);
        S.timeScale = flash ? 1 : 0.55;
        await dealAndReveal(p, {quick: true, flash});
        S.timeScale = 1;
        if (flash) await wait(40);
        else await wait(TIERS[p.tier].rank >= 4 ? 500 : 300);
        // 金・虹で止まったあとも、とばしていたならとばし続ける
        if (skipping) S.skip = true;
    }
    prog.hidden = true;
    setSkip(false);
    S.skip = false;
    S.timeScale = 1;
    S.ten = false;
    S.lastPulls = pulls;
    endTenhou();
    updateHud();
    showSummary(pulls);
    W100.tell('end');
    S.busy = false;
}
const pullTen = () => pullMany(10);
const pullHundred = () => pullMany(100);
const pullThousand = () => pullMany(1000);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
// 手を表のまま、並べた形でその場に置く（1000局で流すとき）
function snapPull(p) {
    layWall(p.wall);
    const sorted = p.order.slice(0, 13).sort((x, y) => kindOf(x) - kindOf(y) || (isRed(x) ? -1 : 0)).concat([p.order[13]]);
    sorted.forEach((id, i) => { const to = standAt(i); tileSet(id, to.p, to.q); });
    glowSets(sorted, false);
}
function sumRow(p) {
    const t = resultText(p);
    const row = document.createElement('div');
    row.className = 'row r' + TIERS[p.tier].rank;
    row.style.setProperty('--c', TIERS[p.tier].color);
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.textContent = t.title;
    if (p.isNew.length) { const nw = document.createElement('span'); nw.className = 'nw'; nw.textContent = 'NEW'; nm.appendChild(nw); }
    row.appendChild(nm);
    row.appendChild(handCanvas(p.order));
    return row;
}
function showSummary(pulls) {
    hideBanner();
    aura(null);
    S.pillars = 0;
    const n = pulls.length;
    $('sum-title').textContent = n + '局の結果';
    $('s-ten').textContent = 'もう' + n + '局';
    const list = $('sum-list'), tally = $('sum-tally'), msg = $('sum-msg');
    list.textContent = '';
    tally.textContent = '';
    msg.textContent = '';
    if (n <= 10) {
        tally.hidden = true;
        pulls.forEach(p => list.appendChild(sumRow(p)));
    } else {
        // 形ごとの回数
        tally.hidden = false;
        const cell = (name, color, c) => { const d = document.createElement('div'); d.className = 'tl' + (c ? '' : ' zero'); d.style.setProperty('--c', color); d.innerHTML = '<span></span><b></b>'; d.children[0].textContent = name; d.children[1].textContent = c + '局'; tally.appendChild(d); };
        ['rainbow', 'local', 'gold', 'purple', 'blue', 'white', 'black'].forEach(k => cell(TIERS[k].name, TIERS[k].color, pulls.filter(p => p.tier === k).length));
        cell('九種九牌', '#9ee6c6', pulls.filter(p => p.info.kyuushu).length);
        // 100局：一向聴以上・六向聴・九種九牌の手だけ並べる。なければ、いちばん良かった形を3つ
        // 1000局：一向聴は数が多い（約23局）ので、聴牌以上・六向聴・九種九牌だけ。聴牌以上がなければ、いちばん良かった形を3つ足す
        const big = n >= 1000;
        let show = pulls.filter(big ? p => TIERS[p.tier].rank >= 4 || p.tier === 'black' || p.info.kyuushu : notable);
        if (big ? !show.some(p => TIERS[p.tier].rank >= 4) : !show.length) {
            msg.textContent = (big ? '聴牌' : '一向聴') + 'より良い形は出なかった。いちばん良かった形：';
            const top = pulls.filter(p => !show.includes(p)).sort((a, b) => a.info.sh - b.info.sh).slice(0, 3);
            top.forEach(p => list.appendChild(sumRow(p)));
        }
        show.sort((a, b) => scoreOf(b) - scoreOf(a)).forEach(p => list.appendChild(sumRow(p)));
    }
    $('sum-total').textContent = '通算 ' + rec.pulls.toLocaleString('ja-JP') + '局';
    $('summary').hidden = false;
    $('summary').scrollTop = 0;
}
// 一覧用：14枚を2Dで描いた小さな絵（13枚は理牌、最後の1枚は少し離す）
function handCanvas(order) {
    const tw = 30, th = 41, gap = 6;
    const c = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = (tw * 14 + gap + 2) * dpr;
    c.height = (th * 1.08 + 2) * dpr;
    c.style.width = '100%';
    c.style.maxWidth = (tw * 14 + gap + 2) + 'px';
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    const sorted = order.slice(0, 13).sort((a, b) => kindOf(a) - kindOf(b));
    sorted.concat([order[13]]).forEach((id, i) => drawTile(x, 1 + i * tw + (i === 13 ? gap : 0), 1, tw - 1.5, th, id, {}));
    return c;
}
// ---------- 図鑑と確率
function showDex() {
    const g = $('dex-grid');
    g.textContent = '';
    // [見出し, [[キー, 名前, 色, 出たときの説明, まだのときの説明]...]]
    const sections = [
        ['手の形', [...BY_RANK.slice().reverse().map(k => ['tier:' + k, TIERS[k].name, TIERS[k].color, k === 'rainbow' ? '配った時点で上がり' : k === 'black' ? 'いちばんひどい配牌' : '', 'まだ出ていない']),
            ['kyuushu', '九種九牌', '#9ee6c6', '么九牌が9種類以上', 'まだ出ていない']]],
        ['配った時点でそろうローカル役満', Object.keys(LOCAL).map(n => ['lk:' + n, n, TIERS.local.color, LOCAL[n].short, LOCAL[n].short + '・' + LOCAL[n].odds])],
        ['天和で出た役満', YAKUMAN_DEX.map(n => ['yk:' + n, n, '#ff7ad9', '天和で', '天和で出る役満'])],
        ['天和の手の役（天和をのぞいて見た役）', TENHOU_YAKU.map(n => ['ty:' + n, n, '#ffc9ec', '天和の手で', '天和の手で出る役'])]
    ];
    let got = 0, all = 0;
    sections.forEach(([head, entries]) => {
        const h = document.createElement('div');
        h.className = 'dsec';
        h.textContent = head + '　' + entries.filter(e => rec.dex[e[0]]).length + ' / ' + entries.length;
        g.appendChild(h);
        entries.forEach(([key, name, color, desc, lockDesc]) => {
            const n = rec.dex[key] || 0;
            all++;
            if (n) got++;
            const d = document.createElement('div');
            d.className = 'drow' + (n ? '' : ' lock');
            d.style.setProperty('--c', color);
            d.innerHTML = '<div class="di"><div class="t"></div><div class="d"></div></div>';
            // ローカル役満の名前は、出る前から見せる（あることを知ってもらう）
            d.querySelector('.t').textContent = n || key.startsWith('lk:') ? name : '？？？';
            d.querySelector('.d').textContent = n ? (desc ? desc + '・' : '') + n + '局' : lockDesc;
            // 出た形は、最後に出た手牌の絵
            if (n && rec.hands[key]) d.appendChild(handCanvas(rec.hands[key]));
            g.appendChild(d);
        });
    });
    $('dex-note').textContent = all + '種類のうち ' + got + '種類。通算 ' + rec.pulls.toLocaleString('ja-JP') + '局引いた';
    $('dex').hidden = false;
}
function showRates() {
    const t = $('rates-table');
    t.innerHTML = '<tr><th>色</th><th>形</th><th>出る割合</th></tr>';
    const rows = [['虹', 'rainbow', TIERS.rainbow.name, TIERS.rainbow.odds],
        ...Object.keys(LOCAL).map(n => ['翠', 'local', n, LOCAL[n].odds, 'ローカル役満']),
        ...['gold', 'purple', 'blue', 'white', 'black'].map(k => [{gold: '金', purple: '紫', blue: '青', white: '白', black: '黒'}[k], k, TIERS[k].name, TIERS[k].odds]),
        ['—', 'kyuushu', '九種九牌', '0.32%（約310局に1回）', 'ほかの色と重なって出る']];
    rows.forEach(([cname, k, name, odds, small]) => {
        const r = document.createElement('tr');
        r.style.setProperty('--c', k === 'kyuushu' ? '#9ee6c6' : TIERS[k].color);
        r.innerHTML = '<td></td><td></td><td></td>';
        r.children[0].textContent = cname;
        r.children[1].textContent = name;
        if (small) { const sm = document.createElement('div'); sm.className = 'sm'; sm.textContent = small; r.children[1].appendChild(sm); }
        r.children[2].textContent = odds;
        t.appendChild(r);
    });
    $('rates').hidden = false;
}

// ------------------------------------------------------------ 指の操作
// スキップなどを速く2回タップしても、iPhone で画面が拡大しないようにする。
// 2回目に指を離す処理を止めると拡大は起きない（WebKit はダブルタップ拡大を touchend の結果待ちにしている）。
// ただし止めたタップの「押した」も出なくなるので、指の下の物を自分で押す。指を動かした操作（一覧のスクロールなど）は触らない。
let tapEndAt = -1e9, tapFrom = null;
document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    tapFrom = e.touches.length === 1 ? {x: t.clientX, y: t.clientY} : null;
}, {passive: true});
document.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    const from = tapFrom;
    tapFrom = null;
    if (e.touches.length || e.changedTouches.length !== 1 || !from || Math.hypot(t.clientX - from.x, t.clientY - from.y) > 12) { tapEndAt = -1e9; return; }
    const now = performance.now();
    const quick = now - tapEndAt < 450;
    tapEndAt = now;
    if (!quick || !e.cancelable) return;
    e.preventDefault();
    const el = document.elementFromPoint(t.clientX, t.clientY);
    if (el && !el.closest('input, textarea, select, [contenteditable]')) el.click();
}, {passive: false});
$('touch').addEventListener('pointerdown', e => {
    audio();
    if (S.squeeze) {
        S.squeeze.drag = {y0: e.clientY, x0: e.clientX, th0: S.squeeze.theta, moved: false, t0: clock()};
        try { $('touch').setPointerCapture(e.pointerId); } catch (err) { /* なにもしない */ }
        return;
    }
    if (S.tapRes) { const r = S.tapRes; S.tapRes = null; hint(''); r(); }
});
$('touch').addEventListener('pointermove', e => {
    const sq = S.squeeze;
    if (!sq || !sq.drag) return;
    const dy = sq.drag.y0 - e.clientY;
    if (Math.abs(dy) > 6) sq.drag.moved = true;
    sq.theta = Math.max(0, Math.min(Math.PI, sq.drag.th0 + (dy / (H * 0.3)) * Math.PI));
    squeezePose(sq.id, sq.big, sq.theta);
    if (sq.theta > Math.PI * 0.9) finishSqueeze();
});
function endDrag() {
    const sq = S.squeeze;
    if (!sq || !sq.drag) return;
    const d = sq.drag;
    sq.drag = null;
    // なぞらずにタップしただけなら、自動でゆっくりめくる
    if (!d.moved && clock() - d.t0 < 400) { S.squeeze = null; hint(''); squeezeFrom(sq, 900).then(sq.res); return; }
    if (sq.theta > Math.PI * 0.55) finishSqueeze();
    else squeezeBack(sq);
}
$('touch').addEventListener('pointerup', endDrag);
$('touch').addEventListener('pointercancel', endDrag);
function finishSqueeze() {
    const sq = S.squeeze;
    if (!sq) return;
    S.squeeze = null;
    squeezeFrom(sq, 160).then(sq.res);
}
function squeezeFrom(sq, ms) {
    return new Promise(res => {
        const a = sq.theta, t0 = clock();
        const step = () => {
            const k = Math.min(1, (clock() - t0) / ms);
            squeezePose(sq.id, sq.big, a + (Math.PI - a) * (1 - Math.pow(1 - k, 3)));
            if (k < 1) requestAnimationFrame(step); else res();
        };
        step();
    });
}
function squeezeBack(sq) {
    const a = sq.theta, t0 = clock();
    const step = () => {
        if (sq.drag || S.squeeze !== sq) return;
        const k = Math.min(1, (clock() - t0) / 220);
        sq.theta = a * (1 - k);
        squeezePose(sq.id, sq.big, sq.theta);
        if (k < 1) requestAnimationFrame(step);
    };
    step();
}

// ------------------------------------------------------------ ボタン
const on = (id, fn) => $(id).addEventListener('click', e => { e.stopPropagation(); audio(); fn(); });
on('b-one', pullOne);
on('b-ten', pullTen);
on('r-one', pullOne);
on('r-ten', pullTen);
on('r-back', showHome);
on('s-ten', () => { $('summary').hidden = true; pullMany(S.lastN || 10); });
on('b-hun', pullHundred);
on('r-hun', pullHundred);
on('b-thou', pullThousand);
on('r-thou', pullThousand);
on('s-back', () => { $('summary').hidden = true; showHome(); });
// ---------- シェア：引いた14枚がそのまま画像になる URL を渡す（web100 のサーバー側は HaipaiResult）
const SHARE_TILES = '0123456789abcdefghijklmnopqrstuvwxyzA';
const shareKind = p => p.tier === 'rainbow' ? '7' : p.tier === 'local' ? {十三不塔: '8', 十四不塔: '9', 七星無靠: 'a'}[p.local] : p.tier === 'gold' ? '0' : p.tier === 'black' ? '6' : p.info.kyuushu ? 'b' : String(p.info.sh);
const shareTile = id => SHARE_TILES[isRed(id) ? 34 + (kindOf(id) / 9 | 0) : kindOf(id)];
const shareCode = p => [shareKind(p), p.no, p.order.slice(0, 13).sort((a, b) => kindOf(a) - kindOf(b) || (isRed(a) ? -1 : 0)).concat([p.order[13]]).map(shareTile).join('')].concat(p.year ? [p.year] : []).join('-');
function share(p, text) {
    W100.tell('share');
    const url = W100.url ? W100.url(shareCode(p)) : (document.querySelector('link[rel=canonical]') || location).href.split(/[?#]/)[0];
    window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url), '_blank', 'noopener');
}
on('r-share', () => share(S.cur, (S.cur.year ? S.cur.year + '年の初配牌は' : '配牌ガチャ、通算' + S.cur.no.toLocaleString('ja-JP') + '局目は') + '「' + resultText(S.cur).title + '」でした'));
on('s-share', () => {
    const best = S.lastPulls.slice().sort((a, b) => scoreOf(b) - scoreOf(a) || a.info.sh - b.info.sh)[0];
    share(best, S.lastPulls.length.toLocaleString('ja-JP') + '局引いて、いちばん良かった配牌は「' + resultText(best).title + '」でした');
});
if (W100.record) $('home').querySelector('.catch').innerHTML = '相手の配牌は「<b></b>」でした。<br>配り方は本物と同じ。天和は33万局に1回くらい。';
if (W100.record) $('home').querySelector('.catch b').textContent = W100.record;
on('b-dex', showDex);
on('b-rates', showRates);
on('b-skip', () => {
    S.skip = true;
    if (S.tapRes) { const r = S.tapRes; S.tapRes = null; hint(''); r(); }
    S.timers.forEach(t => t.res());
    S.timers = [];
});
on('b-mute', () => {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* なにもしない */ }
    updateHud();
});
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); b.closest('.modal').hidden = true; }));

// ------------------------------------------------------------ 毎こま
let last = clock();
function frame() {
    const now = clock();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (S.timers.length) {
        const due = S.timers.filter(t => S.skip || now >= t.at);
        if (due.length) { S.timers = S.timers.filter(t => !due.includes(t)); due.forEach(t => t.res()); }
    }
    updateDice(now, dt);
    updateTiles(now);
    updateFx(now, dt);
    // 天和で真ん中に並んだ14枚：虹色に光りながら、左から右へ波打つ
    if (S.showcase) S.showcase.ids.forEach((id, i) => {
        const t = V.tiles[id];
        t.glow.copy(hueColor(now, i / 14)).multiplyScalar(0.28);
        if (t.tw) return;
        const b = showAt(i);
        tileSet(id, b.p.add(new THREE.Vector3(0, Math.sin(now / 260 - i * 0.5) * 0.09, 0).applyQuaternion(cam.quaternion)), b.q);
    });
    // 揺れ（S.shake は一度きり、S.tremble はしぼっている間の小さな震え）
    let off = null;
    if (S.shake && now - S.shake.t0 > S.shake.dur) S.shake = null;
    const amp = (S.shake ? S.shake.amp * Math.pow(1 - (now - S.shake.t0) / S.shake.dur, 2) : 0) + (S.tremble || 0) * 0.35;
    if (amp > 0.001) {
        const m = amp * (V.camD || 20) * 0.011;
        off = new THREE.Vector3((Math.random() - 0.5) * 2 * m, (Math.random() - 0.5) * 2 * m, 0).applyQuaternion(cam.quaternion);
        cam.position.add(off);
        cam.updateMatrixWorld();
    }
    if (FOOT) cam.setViewOffset(W, H, 0, 0, W, H + FOOT);
    renderer.render(scene, cam);
    if (FOOT) cam.clearViewOffset();
    if (off) { cam.position.sub(off); cam.updateMatrixWorld(); }
    requestAnimationFrame(frame);
}
if (init3d()) {
    fitCamera();
    window.addEventListener('resize', fitCamera);
    window.addEventListener('resize', () => requestAnimationFrame(placeWaits));
    // 最初の画面：山だけ並べておく
    layWall(shuffleWall());
    updateHud();
    showHome();
    requestAnimationFrame(frame);
}
S.auto = Q.get('auto') === '1';
// 確かめ用
window.__hg = {S, V, rec, TIERS, isSeven, ac: () => AC, bus, showAt, fx: {confetti, firework, aura}, tenpaiFirst, waits13, showWaits, placeWaits, bigRect, pullOne, pullTen, pullHundred, pullThousand, pullMany, genHand, shuffleWall, dealFrom, takePos, handInfo, makePull, maxSets, resultText, cam: () => cam,
    tap: () => { if (S.tapRes) { const r = S.tapRes; S.tapRes = null; r(); return true; } return false; },
    squeeze: () => { const sq = S.squeeze; if (!sq) return false; S.squeeze = null; squeezeFrom(sq, 200).then(sq.res); return true; }};
