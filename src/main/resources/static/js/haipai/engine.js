// No.008「配牌ガチャ」の麻雀の計算。試作 C:\Claude\haipai-gacha の mj-engine.js をそのまま写したもの
/*
 * 麻雀の計算（ブラウザと node の両方で使う）。
 * 牌の種類は 0〜33：0〜8 萬子(1〜9)、9〜17 筒子、18〜26 索子、27 東 28 南 29 西 30 北 31 白 32 發 33 中。
 * 実物の牌は 0〜135（種類 = 番号 >> 2）。赤ドラは 16（赤5萬）・52（赤5筒）・88（赤5索）。
 * 遊ぶ人はいつも東家（親）、場風も東。鳴き（チー・ポン・カン）あり。
 * 面子（鳴いた・暗槓した）は {t: 's' 順子 / 'k' 刻子, k: いちばん小さい牌の種類, kan: 槓子か, open: 鳴いたか}。暗槓だけなら種類の数字でもよい。
 */
(function (root) {
    'use strict';

    const RED = [16, 52, 88];
    const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
    const HONOR = ['東', '南', '西', '北', '白', '發', '中'];
    const isHonor = k => k >= 27;
    const isTerminal = k => k < 27 && (k % 9 === 0 || k % 9 === 8);
    const isYaochu = k => isHonor(k) || isTerminal(k);
    const isDragon = k => k >= 31;
    const isWind = k => k >= 27 && k <= 30;
    const suitOf = k => (k < 27 ? Math.floor(k / 9) : 3);
    function name(k) {
        if (k >= 27) return HONOR[k - 27];
        return NUM[k % 9] + ['萬', '筒', '索'][Math.floor(k / 9)];
    }
    function counts(kinds) {
        const c = new Array(34).fill(0);
        for (const k of kinds) c[k]++;
        return c;
    }
    // ドラ表示牌の次の牌
    function doraOf(k) {
        if (k < 27) return Math.floor(k / 9) * 9 + (k % 9 + 1) % 9;
        if (k <= 30) return 27 + (k - 27 + 1) % 4;
        return 31 + (k - 31 + 1) % 3;
    }

    // ------------------------------------------------------------ 向聴数（13枚・14枚どちらでも。14枚で和了なら -1）
    // melds：すでにできている面子の数（暗槓）
    function shantenNormal(c, melds = 0) {
        let best = 8;
        const cc = c.slice();
        function dfs(i, m, t, p) {
            while (i < 34 && cc[i] === 0) i++;
            if (i >= 34) {
                const tt = Math.min(t, 4 - m);
                const s = 8 - 2 * m - tt - p;
                if (s < best) best = s;
                return;
            }
            // 枝切り：残りすべてが面子になっても今の最良に届かない
            if (cc[i] >= 3) { cc[i] -= 3; dfs(i, m + 1, t, p); cc[i] += 3; }
            if (i < 27 && i % 9 <= 6 && cc[i + 1] && cc[i + 2]) {
                cc[i]--; cc[i + 1]--; cc[i + 2]--; dfs(i, m + 1, t, p); cc[i]++; cc[i + 1]++; cc[i + 2]++;
            }
            if (cc[i] >= 2) {
                cc[i] -= 2;
                if (!p) dfs(i, m, t, 1);
                dfs(i, m, t + 1, p);
                cc[i] += 2;
            }
            if (i < 27 && i % 9 <= 7 && cc[i + 1]) { cc[i]--; cc[i + 1]--; dfs(i, m, t + 1, p); cc[i]++; cc[i + 1]++; }
            if (i < 27 && i % 9 <= 6 && cc[i + 2]) { cc[i]--; cc[i + 2]--; dfs(i, m, t + 1, p); cc[i]++; cc[i + 2]++; }
            cc[i]--; dfs(i, m, t, p); cc[i]++;
        }
        dfs(0, melds, 0, 0);
        return best;
    }
    function shantenChiitoi(c) {
        let pairs = 0, kinds = 0;
        for (let i = 0; i < 34; i++) {
            if (c[i] > 0) kinds++;
            if (c[i] >= 2) pairs++;
        }
        return 6 - pairs + Math.max(0, 7 - kinds);
    }
    function shantenKokushi(c) {
        let kinds = 0, pair = 0;
        for (let i = 0; i < 34; i++) {
            if (!isYaochu(i)) continue;
            if (c[i] > 0) kinds++;
            if (c[i] >= 2) pair = 1;
        }
        return 13 - kinds - pair;
    }
    function shanten(c, melds = 0) {
        if (melds) return shantenNormal(c, melds);
        return Math.min(shantenNormal(c), shantenChiitoi(c), shantenKokushi(c));
    }
    const normMelds = arr => (arr || []).map(m => (typeof m === 'number' ? {t: 'k', k: m, kan: true, open: false} : m));
    const meldKinds = m => (m.t === 's' ? [m.k, m.k + 1, m.k + 2] : new Array(m.kan ? 4 : 3).fill(m.k));
    // 手の中の牌（面子にした分は除く）で、どの牌が来れば和了か。面子に使った分も数えて、5枚目は待たない
    function waits(c13, melds = []) {
        const ms = normMelds(melds);
        const used = new Array(34).fill(0);
        ms.forEach(m => meldKinds(m).forEach(k => { used[k]++; }));
        const out = [];
        for (let k = 0; k < 34; k++) {
            if (c13[k] + used[k] >= 4) continue;
            c13[k]++;
            if (isComplete(c13, ms.length)) out.push(k);
            c13[k]--;
        }
        return out;
    }

    // ------------------------------------------------------------ 和了形
    function decompose(c) {
        const res = [];
        const cc = c.slice();
        for (let p = 0; p < 34; p++) {
            if (cc[p] < 2) continue;
            cc[p] -= 2;
            const groups = [];
            (function rec(i) {
                while (i < 34 && cc[i] === 0) i++;
                if (i === 34) {
                    res.push({pair: p, groups: groups.slice()});
                    return;
                }
                if (cc[i] >= 3) {
                    cc[i] -= 3; groups.push({t: 'k', k: i}); rec(i); groups.pop(); cc[i] += 3;
                }
                if (i < 27 && i % 9 <= 6 && cc[i + 1] > 0 && cc[i + 2] > 0) {
                    cc[i]--; cc[i + 1]--; cc[i + 2]--; groups.push({t: 's', k: i}); rec(i); groups.pop(); cc[i]++; cc[i + 1]++; cc[i + 2]++;
                }
            })(0);
            cc[p] += 2;
        }
        return res;
    }
    const isChiitoi = c => c.filter(x => x === 2).length === 7;
    function isKokushi(c) {
        let kinds = 0, pair = 0;
        for (let i = 0; i < 34; i++) {
            if (c[i] === 0) continue;
            if (!isYaochu(i)) return false;
            kinds++;
            if (c[i] === 2) pair++;
        }
        return kinds === 13 && pair === 1;
    }
    function isComplete(c, melds = 0) {
        if (melds) return decompose(c).length > 0;
        return isKokushi(c) || isChiitoi(c) || decompose(c).length > 0;
    }

    // ------------------------------------------------------------ 役の一覧（コレクションの並び）
    const YAKU = [
        {name: '立直', han: '1翻'}, {name: '一発', han: '1翻'}, {name: '門前清自摸和', han: '1翻'}, {name: '平和', han: '1翻'},
        {name: '断幺九', han: '1翻'}, {name: '一盃口', han: '1翻'}, {name: '役牌 白', han: '1翻'}, {name: '役牌 發', han: '1翻'},
        {name: '役牌 中', han: '1翻'}, {name: 'ダブ東', han: '2翻'}, {name: '海底摸月', han: '1翻'}, {name: '河底撈魚', han: '1翻'}, {name: '嶺上開花', han: '1翻'},
        {name: 'ダブル立直', han: '2翻'}, {name: '七対子', han: '2翻'}, {name: '三色同順', han: '2翻'}, {name: '一気通貫', han: '2翻'},
        {name: '混全帯幺九', han: '2翻'}, {name: '対々和', han: '2翻'}, {name: '三暗刻', han: '2翻'}, {name: '三色同刻', han: '2翻'}, {name: '三槓子', han: '2翻'},
        {name: '小三元', han: '2翻'}, {name: '混老頭', han: '2翻'}, {name: '二盃口', han: '3翻'}, {name: '純全帯幺九', han: '3翻'},
        {name: '混一色', han: '3翻'}, {name: '清一色', han: '6翻'},
        {name: '天和', han: '役満'}, {name: '国士無双', han: '役満'}, {name: '国士無双十三面', han: 'ダブル役満'}, {name: '四暗刻', han: '役満'},
        {name: '四暗刻単騎', han: 'ダブル役満'}, {name: '大三元', han: '役満'},
        {name: '字一色', han: '役満'}, {name: '緑一色', han: '役満'}, {name: '清老頭', han: '役満'}, {name: '小四喜', han: '役満'},
        {name: '大四喜', han: 'ダブル役満'}, {name: '九蓮宝燈', han: '役満'}, {name: '純正九蓮宝燈', han: 'ダブル役満'}, {name: '四槓子', han: '役満'}, {name: '八連荘', han: '役満'}, {name: '数え役満', han: '役満'}
    ];

    // ------------------------------------------------------------ 点数（遊ぶ人はいつも親）
    function dealerPoints(han, fu, yakumanMult, tsumo) {
        let base;
        if (yakumanMult > 0) base = 8000 * yakumanMult;
        else if (han >= 13) base = 8000;
        else if (han >= 11) base = 6000;
        else if (han >= 8) base = 4000;
        else if (han >= 6) base = 3000;
        else if (han >= 5) base = 2000;
        else base = Math.min(2000, fu * Math.pow(2, han + 2));
        const up = x => Math.ceil(x / 100) * 100;
        let label = '';
        if (yakumanMult > 0) label = ['', '役満', 'ダブル役満', 'トリプル役満', '四倍役満', '五倍役満', '六倍役満'][Math.min(6, yakumanMult)];
        else if (han >= 13) label = '数え役満';
        else if (han >= 11) label = '三倍満';
        else if (han >= 8) label = '倍満';
        else if (han >= 6) label = '跳満';
        else if (base === 2000) label = '満貫';
        if (tsumo) {
            const each = up(base * 2);
            return {total: each * 3, each, label};
        }
        return {total: up(base * 6), label};
    }

    // ------------------------------------------------------------ 和了の判定と点数
    // o = {kinds: 手の中の牌の種類（14枚、暗槓1つごとに3枚少ない）, win: 和了牌の種類, tsumo, riichi, doubleRiichi, ippatsu, haitei, houtei, tenhou,
    //      paarenchan: 親の8回目の連続和了（ローカル役満）, rinshan: 嶺上牌でツモ, melds: [面子], kans: [暗槓した牌の種類（melds の略記）],
    //      dora: [ドラの種類（槓ドラも並べる）], ura: [裏ドラの種類], aka: 赤ドラの枚数}
    // 鳴いた手：門前の役（立直・ツモ・平和・一盃口など）はなし。三色・一通・チャンタ・純チャン・混一色・清一色は1翻下がる。喰いタンあり。
    function evaluate(o) {
        const melds = normMelds(o.melds).concat(normMelds(o.kans));
        const kans = melds.filter(m => m.kan);
        const menzen = !melds.some(m => m.open);
        const kui = menzen ? 0 : 1;
        const c = counts(o.kinds);
        const cands = [];
        const sit = [];
        if (o.doubleRiichi) sit.push(['ダブル立直', 2]);
        else if (o.riichi) sit.push(['立直', 1]);
        if (o.ippatsu && (o.riichi || o.doubleRiichi)) sit.push(['一発', 1]);
        if (o.tsumo && menzen) sit.push(['門前清自摸和', 1]);
        if (o.haitei && o.tsumo) sit.push(['海底摸月', 1]);
        if (o.houtei && !o.tsumo) sit.push(['河底撈魚', 1]);
        if (o.rinshan && o.tsumo) sit.push(['嶺上開花', 1]);
        // 暗槓した4枚も含めた全部の牌（ドラを数える・一色かを見る）
        const all = o.kinds.concat(...melds.map(meldKinds));
        const suits = new Set(all.filter(k => k < 27).map(suitOf));
        const hasHonor = all.some(isHonor);
        const allYaochu = all.every(isYaochu);
        const tanyao = all.every(k => !isYaochu(k));

        // ドラ（槓ドラを含む）・赤ドラ・裏ドラ（リーチのときだけ）を分けて数える
        function doraCounts() {
            let d = 0, u = 0;
            for (const k of all) {
                for (const x of o.dora || []) if (k === x) d++;
                if (o.riichi || o.doubleRiichi) for (const x of o.ura || []) if (k === x) u++;
            }
            return {d, u, a: o.aka || 0};
        }
        function finish(yaku, yakuman, fu) {
            if (yakuman.length) {
                const mult = yakuman.reduce((a, y) => a + y[1], 0);
                const p = dealerPoints(0, 0, mult, o.tsumo);
                return {yaku: [], yakuman: yakuman.map(([n, m]) => ({name: n, mult: m})), han: 0, fu: 0, dora: 0, ...p};
            }
            if (!yaku.length) return null; // 役なし
            const dc = doraCounts();
            const dora = dc.d + dc.a + dc.u;
            let han = yaku.reduce((a, y) => a + y[1], 0) + dora;
            const list = yaku.map(([n, h]) => ({name: n, han: h}));
            if (dc.d) list.push({name: 'ドラ', han: dc.d});
            if (dc.a) list.push({name: '赤ドラ', han: dc.a});
            if (dc.u) list.push({name: '裏ドラ', han: dc.u});
            const p = dealerPoints(han, fu, 0, o.tsumo);
            const kazoe = han >= 13;
            return {yaku: list, yakuman: kazoe ? [{name: '数え役満', mult: 1}] : [], han, fu, dora, ura: dc.u, ...p};
        }

        // 天和・八連荘は形を問わず役満に重なる
        const baseYakuman = (o.tenhou ? [['天和', 1]] : []).concat(o.paarenchan ? [['八連荘', 1]] : []);

        // 国士無双。上がり牌が雀頭になった形（13種類すべて待ち）は十三面でダブル役満
        if (!melds.length && isKokushi(c)) cands.push(finish([], baseYakuman.concat([c[o.win] === 2 ? ['国士無双十三面', 2] : ['国士無双', 1]]), 0));

        // 七対子
        if (!melds.length && isChiitoi(c)) {
            const yakuman = baseYakuman.slice();
            if (all.every(isHonor)) yakuman.push(['字一色', 1]);
            if (yakuman.length) cands.push(finish([], yakuman, 0));
            else {
                const y = sit.slice();
                y.push(['七対子', 2]);
                if (tanyao) y.push(['断幺九', 1]);
                if (allYaochu) y.push(['混老頭', 2]);
                if (suits.size === 1 && !hasHonor) y.push(['清一色', 6]);
                else if (suits.size === 1 && hasHonor) y.push(['混一色', 3]);
                cands.push(finish(y, [], 25));
            }
        }

        // 4面子1雀頭
        for (const d of decompose(c)) {
            const roles = [];
            if (d.pair === o.win) roles.push({type: 'pair'});
            d.groups.forEach((g, gi) => {
                if (g.t === 'k' && g.k === o.win) roles.push({type: 'k', gi});
                if (g.t === 's' && o.win >= g.k && o.win <= g.k + 2) roles.push({type: 's', gi});
            });
            for (const role of roles) cands.push(evalStd(d, role));
        }

        function evalStd(d, role) {
            // 面子にした分は後ろに足す（role.gi は手の中の面子の番号のまま）
            const g = d.groups.concat(melds.map(m => ({t: m.t, k: m.k, kan: !!m.kan, open: !!m.open})));
            const seqs = g.filter(x => x.t === 's'), trips = g.filter(x => x.t === 'k');
            // ロンで完成した刻子は明刻あつかい。鳴いた刻子・明槓は暗刻に数えない
            const ronTrip = x => role.type === 'k' && !o.tsumo && g.indexOf(x) === role.gi;
            const ankou = trips.filter(x => !x.open && !ronTrip(x)).length;
            let wait = 'shanpon';
            if (role.type === 'pair') wait = 'tanki';
            else if (role.type === 's') {
                const s = g[role.gi].k;
                if (o.win === s + 1) wait = 'kanchan';
                else if ((o.win === s && s % 9 === 6) || (o.win === s + 2 && s % 9 === 0)) wait = 'penchan';
                else wait = 'ryanmen';
            }
            // 役満
            const yakuman = baseYakuman.slice();
            const dragonTrips = trips.filter(x => isDragon(x.k)).length;
            const windTrips = trips.filter(x => isWind(x.k)).length;
            // ダブル役満：四暗刻単騎・大四喜・純正九蓮宝燈（と国士無双十三面）
            if (ankou === 4) yakuman.push(wait === 'tanki' ? ['四暗刻単騎', 2] : ['四暗刻', 1]);
            if (dragonTrips === 3) yakuman.push(['大三元', 1]);
            if (all.every(isHonor)) yakuman.push(['字一色', 1]);
            if (all.every(k => [19, 20, 21, 23, 25, 32].includes(k))) yakuman.push(['緑一色', 1]);
            if (all.every(isTerminal)) yakuman.push(['清老頭', 1]);
            if (kans.length === 4) yakuman.push(['四槓子', 1]);
            if (windTrips === 4) yakuman.push(['大四喜', 2]);
            else if (windTrips === 3 && isWind(d.pair)) yakuman.push(['小四喜', 1]);
            if (suits.size === 1 && !hasHonor && !melds.length) {
                const s0 = suitOf(all[0]) * 9;
                const n = i => c[s0 + i];
                if (n(0) >= 3 && n(8) >= 3 && [1, 2, 3, 4, 5, 6, 7].every(i => n(i) >= 1)) {
                    // 上がり牌を抜いた13枚が 1112345678999 なら9種類すべて待ちの純正
                    const pure = [3, 1, 1, 1, 1, 1, 1, 1, 3].every((v, i) => n(i) - (o.win === s0 + i ? 1 : 0) === v);
                    yakuman.push(pure ? ['純正九蓮宝燈', 2] : ['九蓮宝燈', 1]);
                }
            }
            if (yakuman.length) return finish([], yakuman, 0);

            const y = sit.slice();
            const seat = o.seat ?? 27;
            const pairYakuhai = isDragon(d.pair) || d.pair === 27 || d.pair === seat;
            const pinfu = menzen && seqs.length === 4 && !pairYakuhai && wait === 'ryanmen';
            if (pinfu) y.push(['平和', 1]);
            if (tanyao) y.push(['断幺九', 1]);
            // 一盃口・二盃口
            const seqKeys = seqs.map(x => x.k).sort((a, b) => a - b);
            let dup = 0;
            for (let i = 0; i + 1 < seqKeys.length; i++) if (seqKeys[i] === seqKeys[i + 1]) { dup++; i++; }
            if (menzen && dup === 2) y.push(['二盃口', 3]);
            else if (menzen && dup === 1) y.push(['一盃口', 1]);
            for (const t of trips) {
                if (t.k === 31) y.push(['役牌 白', 1]);
                if (t.k === 32) y.push(['役牌 發', 1]);
                if (t.k === 33) y.push(['役牌 中', 1]);
                if (t.k === 27) y.push(seat === 27 ? ['ダブ東', 2] : ['役牌 東', 1]);
                if (t.k === seat && seat !== 27) y.push(['役牌 ' + HONOR[seat - 27], 1]);
            }
            // 三色同順・一気通貫
            for (let n = 0; n < 7; n++) if ([0, 9, 18].every(b => seqs.some(x => x.k === b + n))) { y.push(['三色同順', 2 - kui]); break; }
            for (let b = 0; b < 27; b += 9) if ([0, 3, 6].every(o2 => seqs.some(x => x.k === b + o2))) { y.push(['一気通貫', 2 - kui]); break; }
            // 全帯
            const groupHasYaochu = x => (x.t === 'k' ? isYaochu(x.k) : (x.k % 9 === 0 || x.k % 9 === 6));
            if (g.every(groupHasYaochu) && isYaochu(d.pair) && seqs.length > 0) {
                y.push(hasHonor ? ['混全帯幺九', 2 - kui] : ['純全帯幺九', 3 - kui]);
            }
            if (trips.length === 4) y.push(['対々和', 2]);
            if (ankou === 3) y.push(['三暗刻', 2]);
            if (kans.length === 3) y.push(['三槓子', 2]);
            for (let n = 0; n < 9; n++) if ([0, 9, 18].every(b => trips.some(x => x.k === b + n))) { y.push(['三色同刻', 2]); break; }
            if (dragonTrips === 2 && isDragon(d.pair)) y.push(['小三元', 2]);
            if (allYaochu) y.push(['混老頭', 2]);
            if (suits.size === 1 && !hasHonor) y.push(['清一色', 6 - kui]);
            else if (suits.size === 1 && hasHonor) y.push(['混一色', 3 - kui]);

            // 符
            let fu;
            if (pinfu) fu = o.tsumo ? 20 : 30;
            else {
                fu = 20 + (o.tsumo ? 2 : menzen ? 10 : 0);
                if (isDragon(d.pair)) fu += 2;
                if (d.pair === 27) fu += seat === 27 ? 4 : 2; // 場風（と自風）の東
                if (d.pair === seat && seat !== 27) fu += 2;
                if (wait === 'kanchan' || wait === 'penchan' || wait === 'tanki') fu += 2;
                // 暗刻 么九8・中張4、明刻はその半分。槓子はそれぞれ4倍（暗槓32/16、明槓16/8）
                trips.forEach(t => {
                    let f = isYaochu(t.k) ? 8 : 4;
                    if (t.kan) f *= 4;
                    if (t.open || ronTrip(t)) f /= 2;
                    fu += f;
                });
                fu = Math.ceil(fu / 10) * 10;
                // 鳴いた手は30符より下にならない
                if (!menzen && fu < 30) fu = 30;
            }
            return finish(y, [], fu);
        }

        const ok = cands.filter(Boolean);
        if (!ok.length) return null;
        ok.sort((a, b) => b.total - a.total || b.han - a.han);
        return ok[0];
    }

    // ------------------------------------------------------------ ものすごく運のいい配牌
    // まず和了形を1つ作り、0〜2枚をほかの牌に入れかえる（天和・聴牌・一向聴）。悪くても一向聴になるまで作り直す
    const PATTERNS = [
        ['std', 30], ['tanpin', 14], ['honitsu', 12], ['chinitsu', 6], ['toitoi', 6], ['chiitoi', 8],
        ['sanshoku', 6], ['ittsu', 6], ['yakuhai', 7], ['yakuman', 5]
    ];
    // ykWeight：役満の形を選ぶ重み（ほかの形の重みの合計は95）。ゾーン中は大きくする
    function makeTarget(rnd, ykWeight) {
        const pickW = list => {
            const tot = list.reduce((a, x) => a + x[1], 0);
            let r = rnd() * tot;
            for (const x of list) { if ((r -= x[1]) < 0) return x[0]; }
            return list[list.length - 1][0];
        };
        const ri = n => Math.floor(rnd() * n);
        const seq = (suit, start) => [suit * 9 + start, suit * 9 + start + 1, suit * 9 + start + 2];
        const trip = k => [k, k, k];
        const randGroup = (suitPick) => {
            const s = suitPick ?? ri(3);
            return rnd() < 0.7 ? seq(s, ri(7)) : trip(s * 9 + ri(9));
        };
        const pattern = pickW(PATTERNS.map(([n, w]) => [n, n === 'yakuman' && ykWeight != null ? ykWeight : w]));
        let kinds = [];
        switch (pattern) {
            case 'std':
                for (let i = 0; i < 4; i++) kinds.push(...(rnd() < 0.85 ? randGroup() : trip(27 + ri(7))));
                { const p = rnd() < 0.8 ? ri(27) : 27 + ri(7); kinds.push(p, p); }
                break;
            case 'tanpin':
                for (let i = 0; i < 4; i++) kinds.push(...seq(ri(3), 1 + ri(5)));
                { const p = ri(3) * 9 + 1 + ri(7); kinds.push(p, p); }
                break;
            case 'honitsu': {
                const s = ri(3);
                const honorGroups = 1 + ri(2);
                for (let i = 0; i < 4; i++) kinds.push(...(i < honorGroups ? trip(27 + ri(7)) : randGroup(s)));
                const p = rnd() < 0.5 ? 27 + ri(7) : s * 9 + ri(9);
                kinds.push(p, p);
                break;
            }
            case 'chinitsu': {
                const s = ri(3);
                for (let i = 0; i < 4; i++) kinds.push(...randGroup(s));
                const p = s * 9 + ri(9);
                kinds.push(p, p);
                break;
            }
            case 'toitoi':
                for (let i = 0; i < 4; i++) kinds.push(...trip(ri(34)));
                { const p = ri(34); kinds.push(p, p); }
                break;
            case 'chiitoi': {
                const set = new Set();
                while (set.size < 7) set.add(ri(34));
                for (const k of set) kinds.push(k, k);
                break;
            }
            case 'sanshoku': {
                const n = ri(7);
                for (let s = 0; s < 3; s++) kinds.push(...seq(s, n));
                kinds.push(...randGroup());
                const p = ri(34);
                kinds.push(p, p);
                break;
            }
            case 'ittsu': {
                const s = ri(3);
                kinds.push(...seq(s, 0), ...seq(s, 3), ...seq(s, 6), ...randGroup());
                const p = ri(34);
                kinds.push(p, p);
                break;
            }
            case 'yakuhai': {
                const dragons = [31, 32, 33].sort(() => rnd() - 0.5);
                const nTrip = rnd() < 0.4 ? 2 : 1;
                for (let i = 0; i < nTrip; i++) kinds.push(...trip(dragons[i]));
                if (rnd() < 0.3) kinds.push(...trip(27));
                while (kinds.length < 12) kinds.push(...randGroup());
                const p = nTrip === 2 && rnd() < 0.5 ? dragons[2] : ri(34);
                kinds.push(p, p);
                break;
            }
            case 'yakuman': {
                const which = pickW([['kokushi', 22], ['daisangen', 18], ['suuankou', 22], ['tsuuiisou', 8], ['ryuuiisou', 8], ['chinroutou', 6], ['shousuushii', 8], ['chuuren', 8]]);
                if (which === 'kokushi') {
                    const y = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
                    kinds = y.concat([y[ri(13)]]);
                } else if (which === 'daisangen') {
                    kinds.push(...trip(31), ...trip(32), ...trip(33), ...randGroup());
                    const p = ri(27);
                    kinds.push(p, p);
                } else if (which === 'suuankou') {
                    for (let i = 0; i < 4; i++) kinds.push(...trip(ri(34)));
                    const p = ri(34);
                    kinds.push(p, p);
                } else if (which === 'tsuuiisou') {
                    const hs = [27, 28, 29, 30, 31, 32, 33].sort(() => rnd() - 0.5);
                    for (let i = 0; i < 4; i++) kinds.push(...trip(hs[i]));
                    kinds.push(hs[4], hs[4]);
                } else if (which === 'ryuuiisou') {
                    const greens = [19, 20, 21, 23, 25, 32];
                    kinds.push(19, 20, 21);
                    kinds.push(...trip(greens[3 + ri(3)]));
                    kinds.push(...trip(rnd() < 0.5 ? 32 : 23));
                    kinds.push(19, 20, 21);
                    const p = greens[ri(6)];
                    kinds.push(p, p);
                } else if (which === 'chinroutou') {
                    const ts = [0, 8, 9, 17, 18, 26].sort(() => rnd() - 0.5);
                    for (let i = 0; i < 4; i++) kinds.push(...trip(ts[i]));
                    kinds.push(ts[4], ts[4]);
                } else if (which === 'shousuushii') {
                    const ws = [27, 28, 29, 30].sort(() => rnd() - 0.5);
                    for (let i = 0; i < 3; i++) kinds.push(...trip(ws[i]));
                    kinds.push(...randGroup());
                    kinds.push(ws[3], ws[3]);
                } else {
                    const s = ri(3) * 9;
                    kinds = [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8].map(i => s + i);
                    kinds.push(s + ri(9));
                }
                break;
            }
        }
        const c = counts(kinds);
        if (kinds.length !== 14 || c.some(x => x > 4) || !isComplete(c)) return null;
        return {kinds, pattern};
    }

    // rnd: 0〜1 の乱数。戻り値：hand（14枚の牌番号）、wall（残りの牌番号をよく混ぜたもの）、level（0天和・1聴牌・2一向聴）
    function luckyDeal(rnd, opts) {
        // 天和は実際にはだいたい3%出る（入れかえた牌でたまたま和了形のままになる分を含む）
        // yakuman：役満の形の重み。ふだん15（全体の約14%）、ゾーン中はもっと大きい
        const o = Object.assign({tenhou: 0.012, tenpai: 0.4, yakuman: 15}, opts);
        for (let tries = 0; tries < 2000; tries++) {
            const t = makeTarget(rnd, o.yakuman);
            if (!t) continue;
            const r = rnd();
            const swap = r < o.tenhou ? 0 : r < o.tenhou + o.tenpai ? 1 : 2;
            const kinds = t.kinds.slice();
            for (let i = 0; i < swap; i++) {
                const at = Math.floor(rnd() * kinds.length);
                let nk;
                do { nk = Math.floor(rnd() * 34); } while (nk === kinds[at]);
                kinds[at] = nk;
            }
            const c = counts(kinds);
            if (c.some(x => x > 4)) continue;
            const sh = shanten(c);
            if (sh > 1 || (swap === 0 && sh !== -1)) continue;
            // 実物の牌を割り当てる（赤ドラもまれに入る）
            const pool = [];
            for (let id = 0; id < 136; id++) pool.push(id);
            for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
            const used = new Set();
            const hand = kinds.map(k => {
                const id = pool.find(x => (x >> 2) === k && !used.has(x));
                used.add(id);
                return id;
            });
            const wall = pool.filter(x => !used.has(x));
            return {hand, wall, level: Math.max(0, sh + 1), pattern: t.pattern};
        }
        throw new Error('配牌を作れませんでした');
    }

    // ------------------------------------------------------------ ツモ操作（運のいいツモ）
    // 次に引く牌を山から選んで先頭に持ってくる。聴牌なら確率 o.win で和了牌を、聴牌でなければ確率 o.adv で向聴数が下がる牌を引く。
    // 確率が負なら逆に、その確率で良い牌を引かないようにする（ツキが落ちた状態）。
    // handKinds：引く前の手の中の牌（面子にした分は除く）、nMelds：面子の数、o.exclude：寄せない和了牌（鳴いて役がない待ちなど）
    function rigDraw(rnd, live, handKinds, nMelds, o) {
        if (live.length < 2) return false;
        const c = counts(handKinds);
        const sh = shanten(c, nMelds);
        let p, good;
        const ex = o.exclude || [];
        if (sh === 0) { p = o.win; good = k => !ex.includes(k) && isComplete(c, nMelds); }
        else { p = o.adv; good = k => shanten(c, nMelds) < sh; }
        // p が負のときはツキが落ちている：その確率で、良い牌を引かないようにする
        const bad = p < 0;
        if (!(rnd() < Math.abs(p))) return false;
        const ok = new Array(34).fill(false);
        for (let k = 0; k < 34; k++) {
            if (c[k] >= 4) continue;
            c[k]++;
            ok[k] = good(k);
            c[k]--;
        }
        if (bad && !ok[live[0] >> 2]) return false;
        const idx = [];
        live.forEach((id, i) => { if (ok[id >> 2] !== bad) idx.push(i); });
        if (!idx.length) return false;
        const i = idx[Math.floor(rnd() * idx.length)];
        [live[0], live[i]] = [live[i], live[0]];
        return true;
    }

    // ------------------------------------------------------------ 配牌の時点で成立するローカル役満（親の14枚。c は種類ごとの枚数）
    // バラバラ＝同じ色の数牌どうしが3つ以上離れている（両面・辺張・嵌張の搭子にならない）。字牌は1枚ずつなら種類が違えばバラバラ
    // 十三不塔：対子が1つだけ、ほかは全部バラバラ（么九牌13種なら国士無双の上がりなので除く）
    // 十四不塔（十三無靠）：14枚が全部バラバラ、対子もない
    // 七星無靠：字牌7種＋色ちがいの147・258・369 から7枚（十四不塔の中の特別な形）
    function localYakuman(c) {
        let pairs = 0;
        for (let k = 0; k < 34; k++) { if (c[k] > 2) return null; if (c[k] === 2) pairs++; }
        if (pairs > 1) return null;
        for (let s = 0; s < 27; s += 9) for (let i = 0; i < 9; i++) {
            if (c[s + i] && ((i + 1 < 9 && c[s + i + 1]) || (i + 2 < 9 && c[s + i + 2]))) return null;
        }
        if (pairs === 1) return isKokushi(c) ? null : '十三不塔';
        let honors = 0;
        for (let k = 27; k < 34; k++) if (c[k]) honors++;
        if (honors === 7) {
            // 色ごとに、出ている数牌が全部 147・258・369 のどれか1つに入り、3色で別々
            const used = new Set();
            let ok = true;
            for (let s = 0; s < 27 && ok; s += 9) {
                const ns = [];
                for (let i = 0; i < 9; i++) if (c[s + i]) ns.push(i % 3);
                if (!ns.length || ns.some(r => r !== ns[0]) || used.has(ns[0])) ok = false;
                else used.add(ns[0]);
            }
            if (ok) return '七星無靠';
        }
        return '十四不塔';
    }

    const api = {RED, name, counts, rigDraw, meldKinds, doraOf, shanten, shantenNormal, waits, decompose, isComplete, evaluate, dealerPoints, luckyDeal, YAKU,
        isHonor, isTerminal, isYaochu, suitOf, localYakuman};
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.MJ = api;
})(typeof window !== 'undefined' ? window : globalThis);
