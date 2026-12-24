// No.007「ツキまくり麻雀」の本体。試作 C:\Claude\lucky-mahjong の index.html から tools/to-web100.js で切り出したもの
(() => {
    'use strict';
    const cv = document.getElementById('game');
    const ctx = cv.getContext('2d');
    // 粒（火花・紙吹雪）は結果の画面の上にも出したいので、いちばん上の別の canvas に描く
    const fxc = document.getElementById('fx');
    const fctx = fxc.getContext('2d');
    const RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const FONT = 'system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
    // ゲームは横持ちで作る。スマホを縦のまま開いた（画面の回転が止まっている・X などのアプリの中のブラウザで回らない）ときは、
    // ゲーム全体（#mj-root）を時計回りに90度回して置く。スマホを横にすると正しい向きになる
    const root = document.getElementById('mj-root');
    const outer = root.parentElement;
    // 縦の画面のいちばん下は、X のアプリの中のブラウザが自分のボタン（✕・アドレス・再読み込み）と投稿の欄の端を重ねてくる。
    // 本人の iPhone（375×667）の写真を画素で測ると、ページ（高さ約525）の下から約60が隠れる。余裕を足して64あける。
    // 回したゲームでは、その「画面の下」はゲームの右側になる
    const BOTTOM_SPACE = 64;
    // ?rot=1 で回した形、?rot=0 で回さない形を、パソコンでも試せる（確かめる用）
    const FORCE_ROT = new URLSearchParams(location.search).get('rot');
    const coarse = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    let W = 0, H = 0, DPR = 1, ROT = false, RES_R = 0, RES_B = 0;
    function resize() {
        DPR = Math.min(2, window.devicePixelRatio || 1);
        const ow = outer.clientWidth, oh = outer.clientHeight;
        ROT = FORCE_ROT === '1' || (FORCE_ROT !== '0' && coarse() && oh > ow);
        const rs = root.style;
        if (ROT) {
            rs.width = oh + 'px';
            rs.height = ow + 'px';
            rs.top = '0px';
            rs.transform = 'translate(' + ow + 'px, 0) rotate(90deg)';
        } else {
            // パソコンで縦に長い窓のときは、横長の枠を上下の真ん中に置く
            const h = Math.min(oh, Math.max(ow * 0.75, 320));
            rs.width = ow + 'px';
            rs.height = h + 'px';
            rs.top = Math.round((oh - h) / 2) + 'px';
            rs.transform = '';
        }
        W = root.clientWidth;
        H = root.clientHeight;
        RES_R = ROT ? Math.round(Math.min(BOTTOM_SPACE, W * 0.2)) : 0;
        // スマホを横にして画面ごと回ったときは、下のホームバーの分だけ少しあける
        RES_B = !ROT && coarse() ? 12 : 0;
        rs.setProperty('--rr', RES_R + 'px');
        rs.setProperty('--rb', RES_B + 'px');
        rs.setProperty('--sw', (W - RES_R) + 'px');
        rs.setProperty('--sh', (H - RES_B) + 'px');
        root.classList.toggle('wide', (W - RES_R) / Math.max(1, H - RES_B) > 1.3);
        cv.width = Math.round(W * DPR);
        cv.height = Math.round(H * DPR);
        fxc.width = cv.width;
        fxc.height = cv.height;
        layoutActions();
    }
    window.addEventListener('resize', resize);
    // 画面の上の点（clientX / clientY）を、ゲームの中の点に直す（回しているときは向きも戻す）
    function toLocal(sx, sy) {
        if (ROT) {
            const o = outer.getBoundingClientRect();
            return [sy - o.top, o.right - sx];
        }
        const r = root.getBoundingClientRect();
        return [sx - r.left, sy - r.top];
    }

    // web100 の中では、シェアの URL と遊ばれた数を play.js に任せる（試作では何もしない）
    const W100 = window.WEB100 || {rival: 0, record: '', tell() {}, versus: () => ''};
    const store = {
        get(k, d) { try { const v = localStorage.getItem('tsuki-mj-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
        set(k, v) { try { localStorage.setItem('tsuki-mj-' + k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } }
    };
    const $ = id => document.getElementById(id);

    // ------------------------------------------------------------ 音
    let ac = null, muted = store.get('muted', false);
    const muteButton = $('mute');
    const showMute = () => { muteButton.textContent = muted ? '🔇' : '🔊'; muteButton.setAttribute('aria-label', muted ? '音を出す' : '音を消す'); };
    showMute();
    muteButton.addEventListener('click', () => { muted = !muted; store.set('muted', muted); showMute(); });
    function audio() {
        if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (A) ac = new A(); }
        if (ac && ac.state === 'suspended') ac.resume();
        return ac;
    }
    // 音の出口。音がいくつも重なると、足した大きさが割れる境目（1）を超えることがあった（測った最大は 6.6）。
    // 大きいときだけ自動で下げ（コンプレッサー）、それでも残った山は 0.8 から上を丸めて、1 を超えないようにする。小さい音の大きさは前と同じ
    const MASTER_BACK = 0.62;
    let out = null;
    function master() {
        if (out) return out;
        const comp = ac.createDynamicsCompressor(), g = ac.createGain(), sh = ac.createWaveShaper(), N = 4096, c = new Float32Array(N), R = 2;
        comp.threshold.value = -9; comp.knee.value = 6; comp.ratio.value = 14; comp.attack.value = 0.002; comp.release.value = 0.18;
        g.gain.value = MASTER_BACK / R; // コンプレッサーは全体を少し持ち上げるので、その分を戻す
        for (let i = 0; i < N; i++) { const u = (i / (N - 1) * 2 - 1) * R, v = Math.abs(u); c[i] = Math.sign(u) * (v < 0.8 ? v : 0.8 + 0.2 * Math.tanh((v - 0.8) / 0.2)); }
        sh.curve = c;
        comp.connect(g).connect(sh).connect(ac.destination);
        return (out = comp);
    }
    const soundOn = () => !muted && !!audio();
    let clickBuf = null;
    function click(vol, freq) {
        if (!soundOn()) return;
        if (!clickBuf) {
            clickBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.05), ac.sampleRate);
            const d = clickBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
        }
        const s = ac.createBufferSource();
        s.buffer = clickBuf;
        const f = ac.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = freq || 2600;
        f.Q.value = 1.4;
        const g = ac.createGain();
        g.gain.value = vol;
        s.connect(f).connect(g).connect(master());
        s.start();
    }
    function note(freq, at, dur, vol, type = 'triangle') {
        const o = ac.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g).connect(master());
        o.start(at);
        o.stop(at + dur + 0.02);
    }
    function kanSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        [392, 523, 784].forEach((f, i) => note(f, t + i * 0.06, 0.3, 0.06, 'square'));
    }
    function riichiSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        [523, 659, 784, 1047].forEach((f, i) => note(f, t + i * 0.05, 0.25, 0.06, 'square'));
    }
    // 低い「ドン」
    function boom(t, vol) {
        const o = ac.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(170, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.4);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g).connect(master());
        o.start(t);
        o.stop(t + 0.55);
    }
    // 上がりの宣言：ドンと、金属っぽいキラッ（上の役ほど音が多い）
    function declareSound(level) {
        if (!soundOn()) return;
        const t = ac.currentTime;
        boom(t, 0.4);
        click(0.7, 4200);
        [1568, 2093, 2637, 3136, 4186].slice(0, 2 + Math.min(3, level)).forEach((f, i) => note(f, t + 0.03 + i * 0.035, 0.6, 0.03, 'triangle'));
    }
    // 役が1つ出るたびの音（だんだん高く）
    const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];
    function stampSound(i) {
        if (!soundOn()) return;
        note(523.25 * Math.pow(2, SCALE[Math.min(i, SCALE.length - 1)] / 12), ac.currentTime, 0.16, 0.06, 'square');
        click(0.35, 3000);
    }
    // 満貫・跳満…を叩きつける音（ランクが上がるほど厚い和音・長い響き。役満以上はファンファーレを足す）
    const SLAM_CHORDS = [[0, 4, 7], [0, 4, 7], [0, 4, 7, 12], [0, 4, 7, 12, 16], [0, 4, 7, 11, 14, 19], [0, 4, 7, 12, 16, 19], [0, 4, 7, 12, 16, 19, 24], [0, 4, 7, 12, 16, 19, 24, 28], [0, 4, 7, 12, 16, 19, 24, 28, 31],
        [-12, 0, 4, 7, 12, 16, 19, 24, 28, 31], [-12, 0, 4, 7, 12, 16, 19, 24, 28, 31, 36], [-24, -12, 0, 4, 7, 12, 16, 19, 24, 28, 31, 36]];
    function slamSound(rank) {
        if (!soundOn()) return;
        const t = ac.currentTime, rk = Math.min(rank, 11);
        boom(t, 0.4 + rk * 0.03);
        const ch = SLAM_CHORDS[rk];
        ch.forEach(n => note(261.63 * Math.pow(2, n / 12), t, 0.8 + rk * 0.18, 0.028, 'sawtooth'));
        ch.forEach((n, i) => note(523.25 * Math.pow(2, n / 12), t + 0.08 + i * 0.05, 0.5, 0.032, 'square'));
        if (rk >= 6) [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => note(1046.5 * Math.pow(2, n / 12), t + 0.5 + i * 0.07, 0.6, 0.03, 'triangle'));
        // 四倍役満から上は、もう一段高いファンファーレ
        if (rk >= 9) [0, 7, 12, 16, 19, 24, 28, 31].forEach((n, i) => note(1568 * Math.pow(2, n / 12), t + 1.0 + i * 0.06, 0.7, 0.025, 'square'));
    }
    // 連荘の数が進むときの音（連荘が多いほど高い）
    function streakSound(n) {
        if (!soundOn()) return;
        const t = ac.currentTime;
        boom(t, 0.3);
        [0, 7, 12].forEach((d, i) => note(659.25 * Math.pow(2, (d + Math.min(n, 12)) / 12), t + i * 0.06, 0.35, 0.045, 'square'));
    }
    const countTick = k => { if (soundOn()) note(1200 + k * 900, ac.currentTime, 0.04, 0.022, 'square'); };
    // 点数が出きったときのキラキラ（役満はファンファーレを足す）
    function finishChime(level) {
        if (!soundOn()) return;
        const t = ac.currentTime;
        [0, 4, 7, 12, 16].forEach((n, i) => note(1046.5 * Math.pow(2, n / 12), t + i * 0.04, 0.5, 0.03, 'triangle'));
        if (level >= 4) [0, 7, 12, 19, 24].forEach((n, i) => note(523.25 * Math.pow(2, n / 12), t + 0.25 + i * 0.09, 1.0, 0.04, 'square'));
    }
    const tick = i => { if (soundOn()) note(880 * Math.pow(2, Math.min(i, 12) / 12), ac.currentTime, 0.08, 0.05, 'square'); };
    // プチュン：高い音が一瞬で落ちて途切れる
    function puchunSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        const o = ac.createOscillator();
        o.type = 'square';
        o.frequency.setValueAtTime(2400, t);
        o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(g).connect(master());
        o.start(t);
        o.stop(t + 0.14);
        click(0.5, 6000);
    }
    // 暗転があけるとき：キュイーンと上がる音ときらめき
    function revealSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        const o = ac.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(260, t);
        o.frequency.exponentialRampToValueAtTime(2600, t + 0.4);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        o.connect(g).connect(master());
        o.start(t);
        o.stop(t + 0.62);
        [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => note(1046.5 * Math.pow(2, n / 12), t + 0.35 + i * 0.045, 0.5, 0.03, 'triangle'));
    }
    function sadSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        [392, 349.23, 311.13, 261.63].forEach((f, i) => note(f, t + i * 0.25, 0.8, 0.07));
    }
    function newYakuSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        note(1568, t, 0.5, 0.05, 'sine');
        note(2093, t + 0.08, 0.6, 0.05, 'sine');
    }
    function buzz(p) { if (muted) return; try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* なにもしない */ } }

    // ------------------------------------------------------------ 記録（トロフィー）。役のコレクションは1回の挑戦ごとに集め直し、いちばん多く集めた回を残す
    const rec = Object.assign({bestStreak: 0, bestHand: 0, bestHandName: '', bestHan: 0, yakuman: 0, wins: 0, bestTotal: 0, plays: 0, bestCollect: 0, bestCollectSet: []}, store.get('rec', {}));
    delete rec.yaku;
    const saveRec = () => store.set('rec', rec);

    // ------------------------------------------------------------ 状態
    const S = {
        mode: 'title', // title / myturn / kan（嶺上牌を待つ）/ opp / callwait（ロン・鳴きを聞く）/ win / end
        streak: 0, score: 25000, kyoutaku: 0, bestThis: 0, bestThisName: '', yakuCount: {},
        hand: [], drawn: null, live: [], dead: [], opp: [[], [], []], rivers: [[], [], [], []],
        doraInds: [], uraInds: [], melds: [], kanChoices: [], calls: [], forbid: [], noYaku: [], rinshan: false, riichiInfo: null, riichiRows: [], riichi: false, dbl: false, ippatsu: false, first: true, furitenRiichi: false, tempFuriten: false,
        riichiMode: false, waits: [], ronTile: null, ronFrom: -1, oppTurn: 0, next: null, fx: [], flash: null, shake: 0,
        press: -1, sel: -1, selAt: 0, selHints: 0, lastWin: null, winFx: null, winTimers: [], winDone: true, winSlammed: false, riverPos: [], bot: false, zone: false, zoneLeft: 0, zoneChain: 0, zoneMax: 0
    };
    let rnd = Math.random;
    let fake = null;
    const clock = () => fake ?? performance.now();
    const kindOf = id => id >> 2;
    const isRed = id => MJ.RED.includes(id);
    const sortHand = h => h.sort((a, b) => kindOf(a) - kindOf(b) || (isRed(a) ? -1 : 0));
    // 間合い（ミリ秒）。リーチ後は自分の操作がないので、相手の番をさらに速く回す
    const TEMPO = {first: 170, opp: 160, oppFast: 95, draw: 150, auto: 260, rinshan: 380};
    // ツモ操作：聴牌なら win の確率で和了牌、聴牌でなければ adv の確率で向聴数が下がる牌を引く。強さは最後まで変わらない。
    // ガチツモ局：局のはじめに gq の確率で決まり、その局だけ gw・ga のとても強いツモになる（ほぼ毎巡、和了牌か手が進む牌）。
    // 試算は node sim.js rig 和了 有効牌 1e9 回数 1.5 ガチツモ率 ガチツモの和了 ガチツモの有効牌
    // 試算（ゾーン・八連荘も入れて250回）：ふだんはツモ操作なし、ガチツモ局50%で、1局で流局して終わる割合6.64%、
    // 100連荘以上はおよそ1000回に1回（(1-0.0664)^100）。連荘は中央10・4分の3が19まで、8連荘以上60%、上がるまで約5巡で一定
    const RIG = {win: 0, adv: 0, gq: 0.5, gw: 0.9, ga: 0.9};
    const later = (ms, fn) => { S.next = {at: clock() + (S.bot && fake !== null ? Math.min(ms, 1) : ms), fn}; };

    function startChallenge() {
        W100.tell('start');
        // 前の挑戦で予定していた動き（流局の画面を出す等）は消す
        parts.length = 0;
        Object.assign(S, {streak: 0, score: 25000, kyoutaku: 0, bestThis: 0, bestThisName: '', yakuCount: {}, zone: false, zoneLeft: 0, zoneChain: 0, zoneMax: 0, next: null, fx: []});
        S.startBest = {streak: rec.bestStreak, total: rec.bestTotal};
        rec.plays++;
        saveRec();
        ['title', 'end', 'collect', 'win'].forEach(id => { $(id).hidden = true; });
        $('b-yaku').hidden = false;
        newHand();
    }

    // ゾーン（パチンコの ST のイメージ）：役満で上がると突入。決まった局数のあいだ役満の形の配牌がぐっと増え、
    // その間にまた役満で上がると「継続」で残りの局数が最初に戻る。何回つながったか（突入を1連目として）を「○連」と数える
    // 試算（node sim.js yk 重み 局数）：重み200で1局に役満を上がる割合は約4割。流局で挑戦が終わる分も入れて、5局のうちにつながる割合（継続率）は約74%
    const ZONE = {len: 5, weight: 200, base: 15};
    const PAAREN = 8;
    function newHand() {
        if (S.zone) {
            if (S.zoneLeft <= 0) {
                S.fx.push({text: 'ゾーン終了（' + S.zoneChain + '連）', t: clock(), kind: 'center'});
                S.zone = false;
            } else {
                S.zoneLeft--;
                S.fx.push({text: S.zoneLeft === 0 ? 'ラスト1局！' : 'ゾーン 残り' + (S.zoneLeft + 1) + '局', t: clock() + 500, kind: 'zone'});
            }
        }
        const d = MJ.luckyDeal(rnd, {yakuman: S.zone ? ZONE.weight : ZONE.base});
        S.dead = d.wall.slice(-14);
        S.live = d.wall.slice(0, -14);
        S.opp = [S.live.splice(0, 13), S.live.splice(0, 13), S.live.splice(0, 13)];
        S.rivers = [[], [], [], []];
        // 王牌：0〜3 嶺上牌、4〜8 ドラ表示（槓ドラ）、9〜13 裏ドラ表示
        S.doraInds = [S.dead[4]];
        S.uraInds = [S.dead[9]];
        S.melds = [];
        S.forbid = [];
        S.calls = [];
        S.noYaku = [];
        S.rinshan = false;
        const h = d.hand.slice();
        S.drawn = h.pop();
        S.hand = sortHand(h);
        Object.assign(S, {riichi: false, dbl: false, ippatsu: false, first: true, furitenRiichi: false, tempFuriten: false, riichiMode: false, waits: [], ronTile: null});
        S.dealAt = clock();
        S.winFx = null;
        S.fx.push({text: S.streak ? S.streak + '本場' : '東一局', t: clock(), kind: 'center'});
        // ガチツモ局かどうかを決める（客には見せない）
        S.gachi = rnd() < RIG.gq;
        if (S.streak === PAAREN - 1) S.fx.push({text: '上がれば八連荘！', t: clock() + 700, kind: 'zone'});
        click(0.3, 1800);
        myTurn();
    }

    // ------------------------------------------------------------ 和了の判定
    const doraKinds = () => S.doraInds.map(id => MJ.doraOf(kindOf(id)));
    const uraKinds = () => S.uraInds.map(id => MJ.doraOf(kindOf(id)));
    // 面子（鳴いた・暗槓した）。S.melds の1つ：{type: chi/pon/minkan/kakan/ankan, t: 's'/'k', k, kan, open, ids, called, from, added, at}
    const engineMelds = () => S.melds.map(m => ({t: m.t, k: m.k, kan: m.kan, open: m.open}));
    const menzen = () => !S.melds.some(m => m.open);
    const kanCount = () => S.melds.filter(m => m.kan).length;
    // ids：手の中の牌（面子にした分は S.melds）
    function evalWin(ids, winId, tsumo) {
        const kinds = ids.map(kindOf);
        if (!MJ.isComplete(MJ.counts(kinds), S.melds.length)) return null;
        return MJ.evaluate({
            kinds, win: kindOf(winId), tsumo, riichi: S.riichi && !S.dbl, doubleRiichi: S.dbl, ippatsu: S.ippatsu,
            // 嶺上牌が山の最後でも海底にはしない
            haitei: tsumo && S.live.length === 0 && !S.rinshan, houtei: !tsumo && S.live.length === 0, tenhou: tsumo && S.first,
            rinshan: tsumo && S.rinshan, melds: engineMelds(),
            // 八連荘：8回目の連続の上がり（7本場で上がる）は役満
            paarenchan: S.streak === PAAREN - 1,
            dora: doraKinds(), ura: uraKinds(), aka: ids.filter(isRed).length + S.melds.reduce((a, m) => a + m.ids.filter(isRed).length, 0)
        });
    }
    const full = () => S.hand.concat(S.drawn === null ? [] : [S.drawn]);

    // 自分の番：ツモ和了できるか、リーチできるか
    function myTurn() {
        S.mode = 'myturn';
        S.sel = -1;
        S.riichiMode = false;
        S.riichiInfo = null;
        S.forbid = [];
        S.tsumoRes = S.drawn === null ? null : evalWin(full(), S.drawn, true);
        // 天和のときは、リーチもカンも出さない（ツモだけ）
        const tenhou = !!S.tsumoRes && S.first;
        S.riichiChoices = [];
        if (!S.riichi && !tenhou && menzen()) {
            const all = full();
            all.forEach((id, i) => {
                const rest = all.filter((_, j) => j !== i);
                if (MJ.shanten(MJ.counts(rest.map(kindOf)), S.melds.length) === 0) S.riichiChoices.push(id);
            });
        }
        S.kanChoices = tenhou ? [] : kanOptions();
        // リーチ後は、和了もカンもできなければツモ切り。カンできるときは、引いた牌を押すとツモ切り
        if (S.riichi && !S.tsumoRes && !S.kanChoices.length) later(TEMPO.auto, () => discard(S.drawn));
        updateActions();
    }

    // カンできる牌の種類（暗槓と、ポンした牌に4枚目を足す加槓）。山の最後の牌ではできない。
    // リーチ後は引いた牌での暗槓だけで、待ちが変わるならできない
    function kanOptions() {
        if (S.drawn === null || kanCount() >= 4 || !S.live.length) return [];
        const c = MJ.counts(full().map(kindOf));
        const out = [];
        for (let k = 0; k < 34; k++) {
            const pon = S.melds.some(m => m.type === 'pon' && m.k === k);
            if (pon ? c[k] < 1 : c[k] !== 4) continue;
            if (S.riichi) {
                if (pon || kindOf(S.drawn) !== k) continue;
                const rest = S.hand.filter(id => kindOf(id) !== k).map(kindOf);
                if (MJ.waits(MJ.counts(rest), engineMelds().concat([k])).join() !== S.waits.join()) continue;
            }
            out.push(k);
        }
        return out;
    }
    function doKan(k) {
        if (S.mode !== 'myturn' || !S.kanChoices.includes(k)) return;
        const all = full();
        const pon = S.melds.find(m => m.type === 'pon' && m.k === k);
        if (pon) {
            // 加槓：ポンした3枚に4枚目を足す
            const id = all.find(x => kindOf(x) === k);
            Object.assign(pon, {type: 'kakan', kan: true, added: id, at: clock()});
            pon.ids.push(id);
            S.hand = sortHand(all.filter(x => x !== id));
        } else {
            const ids = all.filter(id => kindOf(id) === k);
            // 見せる2枚に赤ドラが入るように並べる（両はしの2枚は伏せる）
            const red = ids.filter(isRed), plain = ids.filter(id => !isRed(id));
            S.melds.push({type: 'ankan', t: 'k', k, kan: true, open: false, ids: [plain[0], ...red, ...plain.slice(1)], at: clock()});
            S.hand = sortHand(all.filter(id => kindOf(id) !== k));
        }
        S.drawn = null;
        S.fx.push({text: 'カン！', t: clock(), kind: 'kan'});
        rinshanDraw();
    }
    // カンのあと：槓ドラをめくり、嶺上牌を引く。王牌を14枚に保つため、山の最後の1枚が王牌に回る
    function rinshanDraw() {
        S.first = false;
        S.ippatsu = false;
        S.riichiMode = false;
        S.riichiInfo = null;
        const n = kanCount();
        S.doraInds.push(S.dead[4 + n]);
        S.uraInds.push(S.dead[9 + n]);
        S.live.pop();
        S.mode = 'kan';
        kanSound();
        buzz(30);
        updateActions();
        later(TEMPO.rinshan, () => {
            S.drawn = S.dead[n - 1];
            S.rinshan = true;
            S.drawAt = clock();
            click(0.25, 1600);
            myTurn();
        });
    }

    function discard(id) {
        if (S.mode !== 'myturn' || S.forbid.includes(kindOf(id)) || !full().includes(id)) return;
        const declaring = S.riichiMode && !S.riichi;
        if (S.riichi) S.ippatsu = false;
        const all = full();
        S.hand = sortHand(all.filter(x => x !== id));
        S.drawn = null;
        S.rivers[0].push({id, side: declaring, t: clock()});
        if (declaring) {
            S.riichi = true;
            S.dbl = S.first;
            S.ippatsu = true;
            S.score -= 1000;
            S.kyoutaku++;
            S.fx.push({text: S.dbl ? 'ダブルリーチ！' : 'リーチ！', t: clock(), kind: 'riichi'});
            riichiSound();
            buzz(30);
        } else click(0.5, 2400);
        S.first = false;
        S.riichiMode = false;
        S.riichiInfo = null;
        S.rinshan = false;
        S.tempFuriten = false;
        S.forbid = [];
        S.waits = MJ.waits(MJ.counts(S.hand.map(kindOf)), engineMelds());
        // 鳴いた手で、ロンしても役がない待ち
        S.noYaku = menzen() ? [] : S.waits.filter(w => !evalWin(S.hand.concat([w * 4 + 1]), w * 4 + 1, false));
        S.mode = 'opp';
        S.oppTurn = 0;
        updateActions();
        later(TEMPO.first, oppStep);
    }
    function furiten() {
        const mine = S.rivers[0].map(r => kindOf(r.id));
        return S.furitenRiichi || S.tempFuriten || S.waits.some(w => mine.includes(w));
    }

    // 相手の番：山から引いて1枚切る（上がらない）。その牌でロンできるか見る
    function oppStep() {
        if (!S.live.length) return ryukyoku();
        const p = S.oppTurn;
        const hand = S.opp[p];
        hand.push(S.live.shift());
        // なるべく孤立した牌を切る（字牌・端牌から）
        let pick = Math.floor(rnd() * hand.length);
        if (rnd() < 0.6) {
            const c = MJ.counts(hand.map(kindOf));
            let best = -1, bi = 0;
            hand.forEach((id, i) => {
                const k = kindOf(id);
                let iso = c[k] === 1 ? 4 : 0;
                if (k < 27) { if (!(k % 9 > 0 && c[k - 1]) && !(k % 9 < 8 && c[k + 1])) iso += 2; } else iso += 3;
                if (MJ.isYaochu(k)) iso += 1;
                if (iso > best) { best = iso; bi = i; }
            });
            pick = bi;
        }
        const id = hand.splice(pick, 1)[0];
        S.rivers[p + 1].push({id, side: false, t: clock()});
        click(0.35, 2200);
        const k = kindOf(id);
        const res = S.waits.includes(k) && !furiten() ? evalWin(S.hand.concat([id]), id, false) : null;
        // 鳴けるか（リーチ中と、山が残っていない最後の捨て牌では鳴けない）
        const calls = S.riichi || !S.live.length ? [] : callOptions(id, p + 1);
        if (res || calls.length) {
            S.mode = 'callwait';
            S.ronTile = id;
            S.ronFrom = p + 1;
            S.ronRes = res;
            S.calls = calls;
            updateActions();
            return;
        }
        afterOpp();
    }
    // 鳴ける形。チーは上家（左）の捨て牌だけ。鳴いたあと同じ牌・筋の牌は切れない（喰い替えなし）。切れる牌がなくなる鳴きは出さない
    function callOptions(id, from) {
        const k = kindOf(id);
        const c = MJ.counts(S.hand.map(kindOf));
        const out = [];
        const take = (kind, n) => S.hand.filter(x => kindOf(x) === kind).slice(0, n);
        const canDiscard = (use, forbid) => S.hand.some(x => !use.includes(x) && !forbid.includes(kindOf(x)));
        if (c[k] >= 2 && canDiscard(take(k, 2), [k])) out.push({type: 'pon', use: take(k, 2), forbid: [k]});
        if (c[k] >= 3 && kanCount() < 4) out.push({type: 'minkan', use: take(k, 3), forbid: []});
        if (from === 3 && k < 27) {
            const n = k % 9;
            for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
                if (n + a < 0 || n + b > 8 || !c[k + a] || !c[k + b]) continue;
                const use = [take(k + a, 1)[0], take(k + b, 1)[0]];
                const forbid = [k];
                if (a === -2 && n >= 3) forbid.push(k - 3);
                if (a === 1 && n <= 5) forbid.push(k + 3);
                if (canDiscard(use, forbid)) out.push({type: 'chi', use, forbid, seq: k + Math.min(a, 0)});
            }
        }
        return out;
    }
    function afterOpp() {
        S.oppTurn++;
        if (S.oppTurn < 3) later(S.riichi ? TEMPO.oppFast : TEMPO.opp, oppStep);
        else later(S.riichi ? TEMPO.oppFast : TEMPO.draw, myDraw);
    }
    function myDraw() {
        if (!S.live.length) return ryukyoku();
        const p = S.gachi ? {win: RIG.gw, adv: RIG.ga} : {win: RIG.win, adv: RIG.adv};
        MJ.rigDraw(rnd, S.live, S.hand.map(kindOf), S.melds.length, Object.assign(p, {exclude: S.noYaku}));
        S.drawn = S.live.shift();
        S.rinshan = false;
        S.drawAt = clock();
        click(0.25, 1600);
        myTurn();
    }
    function passCall() {
        if (S.mode !== 'callwait') return;
        // ロンできたのに見送ったらフリテン
        if (S.ronRes) {
            if (S.riichi) S.furitenRiichi = true;
            else S.tempFuriten = true;
        }
        S.calls = [];
        S.mode = 'opp';
        updateActions();
        afterOpp();
    }
    // 鳴く：捨て牌から取って面子にする。チー・ポンはそのまま1枚切る、明槓は嶺上牌を引く
    function doCall(opt) {
        if (S.mode !== 'callwait' || !S.calls.includes(opt)) return;
        const id = S.ronTile, from = S.ronFrom, k = kindOf(id);
        const rv = S.rivers[from];
        if (rv.length && rv[rv.length - 1].id === id) rv.pop();
        S.hand = sortHand(S.hand.filter(x => !opt.use.includes(x)));
        const base = {open: true, called: id, from, at: clock(), ids: opt.use.concat([id])};
        if (opt.type === 'chi') S.melds.push(Object.assign(base, {type: 'chi', t: 's', k: opt.seq, kan: false}));
        else S.melds.push(Object.assign(base, {type: opt.type, t: 'k', k, kan: opt.type === 'minkan'}));
        Object.assign(S, {ronTile: null, ronRes: null, calls: [], first: false, ippatsu: false, riichiMode: false, riichiInfo: null, tempFuriten: false});
        S.fx.push({text: {chi: 'チー！', pon: 'ポン！', minkan: 'カン！'}[opt.type], t: clock(), kind: opt.type === 'minkan' ? 'kan' : 'call'});
        if (opt.type === 'minkan') return rinshanDraw();
        kanSound();
        buzz(30);
        // 1枚切る番（ツモはしない）
        S.drawn = null;
        S.forbid = opt.forbid;
        S.mode = 'myturn';
        S.tsumoRes = null;
        S.riichiChoices = [];
        S.kanChoices = [];
        updateActions();
    }

    // ------------------------------------------------------------ 和了・流局
    // 満貫・跳満…のランク（文字の豪華さ、音、紙吹雪、揺れの強さに使う）
    const RANK = {'満貫': 1, '跳満': 2, '倍満': 3, '三倍満': 4, '数え役満': 5, '役満': 6, 'ダブル役満': 7, 'トリプル役満': 8, '四倍役満': 9, '五倍役満': 10, '六倍役満': 11};
    const LEVEL = {'': 0, '満貫': 1, '跳満': 2, '倍満': 3, '三倍満': 3, '数え役満': 4};
    function win(tsumo) {
        const res = tsumo ? S.tsumoRes : S.ronRes;
        if (!res) return;
        const winId = tsumo ? S.drawn : S.ronTile;
        const ids = tsumo ? full() : S.hand.concat([S.ronTile]);
        const honba = S.streak;
        const gain = res.total + honba * 300 + S.kyoutaku * 1000;
        S.score += gain;
        // 数え役満は、中の役もコレクションに数える
        const notDora = y => !DORA_LINES.includes(y.name);
        const names = isKazoe(res) ? res.yaku.filter(notDora).map(y => y.name).concat(['数え役満'])
            : res.yakuman.length ? res.yakuman.map(y => y.name) : res.yaku.filter(notDora).map(y => y.name);
        // この挑戦で初めての役（コレクションは1回の挑戦ごと）
        const newOnes = names.filter(n => !S.yakuCount[n]);
        names.forEach(n => { S.yakuCount[n] = (S.yakuCount[n] || 0) + 1; });
        const got = Object.keys(S.yakuCount).length;
        if (got > rec.bestCollect) { rec.bestCollect = got; rec.bestCollectSet = Object.keys(S.yakuCount); }
        if (newOnes.length) S.collectPopAt = clock();
        rec.wins++;
        // 役満（数え役満は除く）で上がるとゾーン突入。ゾーン中なら継続して、残りの局数が最初に戻る
        let zoneUp = 0;
        if (res.yakuman.length && res.yakuman[0].name !== '数え役満') {
            rec.yakuman++;
            if (S.zone) S.zoneChain++;
            else { S.zone = true; S.zoneChain = 1; }
            S.zoneLeft = ZONE.len;
            S.zoneMax = Math.max(S.zoneMax, S.zoneChain);
            rec.bestZone = Math.max(rec.bestZone || 0, S.zoneChain);
            zoneUp = S.zoneChain;
        }
        const pts = res.total + honba * 300;
        if (pts > rec.bestHand) { rec.bestHand = pts; rec.bestHandName = (res.label || (res.han + '翻')); }
        if (res.han > rec.bestHan) rec.bestHan = res.han;
        if (pts > S.bestThis) { S.bestThis = pts; S.bestThisName = res.label || (res.han + '翻' + res.fu + '符'); }
        saveRec();
        S.lastWin = {res, tsumo, winId, ids, riichi: S.riichi || S.dbl, melds: S.melds.map(m => Object.assign({}, m, {ids: m.ids.slice()})), honba, kyoutaku: S.kyoutaku, gain, newOnes, zoneUp};
        S.kyoutaku = 0;
        S.mode = 'win';
        // 演出の強さ：0 満貫未満、1 満貫、2 跳満、3 倍満・三倍満、4 数え役満、5 役満
        const level = res.yakuman.length ? (res.yakuman[0].name === '数え役満' ? 4 : 5) : LEVEL[res.label] || 0;
        S.lastWin.level = level;
        S.lastWin.rank = RANK[res.label] || 0;
        S.fx.push({text: tsumo ? 'ツモ！' : 'ロン！', t: clock(), kind: 'win', level});
        S.winFx = {t: clock(), level, tsumo, from: tsumo ? null : S.riverPos[S.ronFrom] || null, burst: false, fireworks: 0};
        S.flash = {color: '#fff7d6', a: RM ? 0.15 : 0.6, t: clock(), life: 420};
        S.shake = 10 + level * 3;
        declareSound(level);
        buzz(level >= 2 ? [40, 40, 80] : 40);
        // 手牌が端から順に跳ねるときのパラララ
        if (!S.bot) ids.forEach((_, i) => S.winTimers.push(setTimeout(() => click(0.22, 1500 + i * 130), 300 + i * 30)));
        updateActions();
        later(S.bot ? 1 : level >= 4 ? 1750 : 1250, showWin);
    }

    // 数え役満は役とドラをずらっと並べてから、合計の翻数と「数え役満」を出す
    const isKazoe = r => r.yakuman.length > 0 && r.yakuman[0].name === '数え役満';
    const DORA_LINES = ['ドラ', '赤ドラ', '裏ドラ'];
    const winLines = w => {
        const r = w.res;
        if (r.yakuman.length && !isKazoe(r)) return r.yakuman.map(y => [y.name, y.mult === 2 ? 'ダブル役満' : y.mult > 2 ? y.mult + '倍役満' : '役満']);
        const lines = r.yaku.map(y => [y.name, y.han + '翻']);
        // リーチで裏ドラが乗らなかったときも「裏ドラ 0翻」と出す
        if (w.riichi && !r.yaku.some(y => y.name === '裏ドラ')) lines.push(['裏ドラ', '0翻']);
        return lines;
    };
    // ドラ表示牌を牌の絵で並べ、横に本当のドラを書く。裏ドラ（リーチのときだけ）は伏せておいて、あとでめくる
    function tileCanvas(id, back) {
        const c = document.createElement('canvas');
        const tw = 24, th = tw * 1.38;
        c.width = 52;
        c.height = 76;
        c.className = back ? 'back' : 'face';
        const x = c.getContext('2d');
        x.scale(2, 2);
        drawTile(x, 1, 1, tw, th, id, {back});
        return c;
    }
    function buildDora(w) {
        const box = $('win-dora');
        box.textContent = '';
        const row = (cap, inds, ura) => {
            const div = document.createElement('div');
            div.className = 'dora-row' + (ura ? ' ura' : '') + (!ura && w.res.yaku.some(y => y.name === 'ドラ') ? ' hit' : '');
            const c = document.createElement('span');
            c.textContent = cap;
            div.appendChild(c);
            inds.forEach(id => {
                const t = document.createElement('span');
                t.className = 'dt' + (ura ? '' : ' open');
                t.append(tileCanvas(id, true), tileCanvas(id, false));
                div.appendChild(t);
            });
            const to = document.createElement('span');
            to.className = 'to';
            to.textContent = '→ ' + inds.map(id => MJ.name(MJ.doraOf(kindOf(id)))).join('・');
            div.appendChild(to);
            box.appendChild(div);
        };
        row('ドラ表示', S.doraInds, false);
        if (w.riichi) row('裏ドラ表示', S.uraInds, true);
    }
    // 裏ドラを1枚ずつめくる。乗っていたら光らせる
    function openUra(quiet) {
        const tiles = [...document.querySelectorAll('#win-dora .ura .dt')];
        tiles.forEach((t, i) => {
            const open = () => { t.classList.add('open'); if (!quiet) click(0.45, 2600); };
            if (quiet) open(); else S.winTimers.push(setTimeout(open, i * 140));
        });
        const done = () => {
            const r = document.querySelector('#win-dora .ura');
            if (!r || !(S.lastWin.res.ura > 0)) return;
            r.classList.add('hit');
            if (quiet) return;
            newYakuSound();
            const p = rel(r.querySelector('.to'));
            burst(p.x, p.y, 30, 1, 0.8);
        };
        if (quiet) done(); else S.winTimers.push(setTimeout(done, tiles.length * 140 + 250));
    }
    // 結果の画面の中の場所（#fx に粒を出すため）
    function rel(el) {
        const a = el.getBoundingClientRect();
        const [x, y] = toLocal(a.left + a.width / 2, a.top + a.height / 2);
        return {x, y};
    }
    function clearWinTimers() {
        S.winTimers.forEach(clearTimeout);
        S.winTimers = [];
    }
    // 結果の画面：役を1つずつ → 翻と符 → 満貫などの文字を叩きつける → 点数をカウントアップ → 次へのボタン。タップで最後まで飛ばせる
    function showWin() {
        const w = S.lastWin;
        const r = w.res;
        const lv = w.level || 0;
        clearWinTimers();
        S.winDone = false;
        S.winSlammed = false;
        $('win').className = 'panel lv' + lv;
        // 役満から上は文字の後ろに飾り（ランクが上がるごとに重ねる）
        let g = '';
        for (let i = 6; i <= Math.min(w.rank || 0, 11); i++) g += ' g' + i;
        $('win-labwrap').className = 'lab-wrap' + g;
        $('win-kind').textContent = w.tsumo ? 'ツモ' : 'ロン';
        const lab = $('win-label');
        lab.textContent = r.label || '';
        lab.className = 'label' + (w.rank ? ' rk' + w.rank : '');
        // 五倍・六倍役満は1文字ずつ跳ねる
        if (w.rank >= 10) {
            lab.classList.add('split');
            lab.textContent = '';
            [...r.label].forEach((ch, i) => {
                const sp = document.createElement('span');
                sp.textContent = ch;
                sp.style.animationDelay = '0s, ' + (i * 0.07) + 's';
                lab.appendChild(sp);
            });
        }
        drawWinHand(w);
        buildDora(w);
        $('win-yaku').textContent = '';
        const lines = winLines(w);
        // 役が多いときは列を増やして詰める（数え役満でもスクロールせずに全部並ぶように）
        $('win-yaku').className = lines.length > 6 ? 'many' : '';
        $('win-fu').className = 'fu' + (isKazoe(r) ? ' kazoe' : '');
        $('win-fu').textContent = r.yakuman.length && !isKazoe(r) ? '' : (r.han + '翻' + (r.label && r.han >= 5 ? '' : ' ' + r.fu + '符'));
        $('win-points').textContent = '+0';
        $('win-total').textContent = '持ち点 ' + S.score.toLocaleString('ja-JP');
        setNum($('win-streak'), S.streak, '連荘');
        const best = $('win-best');
        best.className = 'detail';
        best.textContent = '最高 ' + rec.bestStreak + ' 連荘';
        // 内訳：役の点（本場を含めない）＋本場＋供託 ＝ 獲得
        const yen = n => n.toLocaleString('ja-JP');
        const parts = [w.tsumo ? yen(r.each) + 'オール（' + yen(r.total) + '点）' : yen(r.total) + '点'];
        if (w.honba) parts.push('＋ ' + w.honba + '本場 ' + yen(w.honba * 300));
        if (w.kyoutaku) parts.push('＋ 供託 ' + yen(w.kyoutaku * 1000));
        $('win-break').textContent = parts.join('　');
        const z = $('win-zone');
        z.textContent = w.zoneUp === 1 ? 'ゾーン突入！　次の' + ZONE.len + '局は役満が出やすい'
            : w.zoneUp ? 'ゾーン継続！　' + w.zoneUp + '連　残り' + ZONE.len + '局に戻る' : '';
        z.hidden = !w.zoneUp;
        const bn = $('b-next');
        bn.textContent = '次の局へ';
        const sm = document.createElement('small');
        sm.textContent = (S.streak + 1) + '本場';
        bn.appendChild(sm);
        ['win-fu', 'win-stats', 'win-break', 'win-zone', 'win-next'].forEach(id => $(id).classList.add('wait'));
        $('win-skip').hidden = S.bot;
        $('win').scrollTop = 0;
        $('win').querySelector('.main').scrollTop = 0;
        $('win').hidden = false;
        lab.style.fontSize = '';
        fitWin(lines);
        // 最後に出す点数と連荘の数で、枠に入る文字の大きさを決めておく
        // 「ツモ」と並べて入りきらない長いランク（トリプル役満など）は文字を小さくする
        const room = lab.closest('.head').clientWidth - $('win-kind').offsetWidth - 24;
        if (room > 0 && lab.scrollWidth > room) lab.style.fontSize = Math.floor(parseFloat(getComputedStyle(lab).fontSize) * room / lab.scrollWidth) + 'px';
        fitBig($('win-points'), () => { $('win-points').textContent = '+' + w.gain.toLocaleString('ja-JP'); });
        fitBig($('win-streak'), () => setNum($('win-streak'), S.streak + 1, '連荘'));
        $('win-points').textContent = '+0';
        setNum($('win-streak'), S.streak, '連荘');
        if (S.bot) return finishWin(true);
        const at = (ms, fn) => S.winTimers.push(setTimeout(fn, ms));
        let t = 220;
        // リーチのときは、まず裏ドラをめくる
        if (w.riichi) { at(t, () => openUra(false)); t += S.uraInds.length * 140 + 450; }
        lines.forEach((ln, i) => { at(t, () => addYakuLine(ln, i, false)); t += 240; });
        if (w.newOnes.length) at(t, newYakuSound);
        at(t, () => $('win-fu').classList.remove('wait'));
        t += 260;
        if (r.label) { at(t, () => slamLabel(false)); t += 650; }
        at(t, () => countPoints(lv >= 4 ? 1400 : 900));
    }
    function yakuLi([n, h]) {
        const li = document.createElement('li');
        if (S.lastWin.newOnes.includes(n)) li.className = 'new';
        const a = document.createElement('span');
        a.textContent = n;
        const b = document.createElement('span');
        b.textContent = h;
        li.append(a, b);
        return li;
    }
    // 役を全部並べた最後の姿（隠してある点数やゾーンも場所は取っている）で測り、
    // 役の一覧が中でスクロールしたり、画面からはみ出したりしなくなるまで、文字と牌の絵を5%ずつ小さくする
    // 開くとき（lines あり）は 1 から測る。出し終えたとき（lines なし）は、並んだ本物で念のためもう一度測り、足りなければ続けて縮める
    function fitWin(lines) {
        const win = $('win'), main = win.querySelector('.main'), ul = $('win-yaku');
        const temp = !!lines;
        if (temp) {
            ul.textContent = '';
            lines.forEach(ln => ul.appendChild(yakuLi(ln)));
            win.style.setProperty('--k', 1);
        }
        // 演出の拡大（判子・点数の跳ね・ランクの叩きつけ）で見かけの大きさが変わっても惑わされないよう、配置の値（offset）で測る
        const span = el => {
            const cs = [...el.children].filter(c => c.offsetParent !== null);
            return cs.length ? Math.max(...cs.map(c => c.offsetTop + c.offsetHeight)) - Math.min(...cs.map(c => c.offsetTop)) : 0;
        };
        const over = () => {
            // 上下の詰め物（::before / ::after）との間のすき間2つ分も足す
            if (span(main) + 2 * (parseFloat(getComputedStyle(main).rowGap) || 0) > main.clientHeight - 1) return true;
            // 横のはみ出しは、演出の始まる前（開くとき）だけ測る
            if (temp && main.scrollWidth > main.clientWidth + 1) return true;
            const bottom = Math.max(...['win-stats', 'win-next'].map(id => $(id).offsetTop + $(id).offsetHeight));
            return bottom > win.clientHeight - parseFloat(getComputedStyle(win).paddingBottom) + 1;
        };
        let k = parseFloat(win.style.getPropertyValue('--k')) || 1;
        while (k > 0.6 && over()) {
            k = Math.round((k - 0.05) * 100) / 100;
            win.style.setProperty('--k', k);
        }
        if (temp) ul.textContent = '';
    }
    function addYakuLine([n, h], i, quiet) {
        const li = yakuLi([n, h]);
        li.classList.add('stamp');
        $('win-yaku').appendChild(li);
        if (quiet) return;
        stampSound(i);
        const p = rel(li);
        burst(p.x, p.y, 10, S.lastWin.level, 0.5);
    }
    function slamLabel(quiet) {
        if (S.winSlammed) return;
        S.winSlammed = true;
        const lv = S.lastWin.level, rk = S.lastWin.rank || 0;
        const lab = $('win-label');
        lab.classList.add('slam');
        $('win-labwrap').classList.add('on');
        if (quiet) return;
        const panel = $('win');
        if (rk >= 11) panel.classList.add('strobe2');
        else if (rk >= 10) panel.classList.add('strobe');
        const shake = () => {
            panel.classList.remove('shake');
            void panel.offsetWidth;
            panel.classList.add('shake');
        };
        shake();
        slamSound(rk);
        buzz(rk >= 3 ? [40, 40, 90] : 50);
        const p = rel(lab);
        burst(p.x, p.y, 40 + rk * 20, lv, 1 + rk * 0.08);
        if (rk >= 1) confetti(Math.min(240, 30 + rk * 25), lv);
        // 四倍役満から上は、結果の画面が出ている間も飾りを出し続ける（六倍役満は閉じるまで）
        if (rk >= 9) {
            S.labelFx = {rank: rk, x: p.x, y: p.y, w: lab.offsetWidth, until: clock() + (rk >= 11 ? 1e9 : rk >= 10 ? 6000 : 3500), spark: 0, bolt: 0, fw: 0, quake: clock()};
        }
        // ダブル役満は2回、トリプル役満は3回…六倍役満は6回、叩きつける
        for (let i = 1; i <= Math.max(0, rk - 6); i++) {
            S.winTimers.push(setTimeout(() => {
                shake();
                if (soundOn()) boom(ac.currentTime, 0.45);
                buzz(60);
                burst(p.x + (Math.random() - 0.5) * 160, p.y + (Math.random() - 0.5) * 40, 70, 5, 1.4);
            }, i * 330));
        }
    }
    function countPoints(dur) {
        const w = S.lastWin, el = $('win-points');
        $('win-stats').classList.remove('wait');
        $('win-break').classList.remove('wait');
        const t0 = performance.now();
        let lastTick = 0;
        const step = () => {
            if (S.winDone) return;
            const now = performance.now();
            const k = Math.min(1, (now - t0) / dur);
            el.textContent = '+' + Math.round(w.gain * (1 - Math.pow(1 - k, 3))).toLocaleString('ja-JP');
            if (k < 1 && now - lastTick > 65) { lastTick = now; countTick(k); }
            if (k < 1) requestAnimationFrame(step);
            else finishWin(false);
        };
        step();
    }
    // 出していないものを全部出して終える（instant：試しに遊ぶ人のとき、音も粒も出さない）
    function finishWin(instant) {
        if (S.winDone) return;
        S.winDone = true;
        clearWinTimers();
        const w = S.lastWin, r = w.res;
        const lines = winLines(w);
        if (w.riichi) openUra(true);
        for (let i = $('win-yaku').children.length; i < lines.length; i++) addYakuLine(lines[i], i, true);
        if (r.label) slamLabel(instant);
        ['win-fu', 'win-stats', 'win-break', 'win-zone', 'win-next'].forEach(id => $(id).classList.remove('wait'));
        const el = $('win-points');
        el.textContent = '+' + w.gain.toLocaleString('ja-JP');
        $('win-skip').hidden = true;
        // 連荘の数を1つ進める。点数のあと少し遅らせて、別の見せ場にする
        const flip = () => {
            const n = S.streak + 1, se = $('win-streak');
            setNum(se, n, '連荘');
            if (n > rec.bestStreak) { const b = $('win-best'); b.className = 'detail rec'; b.textContent = '記録更新！'; }
            fitWin();
            if (instant) return;
            se.classList.remove('pump');
            void se.offsetWidth;
            se.classList.add('pump');
            streakSound(n);
            const q = rel(se);
            burst(q.x, q.y, 36, STREAK_COLORS, 0.9);
        };
        if (instant) return flip();
        S.winTimers.push(setTimeout(flip, 320));
        // 画面に入りきらないときは、出し終わったあとで下までゆっくり送って「次の局へ」を見せる
        S.winTimers.push(setTimeout(() => revealBottom($('win')), 900));
        el.classList.remove('pump');
        void el.offsetWidth;
        el.classList.add('pump');
        finishChime(w.level);
        const p = rel(el);
        burst(p.x, p.y, 30 + w.level * 15, w.level, 0.9);
        if (w.zoneUp) { const z = rel($('win-zone')); burst(z.x, z.y, 40, 5, 0.9); }
    }

    // 次の局が天和なら、ボタンを押した瞬間にプチュンと暗転してから見せる
    function puchun() {
        const bo = $('blackout');
        clearTimeout(S.blackoutTimer);
        bo.classList.remove('out');
        bo.hidden = false;
        void bo.offsetWidth;
        puchunSound();
        buzz(20);
        S.blackoutTimer = setTimeout(() => {
            bo.classList.add('out');
            revealSound();
            buzz([30, 40, 30]);
            S.flash = {color: '#ffffff', a: RM ? 0.2 : 0.7, t: clock(), life: 500};
            S.blackoutTimer = setTimeout(() => { bo.hidden = true; bo.classList.remove('out'); }, 560);
        }, 1300);
    }
    function nextHand() {
        clearWinTimers();
        S.winDone = true;
        parts.length = 0;
        bolts.length = 0;
        S.labelFx = null;
        fxFlash = null;
        $('win').hidden = true;
        S.streak++;
        if (S.streak > rec.bestStreak) { rec.bestStreak = S.streak; saveRec(); }
        newHand();
        if (!S.bot && S.tsumoRes && S.first) puchun();
    }

    function ryukyoku() {
        S.mode = 'end';
        S.drawn = null;
        updateActions();
        S.fx.push({text: '流局', t: clock(), kind: 'center'});
        sadSound();
        if (S.score > rec.bestTotal) rec.bestTotal = S.score;
        saveRec();
        later(S.bot ? 1 : 1400, showEnd);
    }
    // 結果の画面が縦に入りきらないとき、下まで送ってボタンを見せる（下の余白の分だけ、ボタンは画面の下の端より上に来る）
    function revealBottom(panel) {
        if (panel.hidden || panel.scrollHeight <= panel.clientHeight + 2) return;
        panel.scrollTo({top: panel.scrollHeight, behavior: RM ? 'auto' : 'smooth'});
        // ゆっくり送る動きが止まる端末もあるので、少しあとで必ず下に合わせる
        setTimeout(() => { if (!panel.hidden) panel.scrollTop = panel.scrollHeight; }, 700);
    }
    // 大きい数字が枠からはみ出すときだけ、文字を小さくする（fill で最後に出す数字を入れて測る。カウントアップ中もその大きさのまま）
    function fitBig(el, fill) {
        el.style.fontSize = '';
        fill();
        const room = el.parentElement.clientWidth - 14, w = el.scrollWidth;
        if (room > 0 && w > room) el.style.fontSize = Math.floor(parseFloat(getComputedStyle(el).fontSize) * room / w) + 'px';
    }
    // 数字と小さい単位（「5連荘」「73,000点」）
    function setNum(el, n, unit) {
        el.textContent = typeof n === 'number' ? n.toLocaleString('ja-JP') : n;
        const sm = document.createElement('small');
        sm.textContent = unit;
        el.appendChild(sm);
    }
    // 挑戦おわり：連荘と持ち点を並べて大きく出し、両方カウントアップ。記録を超えたほうに「記録更新！」
    function showEnd() {
        W100.tell('end');
        const start = S.startBest || {streak: 0, total: 0};
        const recStreak = S.streak > 0 && S.streak > start.streak;
        const recScore = S.score > start.total;
        const es = $('end-streak'), ec = $('end-score'), bs = $('end-best-streak'), bc = $('end-best-score');
        setNum(es, 0, '連荘');
        setNum(ec, 0, '点');
        bs.className = bc.className = 'detail';
        bs.textContent = '最高 ' + rec.bestStreak + ' 連荘';
        bc.textContent = '最高 ' + rec.bestTotal.toLocaleString('ja-JP') + '点';
        const got = Object.keys(S.yakuCount).length;
        const lines = [
            '集めた役 ' + got + ' / ' + MJ.YAKU.length + '種類' + (got > 0 && got >= rec.bestCollect ? '（最多更新！）' : '（最多 ' + rec.bestCollect + '）'),
            ...(S.zoneMax ? ['ゾーン 最高 ' + S.zoneMax + '連'] : []),
            S.bestThis ? 'この挑戦の最高打点 ' + S.bestThis.toLocaleString('ja-JP') + '点（' + S.bestThisName + '）' : 'この挑戦は上がりなし'
        ];
        const d = $('end-detail');
        d.textContent = '';
        const vs = W100.versus(S.streak, '連荘');
        if (vs) lines.unshift(vs);
        lines.forEach(l => { const div = document.createElement('div'); div.textContent = l; d.appendChild(div); });
        $('end').scrollTop = 0;
        $('end').hidden = false;
        fitBig(es, () => setNum(es, S.streak, '連荘'));
        fitBig(ec, () => setNum(ec, S.score, '点'));
        setNum(es, 0, '連荘');
        setNum(ec, 0, '点');
        const done = () => {
            setNum(es, S.streak, '連荘');
            setNum(ec, S.score, '点');
            if (recStreak) { bs.className = 'detail rec'; bs.textContent = '記録更新！'; }
            if (recScore) { bc.className = 'detail rec'; bc.textContent = '記録更新！'; }
            if (S.bot) return;
            [es, ec].forEach(e => { e.classList.remove('pump'); void e.offsetWidth; e.classList.add('pump'); });
            finishChime(recStreak || recScore ? 4 : 1);
            const a = rel(es), b = rel(ec);
            burst(a.x, a.y, recStreak ? 60 : 25, STREAK_COLORS, 1);
            burst(b.x, b.y, recScore ? 60 : 25, 1, 1);
            if (recStreak || recScore) confetti(90, 1);
            setTimeout(() => revealBottom($('end')), 700);
        };
        if (S.bot) return done();
        const t0 = performance.now(), dur = 1000;
        let lastTick = 0;
        const step = () => {
            if ($('end').hidden) return;
            const now = performance.now();
            const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
            setNum(es, Math.round(S.streak * e), '連荘');
            setNum(ec, Math.round(S.score * e), '点');
            if (k < 1 && now - lastTick > 65) { lastTick = now; countTick(k); }
            if (k < 1) requestAnimationFrame(step);
            else done();
        };
        step();
    }

    // ------------------------------------------------------------ コレクション
    // which = 'run'（いまの挑戦で集めた役）/ 'best'（1回でいちばん多く集めた回）
    function showCollect(which) {
        const run = which === 'run';
        const counts = run ? S.yakuCount : Object.fromEntries((rec.bestCollectSet || []).map(n => [n, 1]));
        $('collect-title').textContent = run ? 'この挑戦で集めた役' : '1回で集めた役の最高記録';
        const grid = $('collect-grid');
        grid.textContent = '';
        let got = 0;
        MJ.YAKU.forEach(y => {
            const n = counts[y.name] || 0;
            if (n) got++;
            const div = document.createElement('div');
            div.className = 'yk' + (n ? ' got' : '') + (y.han.includes('役満') ? ' ym' : '');
            div.textContent = n ? y.name : '？？？';
            const s = document.createElement('small');
            s.textContent = y.han + (n && run ? '・' + n + '回' : '');
            div.appendChild(s);
            grid.appendChild(div);
        });
        $('collect-count').textContent = got + ' / ' + MJ.YAKU.length + ' 種類' + (got === MJ.YAKU.length ? '　コンプリート！' : '');
        const t = $('collect-trophy');
        t.textContent = '';
        [['1回で集めた役の最多', rec.bestCollect + ' / ' + MJ.YAKU.length + ' 種類'], ['最大連荘', rec.bestStreak + ' 連荘'],
            ['最高打点', rec.bestHand ? rec.bestHand.toLocaleString('ja-JP') + '点（' + rec.bestHandName + '）' : '-'],
            ['最高翻数', rec.bestHan ? rec.bestHan + '翻' : '-'], ['役満', rec.yakuman + ' 回'], ['ゾーン最高', rec.bestZone ? rec.bestZone + '連' : '-'], ['最高の持ち点', rec.bestTotal ? rec.bestTotal.toLocaleString('ja-JP') + '点' : '-'],
            ['上がった回数', rec.wins + ' 回'], ['挑戦した回数', rec.plays + ' 回']].forEach(([a, b]) => {
            const x = document.createElement('span');
            x.textContent = a;
            const y = document.createElement('b');
            y.textContent = b;
            t.append(x, y);
        });
        $('collect').hidden = false;
    }
    function titleRecords() {
        if (W100.rival) $('title-rival').textContent = '相手の記録 ' + W100.record;
        $('title-rival').hidden = !W100.rival;
        $('title-records').textContent = rec.plays ? `最大 ${rec.bestStreak} 連荘・最高打点 ${rec.bestHand.toLocaleString('ja-JP')}点・1回で集めた役 ${rec.bestCollect}/${MJ.YAKU.length}` : '';
    }

    // ------------------------------------------------------------ ボタン
    const bT = $('b-tsumo'), bR = $('b-ron'), bQ = $('b-riichi'), bP = $('b-pass');
    function updateActions() {
        bT.hidden = !(S.mode === 'myturn' && S.tsumoRes);
        bT.classList.toggle('tenhou', !!(S.mode === 'myturn' && S.tsumoRes && S.first));
        bR.hidden = !(S.mode === 'callwait' && S.ronRes);
        bP.hidden = S.mode !== 'callwait';
        bQ.hidden = !(S.mode === 'myturn' && !S.riichi && S.riichiChoices && S.riichiChoices.length);
        bQ.classList.toggle('on', S.riichiMode);
        bQ.textContent = S.riichiMode ? 'やめる' : 'リーチ';
        const box = $('actions');
        box.querySelectorAll('.b-kan, .b-call').forEach(b => b.remove());
        const add = (cls, text, fn) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = cls;
            b.textContent = text;
            b.addEventListener('click', fn);
            box.insertBefore(b, bP);
        };
        const ks = S.mode === 'myturn' ? S.kanChoices || [] : [];
        ks.forEach(k => add('b-kan', ks.length > 1 ? 'カン ' + MJ.name(k) : 'カン', () => doKan(k)));
        // 鳴き：チーが何通りもあるときは並びを数字で出す（例：チー 345）
        const cs = S.mode === 'callwait' ? S.calls : [];
        const chis = cs.filter(o => o.type === 'chi').length;
        cs.forEach(o => add(o.type === 'minkan' ? 'b-kan' : 'b-call',
            o.type === 'chi' ? (chis > 1 ? 'チー ' + [0, 1, 2].map(i => (o.seq + i) % 9 + 1).join('') : 'チー') : o.type === 'pon' ? 'ポン' : 'カン',
            () => doCall(o)));
    }
    // ボタンの下のふちを手牌のすぐ上にそろえる（折り返すと上に伸びる）
    // ボタンは手牌の上の右寄せ。下のふちを「聴牌　待ち…」の行の上にそろえる（折り返すと上に伸びる）
    function layoutActions() {
        const L = layout();
        const a = $('actions');
        a.style.bottom = Math.round(H - L.handY + 24) + 'px';
        a.style.maxWidth = Math.round(L.PW * 0.62) + 'px';
    }
    bT.addEventListener('click', () => win(true));
    bR.addEventListener('click', () => win(false));
    bP.addEventListener('click', passCall);
    bQ.addEventListener('click', () => {
        S.riichiMode = !S.riichiMode;
        S.riichiInfo = S.riichiMode ? riichiInfo() : null;
        updateActions();
    });

    // リーチで切れる牌ごとの待ちと残り枚数（見えている牌を引いた数）。フリテンになるものは下に回す
    function riichiInfo() {
        const all = full();
        const seen = new Array(34).fill(0);
        all.forEach(id => { seen[kindOf(id)]++; });
        S.melds.forEach(m => m.ids.forEach(id => { seen[kindOf(id)]++; }));
        S.rivers.forEach(rv => rv.forEach(r => { seen[kindOf(r.id)]++; }));
        S.doraInds.forEach(id => { seen[kindOf(id)]++; });
        const mine = S.rivers[0].map(r => kindOf(r.id));
        // 同じ種類なら、赤ドラでないほうを切る
        const byKind = new Map();
        for (const id of S.riichiChoices) {
            const cur = byKind.get(kindOf(id));
            if (cur === undefined || (isRed(cur) && !isRed(id))) byKind.set(kindOf(id), id);
        }
        const rows = [];
        for (const [k, id] of byKind) {
            const rest = all.filter(x => x !== id).map(kindOf);
            const ws = MJ.waits(MJ.counts(rest), engineMelds());
            const left = ws.reduce((a, w) => a + Math.max(0, 4 - seen[w]), 0);
            const furi = ws.some(w => mine.includes(w) || w === k);
            rows.push({id, k, waits: ws, left, furiten: furi});
        }
        rows.sort((a, b) => (a.furiten - b.furiten) || (b.left - a.left) || (a.k - b.k));
        return rows;
    }
    $('b-start').addEventListener('click', () => { audio(); startChallenge(); });
    $('b-again').addEventListener('click', startChallenge);
    $('b-next').addEventListener('click', nextHand);
    // 結果の画面をタップすると、演出を飛ばして最後まで出す
    $('win').addEventListener('pointerdown', e => {
        if (e.target.closest('button') || S.winDone) return;
        finishWin(false);
    });
    $('b-collect1').addEventListener('click', () => showCollect('best'));
    $('b-collect2').addEventListener('click', () => showCollect('run'));
    $('b-yaku').addEventListener('click', () => showCollect('run'));
    $('b-close').addEventListener('click', () => { $('collect').hidden = true; titleRecords(); });
    // シェアの URL に入れる、最高打点の名前の番号（web100 のサーバー側 MahjongResult と同じ並び）
    const SHARE_LABELS = ['', '満貫', '跳満', '倍満', '三倍満', '数え役満', '役満', 'ダブル役満', 'トリプル役満', '四倍役満', '五倍役満', '六倍役満'];
    const shareCode = () => { const i = Math.max(0, SHARE_LABELS.indexOf(S.bestThisName)), m = /^(\d+)翻(\d+)符$/.exec(S.bestThisName) || [0, 0, 0]; return [S.streak, S.bestThis, i, m[1], m[2]].join('-'); };
    $('b-share').addEventListener('click', () => {
        W100.tell('share');
        const text = 'ツキまくり麻雀で ' + S.streak + '連荘！ 最高打点 ' + S.bestThis.toLocaleString('ja-JP') + '点' + (S.bestThisName ? '（' + S.bestThisName + '）' : '');
        window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(W100.url ? W100.url(shareCode()) : (document.querySelector('link[rel=canonical]') || location).href.split(/[?#]/)[0]), '_blank', 'noopener');
    });

    // ------------------------------------------------------------ 手牌の操作
    // マウスは、押した牌が持ち上がり、そのまま離すと切る。
    // 指（スマホ）は、1回目のタップで持ち上がり、同じ牌をもう一度タップすると切る（押し間違えて切らないように）。
    // リーチの一覧の行は大きいので、指でも1回で切る
    function tileAt(x, y) {
        const rects = S.handRects || [];
        for (const r of rects) if (x >= r.x && x <= r.x + r.w && y >= r.y - r.w * 0.6 && y <= r.y + r.h + 8) return {id: r.id, row: false};
        for (const r of S.riichiRows || []) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return {id: r.id, row: true};
        return null;
    }
    const canTap = id => S.mode === 'myturn' && (S.riichi ? id === S.drawn && !S.tsumoRes && S.kanChoices.length > 0 : (!S.riichiMode || S.riichiChoices.includes(id)) && !S.forbid.includes(kindOf(id)));
    const point = e => toLocal(e.clientX, e.clientY);
    cv.addEventListener('pointerdown', e => {
        e.preventDefault();
        audio();
        if (S.mode === 'win' && $('win').hidden && S.next) {
            const fn = S.next.fn;
            S.next = null;
            fn();
            return;
        }
        const hit = tileAt(...point(e));
        S.press = hit && canTap(hit.id) ? hit.id : -1;
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* なにもしない */ }
    });
    cv.addEventListener('pointermove', e => {
        if (S.press === -1 && !e.buttons) return;
        if (!e.buttons && e.pointerType === 'mouse') return;
        const hit = tileAt(...point(e));
        S.press = hit && canTap(hit.id) ? hit.id : -1;
    });
    cv.addEventListener('pointerup', e => {
        const hit = tileAt(...point(e));
        if (S.press !== -1 && hit && hit.id === S.press) {
            if (e.pointerType === 'mouse' || hit.row || S.sel === hit.id) {
                if (S.sel === hit.id) S.selHints++;
                S.sel = -1;
                discard(hit.id);
            } else {
                S.sel = hit.id;
                S.selAt = clock();
                click(0.25, 1800);
            }
        } else if (!hit) S.sel = -1;
        S.press = -1;
    });
    cv.addEventListener('pointercancel', () => { S.press = -1; });

    // ------------------------------------------------------------ 試しに遊ぶ人（確かめる用）
    function botAct() {
        if (S.mode === 'myturn') {
            if (S.tsumoRes) return win(true);
            if (S.kanChoices.length) return doKan(S.kanChoices[0]);
            if (S.riichi) return;
            const all = full();
            let best = null;
            all.forEach((id, i) => {
                const rest = all.filter((_, j) => j !== i).map(kindOf);
                const c = MJ.counts(rest);
                const sh = MJ.shanten(c, S.melds.length);
                let uke = 0;
                if (sh <= 1) for (let k = 0; k < 34; k++) { if (c[k] >= 4) continue; c[k]++; if (MJ.shanten(c, S.melds.length) < sh) uke += 4 - c[k] + 1; c[k]--; }
                const score = sh * 1000 - uke;
                if (!best || score < best.score) best = {score, id, sh};
            });
            if (best.sh === 0 && S.riichiChoices.includes(best.id)) S.riichiMode = true;
            discard(best.id);
        } else if (S.mode === 'callwait') { if (S.ronRes) win(false); else passCall(); }
        else if (S.mode === 'win' && !$('win').hidden) nextHand();
    }

    // ------------------------------------------------------------ 進める
    function update(now) {
        if (S.next && now >= S.next.at) {
            const fn = S.next.fn;
            S.next = null;
            fn();
        }
        if (S.bot && !S.next) botAct();
    }
    function frame(now) {
        if (fake === null) {
            update(now);
            draw(now);
        }
        requestAnimationFrame(frame);
    }

    // ------------------------------------------------------------ 描く
    // 横持ちの配置。手牌は下いっぱい、その上に卓。使うのは右（RES_R）と下（RES_B）をあけた残り（PW × PH）。
    // 卓は、真ん中の札・4人の捨て牌（自分は下、対面は上、下家は右、上家は左）・相手の手（裏、捨て牌の外に細く）。
    // 捨て牌がいちばん大きくなる並べ方を2つから選ぶ：
    //   A 全員6枚ずつ3段（正方形に近い画面）
    //   B 自分と対面は9枚ずつ2段で横に広げ、札も横長にする（横に広い画面。高さが足りないぶんを横で取り返す）
    function layout() {
        const PW = W - RES_R, PH = H - RES_B;
        const top = 6;
        const tw = Math.max(16, Math.min((PW - 16) / 14.8, PH * 0.12, 60));
        const th = tw * 1.38;
        const handY = PH - th - Math.max(6, PH * 0.02);
        // 手牌の上に「聴牌　待ち…」の1行
        const availV = handY - 18 - top - 4;
        const cap = Math.min(34, tw * 0.82);
        // 1枚の幅 rw に対して、卓の縦と横の長さ（相手の手の帯 0.46rw と、すき間を含む）
        const rwA = Math.min(cap, (availV - 24) / 11.82, (PW - 42) / 15.08);
        const rwB = Math.min(cap, (availV - 20) / 8.2, (PW - 44) / 18.08);
        const B = rwB > rwA * 1.04;
        const rw = Math.max(8, B ? rwB : rwA);
        const rh = rw * 1.36;
        const cols = B ? 9 : 6;
        const rowsTB = (B ? 2 : 3) * (rh + 2), rowsLR = 3 * (rh + 2);
        const bw = cols * (rw + 1) + 4, bh = (B ? 2.3 : 3.2) * rw;
        const stripH = rw * 0.46;
        const up = bh / 2 + 4 + rowsTB + 4 + stripH, down = bh / 2 + 4 + rowsTB, side = bw / 2 + 4 + rowsLR + 4 + stripH;
        const cx = PW / 2;
        const cy = top + up + Math.max(0, availV - up - down) / 2;
        return {PW, PH, top, tw, th, handY, cx, cy, rw, rh, cols, bw, bh, up, down, side, stripH, tx: cx - side, ty: cy - up, tW: side * 2, tH: up + down};
    }

    function roundRect(c, x, y, w, h, r) {
        c.beginPath();
        c.roundRect(x, y, w, h, r);
    }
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
        // 八索は、上の段の内側2本が「Λ」、下の段が「V」（両はしはまっすぐ）。六索と見分けがつくように
        8: [[0.15, 0.27], [0.37, 0.27], [0.63, 0.27], [0.85, 0.27], [0.15, 0.73], [0.37, 0.73], [0.63, 0.73], [0.85, 0.73]],
        9: [[0.2, 0.17], [0.5, 0.17], [0.8, 0.17], [0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.2, 0.83], [0.5, 0.83], [0.8, 0.83]]
    };
    // 牌を1枚描く（x, y は左上、w×h は表の大きさ）
    function drawTile(c, x, y, w, h, id, o = {}) {
        const r = w * 0.16;
        // 厚み
        c.fillStyle = o.back ? '#b5741e' : '#cfc3a5';
        roundRect(c, x, y + h * 0.07, w, h, r);
        c.fill();
        // 面
        c.fillStyle = o.back ? '#e8a23a' : (o.dim ? '#c9c3b4' : o.dora ? '#ffefb0' : '#fbf7ec');
        roundRect(c, x, y, w, h, r);
        c.fill();
        c.lineWidth = Math.max(1, w * 0.04);
        c.strokeStyle = o.hl ? '#ffb300' : o.dora ? '#d99a00' : 'rgba(80, 70, 50, .55)';
        if (o.hl) c.lineWidth = Math.max(2, w * 0.09);
        else if (o.dora) c.lineWidth = Math.max(1.5, w * 0.07);
        c.stroke();
        if (o.back) return;
        const k = kindOf(id), red = isRed(id);
        const fx = x + w * 0.1, fy = y + h * 0.08, fw = w * 0.8, fh = h * 0.84;
        c.save();
        if (o.dim) c.globalAlpha = 0.55;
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
                // 八筒は六筒と見分けやすいように黒
                const col = red ? '#d21f1f' : n === 1 ? '#c21d1d' : n === 8 ? '#1b1b1b' : (n === 5 && i === 2) ? '#c21d1d' : (n >= 7 && i < (n === 7 ? 3 : 0)) ? '#1f7a3a' : (i % 2 ? '#1f7a3a' : '#1d4fa3');
                c.fillStyle = col;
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
                // 一索は鳥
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
        } else {
            if (k === 31) {
                c.strokeStyle = '#3a6fd1';
                c.lineWidth = Math.max(1, w * 0.07);
                roundRect(c, fx + fw * 0.15, fy + fh * 0.15, fw * 0.7, fh * 0.7, fw * 0.08);
                c.stroke();
            } else {
                c.fillStyle = k === 32 ? '#137a3a' : k === 33 ? '#c21d1d' : '#1b1b1b';
                c.font = '900 ' + Math.round(fh * 0.62) + 'px ' + FONT;
                c.fillText('東南西北白發中'[k - 27], fx + fw / 2, fy + fh * 0.52);
            }
        }
        c.restore();
    }

    function drawTable(now, L) {
        // 羅紗
        // ふだんは緑の羅紗。ゾーン中は紫に変わり、卓のふちが脈打って光る
        const zone = S.zone && S.mode !== 'title';
        const g = ctx.createRadialGradient(L.cx, L.cy, 20, L.cx, L.cy, Math.max(W, H) * 0.8);
        g.addColorStop(0, zone ? '#6a2fa0' : '#1f7a4c');
        g.addColorStop(1, zone ? '#1a0b33' : '#0c2f1e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        if (zone) {
            const pulse = 0.5 + 0.5 * Math.sin(now / 260);
            ctx.save();
            ctx.strokeStyle = `hsla(${(now / 8) % 360}, 100%, 65%, ${0.45 + 0.35 * pulse})`;
            ctx.lineWidth = 4 + 3 * pulse;
            ctx.shadowColor = '#ff7eb6';
            ctx.shadowBlur = 18;
            ctx.strokeRect(L.tx, L.ty, L.tW, L.tH);
            ctx.restore();
        }
        // 卓のふち
        ctx.strokeStyle = 'rgba(255, 255, 255, .08)';
        ctx.lineWidth = 2;
        ctx.strokeRect(L.tx, L.ty, L.tW, L.tH);
        // 真ん中の札：東一局 何本場・ドラ表示牌・残りの枚数・リーチ棒
        const bw = L.bw, bh = L.bh, rw = L.rw;
        ctx.fillStyle = 'rgba(0, 0, 0, .35)';
        roundRect(ctx, L.cx - bw / 2, L.cy - bh / 2, bw, bh, Math.min(10, rw * 0.5));
        ctx.fill();
        ctx.textBaseline = 'middle';
        const showDora = S.mode !== 'title' && S.doraInds.length;
        const n = S.doraInds.length;
        const dw = Math.min(rw * 0.78, (bw * 0.5) / Math.max(1, n) - 2), dh = dw * 1.36;
        const stick = () => {
            if (!S.kyoutaku) return;
            const sw = Math.min(bw * 0.34, rw * 2.2), sx = L.cx + bw / 2 - sw - rw * 0.25, sy = L.cy + bh / 2 - rw * 0.42;
            ctx.fillStyle = '#fff';
            roundRect(ctx, sx, sy, sw, rw * 0.2, rw * 0.1);
            ctx.fill();
            ctx.fillStyle = '#d21f1f';
            ctx.beginPath();
            ctx.arc(sx + sw / 2, sy + rw * 0.1, rw * 0.07, 0, Math.PI * 2);
            ctx.fill();
        };
        if (bw / bh > 2.6) {
            // 横長の札：左に「東一局・残り」、右にドラ表示牌
            const lx = L.cx - bw / 2 + rw * 0.4;
            ctx.textAlign = 'left';
            ctx.fillStyle = '#ffe9a8';
            ctx.font = '900 ' + Math.round(rw * 0.56) + 'px ' + FONT;
            ctx.fillText('東一局 ' + S.streak + '本場', lx, L.cy - bh * 0.2);
            ctx.fillStyle = '#d9f0e2';
            ctx.font = '700 ' + Math.round(rw * 0.46) + 'px ' + FONT;
            ctx.fillText('残り ' + S.live.length, lx, L.cy + bh * 0.24);
            if (showDora) {
                const rx = L.cx + bw / 2 - rw * 0.4 - n * (dw + 2);
                ctx.textAlign = 'right';
                ctx.font = '700 ' + Math.round(rw * 0.4) + 'px ' + FONT;
                ctx.fillText('ドラ表示', rx - 4, L.cy - bh * 0.12);
                S.doraInds.forEach((id, i) => drawTile(ctx, rx + i * (dw + 2), L.cy - dh / 2 - bh * 0.12, dw, dh, id));
            }
        } else {
            // 正方形に近い札：上から「東一局」「ドラ表示牌」「残り」
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffe9a8';
            ctx.font = '900 ' + Math.round(rw * 0.56) + 'px ' + FONT;
            ctx.fillText('東一局 ' + S.streak + '本場', L.cx, L.cy - bh * 0.33);
            if (showDora) {
                ctx.fillStyle = '#d9f0e2';
                ctx.font = '700 ' + Math.round(rw * 0.4) + 'px ' + FONT;
                const lw = ctx.measureText('ドラ表示').width + 6;
                const gx = L.cx - (lw + n * (dw + 2)) / 2;
                ctx.textAlign = 'left';
                ctx.fillText('ドラ表示', gx, L.cy + bh * 0.03);
                S.doraInds.forEach((id, i) => drawTile(ctx, gx + lw + i * (dw + 2), L.cy - dh / 2 + bh * 0.03, dw, dh, id));
                ctx.textAlign = 'center';
            }
            ctx.fillStyle = '#d9f0e2';
            ctx.font = '700 ' + Math.round(rw * 0.44) + 'px ' + FONT;
            ctx.fillText('残り ' + S.live.length, L.cx - (S.kyoutaku ? bw * 0.18 : 0), L.cy + bh * 0.36);
        }
        stick();
    }

    // 捨て牌：自分は下、下家は右、対面は上、上家は左。卓の真ん中を中心に回して描く
    // （自分と対面は L.cols 枚ずつ、下家と上家は6枚ずつで折り返す。札からの距離は、上下は札の高さ、左右は札の幅で決まる）
    function drawRivers(now, L) {
        const ang = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
        for (let p = 0; p < 4; p++) {
            ctx.save();
            ctx.translate(L.cx, L.cy);
            ctx.rotate(ang[p]);
            const cols = p % 2 === 0 ? L.cols : 6;
            const x0 = -(cols * (L.rw + 1)) / 2, y0 = (p % 2 === 0 ? L.bh : L.bw) / 2 + 4;
            let col = 0, row = 0, x = x0;
            S.rivers[p].forEach((r, i) => {
                if (col === cols && row < 2) { col = 0; row++; x = x0; }
                const age = Math.min(1, (now - r.t) / 160);
                const yy = y0 + row * (L.rh + 2) + (1 - age) * 14;
                const hl = S.mode === 'callwait' && r.id === S.ronTile;
                const last = i === S.rivers[p].length - 1;
                if (last) {
                    const pt = ctx.getTransform().transformPoint(new DOMPoint(x + (r.side ? L.rh : L.rw) / 2, yy + L.rh / 2));
                    S.riverPos[p] = {x: pt.x / DPR, y: pt.y / DPR};
                }
                if (last && S.mode === 'win' && S.lastWin && !S.lastWin.tsumo && r.id === S.lastWin.winId) {
                    x += L.rw + 1;
                    col++;
                    return;
                }
                ctx.globalAlpha = age;
                if (r.side) {
                    ctx.save();
                    ctx.translate(x + L.rh / 2, yy + L.rh / 2);
                    ctx.rotate(-Math.PI / 2);
                    drawTile(ctx, -L.rw / 2, -L.rh / 2 + (L.rh - L.rw) / 2, L.rw, L.rh, r.id, {hl});
                    ctx.restore();
                    x += L.rh + 1;
                } else {
                    drawTile(ctx, x, yy, L.rw, L.rh, r.id, {hl});
                    x += L.rw + 1;
                }
                ctx.globalAlpha = 1;
                col++;
            });
            // 相手の手牌（裏）。捨て牌の外側に細い帯で
            if (p > 0) {
                const n = S.opp[p - 1].length;
                const bw = (6.6 * L.rw) / 13, bh = L.stripH;
                const by = (p === 2 ? L.up : L.side) - bh;
                for (let i = 0; i < n; i++) drawTile(ctx, -n * bw / 2 + i * bw, by, bw - 0.5, bh, 0, {back: true});
            }
            ctx.restore();
        }
    }

    // 面子の幅（牌の幅を1として）。横にした牌は1.38
    const meldUnits = m => (m.type === 'ankan' ? 4 : m.type === 'minkan' ? 3 + 1.38 : 2 + 1.38) + 0.05;
    // 面子を1つ描く（x は左、yb は下のふち、w は牌の幅）。暗槓は両はしを伏せる。
    // 鳴いた牌は、上家からなら左・対面からなら真ん中・下家からなら右に横向きで置き、加槓はその上に重ねる
    function drawMeld(c, m, x, yb, w, isDora = () => false) {
        const h = w * 1.38;
        if (m.type === 'ankan') {
            m.ids.forEach((id, j) => drawTile(c, x + j * w, yb - h, w - 1, h, id, {back: j === 0 || j === 3, dora: isDora(id)}));
            return 4 * w;
        }
        const others = sortHand(m.ids.filter(id => id !== m.called && id !== m.added));
        const list = others.slice();
        list.splice(m.from === 3 ? 0 : m.from === 2 ? 1 : others.length, 0, null);
        let cx = x;
        const side = (id, y) => {
            c.save();
            c.translate(cx + h / 2, y + w / 2);
            c.rotate(-Math.PI / 2);
            drawTile(c, -w / 2 + 0.5, -h / 2, w - 1, h, id, {dora: isDora(id)});
            c.restore();
        };
        list.forEach(id => {
            if (id === null) {
                side(m.called, yb - w);
                if (m.added != null) side(m.added, yb - 2 * w - 1);
                cx += h + 1;
            } else {
                drawTile(c, cx, yb - h, w - 1, h, id, {dora: isDora(id)});
                cx += w;
            }
        });
        return cx - x;
    }

    function drawHand(now, L) {
        S.handRects = [];
        if (S.mode === 'title' || !S.hand.length) return;
        // ドラ（表ドラ・槓ドラ）と赤ドラは色を変える
        const dk = doraKinds();
        const isDora = id => isRed(id) || dk.includes(kindOf(id));
        const items = S.hand.slice();
        const rects = [];
        const nk = S.melds.length;
        const maxW = L.PW - 16;
        const concW = (14 - 3 * nk) * L.tw + L.tw * 0.45;
        const units = S.melds.reduce((a, m) => a + meldUnits(m), 0);
        const mw = nk ? Math.min(L.tw * 0.8, (maxW - concW - L.tw * 0.35 - (nk - 1) * L.tw * 0.2) / units) : 0;
        const meldW = nk ? L.tw * 0.35 + units * mw + (nk - 1) * L.tw * 0.2 : 0;
        const x0 = (L.PW - concW - meldW) / 2;
        S.handX0 = x0;
        items.forEach((id, i) => rects.push({id, x: x0 + i * L.tw, y: L.handY, w: L.tw - 1.5, h: L.th}));
        if (S.drawn !== null) {
            const age = Math.min(1, (now - (S.drawAt || 0)) / 180);
            rects.push({id: S.drawn, x: x0 + items.length * L.tw + L.tw * 0.45, y: L.handY - (1 - age) * 20, w: L.tw - 1.5, h: L.th, drawn: true});
        }
        // 鳴いた面子・暗槓（鳴いた順に右へ並べる）
        let mx = x0 + concW + L.tw * 0.35;
        S.melds.forEach(m => {
            const age = Math.min(1, (now - m.at) / 220);
            ctx.globalAlpha = age;
            mx += drawMeld(ctx, m, mx, L.handY + L.th - (1 - age) * 16, mw, isDora) + L.tw * 0.2;
            ctx.globalAlpha = 1;
        });
        const showWin = S.mode === 'win' && S.lastWin;
        const wf = showWin && S.winFx;
        const el = wf ? now - wf.t : 0;
        if (wf && !S.lastWin.tsumo) {
            // ロン牌：捨て牌から手の右はしへ、弧を描いて飛んでくる
            const tx = x0 + items.length * L.tw + L.tw * 0.45, ty = L.handY;
            const k = Math.min(1, el / 280), e = 1 - Math.pow(1 - k, 3);
            const from = wf.from || {x: L.cx, y: L.cy};
            const w0 = L.rw, w1 = L.tw - 1.5, ww = w0 + (w1 - w0) * e;
            const fx0 = from.x - w0 / 2, fy0 = from.y - w0 * 0.68;
            rects.push({id: S.lastWin.winId, x: fx0 + (tx - fx0) * e, y: fy0 + (ty - fy0) * e - Math.sin(Math.PI * k) * 70, w: ww, h: ww * L.th / (L.tw - 1.5), drawn: true});
        }
        const landT = wf && S.lastWin.tsumo ? 220 : 280;
        // 指で1回タップして選んだ牌（もう一度タップで切る）
        if (S.sel !== -1 && !(S.mode === 'myturn' && canTap(S.sel) && rects.some(r => r.id === S.sel))) S.sel = -1;
        rects.forEach((r, i) => {
            let lift = S.press === r.id || S.sel === r.id ? r.w * 0.35 : 0;
            let glow = false;
            if (wf) {
                const isWin = r.id === S.lastWin.winId;
                // ツモ牌は持ち上げてから叩きつける
                if (isWin && S.lastWin.tsumo) lift = el < 140 ? 26 * Math.sin(el / 140 * Math.PI / 2) : el < landT ? 26 * (1 - (el - 140) / (landT - 140)) : 0;
                // 着地のあと、端から順に跳ねる
                const b = el - 320 - i * 30;
                if (b > 0 && b < 260) { lift += Math.sin(Math.PI * b / 260) * 16; glow = true; }
            }
            const dim = S.mode === 'myturn' && ((S.riichiMode && !S.riichiChoices.includes(r.id)) || S.forbid.includes(kindOf(r.id)));
            const hl = S.mode === 'myturn' && S.riichiMode && S.riichiChoices.includes(r.id);
            drawTile(ctx, r.x, r.y - lift, r.w, r.h, r.id, {dim, dora: isDora(r.id), hl: hl || glow || S.sel === r.id || (showWin && r.id === S.lastWin.winId)});
        });
        // はじめの数回だけ、選んだ牌の上に「もう一度タップで切る」
        if (S.sel !== -1 && S.selHints < 4) {
            const r = rects.find(x => x.id === S.sel);
            if (r) {
                ctx.save();
                ctx.font = '900 12px ' + FONT;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                const tx = Math.max(60, Math.min(L.PW - 60, r.x + r.w / 2)), ty = r.y - r.w * 0.35 - 6;
                ctx.lineWidth = 4;
                ctx.strokeStyle = 'rgba(0, 0, 0, .8)';
                ctx.strokeText('もう一度タップで切る', tx, ty);
                ctx.fillStyle = '#ffe9a8';
                ctx.fillText('もう一度タップで切る', tx, ty);
                ctx.restore();
            }
        }
        if (wf && !wf.burst && el >= landT) {
            // 上がり牌の着地で火花
            wf.burst = true;
            const r = rects.find(x => x.id === S.lastWin.winId);
            if (r) burst(r.x + r.w / 2, r.y + r.h / 2, 40 + wf.level * 25, wf.level, 1 + wf.level * 0.15);
            S.shake += 6 + wf.level * 2;
        }
        // 役満は花火を何発か上げる
        if (wf && wf.level >= 4 && wf.fireworks < 5 && el > 450 + wf.fireworks * 260) {
            wf.fireworks++;
            burst(L.cx + (Math.random() - 0.5) * L.tW * 0.8, L.cy + (Math.random() - 0.5) * L.tH * 0.6, 70, 5, 1.3);
            if (!S.bot && soundOn()) boom(ac.currentTime, 0.25);
        }
        S.handRects = rects;
        // 聴牌なら待ちを出す
        if (S.mode !== 'win' && S.mode !== 'end') {
            const c13 = MJ.counts(S.hand.map(kindOf));
            if (S.drawn === null && S.hand.length === 13 - 3 * S.melds.length) {
                const ws = MJ.waits(c13, engineMelds());
                if (ws.length) {
                    // 鳴いた手で役がない待ちは、ロンできないので知らせる
                    const ny = ws.filter(w => S.noYaku.includes(w));
                    const allNo = ny.length === ws.length;
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'middle';
                    ctx.font = '700 13px ' + FONT;
                    ctx.fillStyle = furiten() || allNo ? '#ff9b8a' : '#ffe9a8';
                    ctx.fillText((furiten() ? 'フリテン　' : allNo ? '役なし　' : '聴牌　') + '待ち ' + ws.map(MJ.name).join('・')
                        + (!allNo && ny.length ? '（' + ny.map(MJ.name).join('・') + 'は役なし）' : ''), S.handX0, L.handY - 14);
                }
            }
        }
        if (S.riichi && S.mode !== 'win') {
            ctx.textAlign = 'right';
            ctx.font = '900 13px ' + FONT;
            ctx.fillStyle = '#ff8a8a';
            ctx.fillText(S.dbl ? 'ダブルリーチ中' : 'リーチ中', L.PW - 12, L.handY - 14);
        }
    }

    function drawRiichiList(L) {
        S.riichiRows = [];
        if (S.mode !== 'myturn' || !S.riichiMode || !S.riichiInfo || !S.riichiInfo.length) return;
        // 手牌の上の左寄せ（右はリーチのボタン）。行が多いときは、上の端までに収まるよう行を低くする
        const rows = S.riichiInfo;
        const bottom = L.handY - 24, avail = bottom - 8;
        const rowH = Math.max(22, Math.min(Math.min(24, L.tw * 0.72) * 1.36 + 10, (avail - 30) / rows.length));
        const tw = Math.min(24, L.tw * 0.72, (rowH - 7) / 1.36), th = tw * 1.36;
        const pw = Math.min(L.PW - 16 - Math.min(150, L.PW * 0.3), 440), px = 8;
        const ph = rows.length * rowH + 30;
        const py = bottom - ph;
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, .8)';
        roundRect(ctx, px, py, pw, ph, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 216, 77, .55)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffe9a8';
        ctx.font = '700 12px ' + FONT;
        ctx.fillText(pw >= 360 ? '切る牌を選んでリーチ（残り＝まだ見えていない枚数）' : '切る牌を選んでリーチ（残り＝見えていない枚数）', px + 12, py + 14, pw - 24);
        const sel = S.press !== -1 ? S.press : S.sel;
        const pressK = sel !== -1 ? kindOf(sel) : -1;
        rows.forEach((r, i) => {
            const y = py + 26 + i * rowH;
            const best = i === 0 && !r.furiten;
            if (best || pressK === r.k) {
                ctx.fillStyle = pressK === r.k ? 'rgba(255, 216, 77, .32)' : 'rgba(255, 216, 77, .14)';
                roundRect(ctx, px + 6, y, pw - 12, rowH - 4, 8);
                ctx.fill();
            }
            const ty = y + (rowH - 4 - th) / 2;
            drawTile(ctx, px + 12, ty, tw, th, r.id);
            ctx.fillStyle = '#fff';
            ctx.font = '700 13px ' + FONT;
            const arrow = pw >= 330 ? '切り → 待ち' : '→';
            ctx.fillText(arrow, px + 18 + tw, y + rowH / 2 - 2);
            const wx = px + 18 + tw + ctx.measureText(arrow).width + 6;
            const right = px + pw - 12;
            ctx.font = '900 14px ' + FONT;
            const tag = r.furiten ? 'フリテン' : '残り' + r.left + '枚';
            const tagW = ctx.measureText(tag).width;
            const step = Math.min(tw + 2, (right - tagW - 8 - wx) / Math.max(1, r.waits.length));
            r.waits.forEach((w, j) => drawTile(ctx, wx + j * step, ty, Math.min(tw, step - 1), th, w * 4 + 1));
            ctx.textAlign = 'right';
            ctx.fillStyle = r.furiten ? '#ff8a7a' : best ? '#ffd84d' : '#fff';
            ctx.fillText(tag, right, y + rowH / 2 - 2);
            ctx.textAlign = 'left';
            S.riichiRows.push({id: r.id, x: px + 6, y, w: pw - 12, h: rowH - 4});
        });
        ctx.restore();
    }

    function drawHud(L) {
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffe9a8';
        ctx.font = '900 22px ' + FONT;
        ctx.fillText(S.streak + ' 連荘', 12, 26);
        ctx.font = '700 13px ' + FONT;
        ctx.fillStyle = '#d9f0e2';
        const best = '最大 ' + rec.bestStreak;
        ctx.fillText(best, 12 + ctx.measureText(S.streak + ' 連荘').width * 1.7 + 6, 28);
        ctx.textAlign = 'right';
        ctx.font = '900 17px ' + FONT;
        ctx.fillStyle = '#fff';
        ctx.fillText(S.score.toLocaleString('ja-JP') + '点', L.PW - 12, 64);
        // この挑戦で集めた役の数（新しい役が増えると少し跳ねる）
        if (S.mode !== 'title') {
            const pop = Math.max(0, 1 - (clock() - (S.collectPopAt || -9e9)) / 400);
            ctx.textAlign = 'left';
            ctx.font = '900 ' + Math.round(13 + pop * 5) + 'px ' + FONT;
            ctx.fillStyle = pop > 0 ? '#ffd84d' : '#ffe9a8';
            ctx.fillText('役 ' + Object.keys(S.yakuCount).length + ' / ' + MJ.YAKU.length, 12, 48);
            if (S.zone) {
                ctx.font = '900 13px ' + FONT;
                ctx.fillStyle = `hsl(${(clock() / 6) % 360}, 100%, 72%)`;
                ctx.fillText('ゾーン ' + S.zoneChain + '連　残り' + (S.zoneLeft + (S.mode === 'win' ? 0 : 1)) + '局', 12, 68);
            }
        }
    }

    // 「ツモ！」「ロン！」の後ろに回る光の筋（満貫以上）。卓のすぐ上、捨て牌と手牌より下に描く
    function drawWinRays(now, L) {
        const f = S.fx.find(x => x.kind === 'win');
        if (!f || RM || (f.level || 0) < 1 || now < f.t) return;
        const el = now - f.t, k = el / WIN_TEXT_LIFE, lv = f.level;
        const fade = k > 0.8 ? (1 - k) / 0.2 : 1;
        ctx.save();
        ctx.translate(L.cx, L.cy);
        {
            ctx.save();
            ctx.globalAlpha = 0.32 * fade * Math.min(1, el / 150);
            ctx.rotate(el / 900);
            const R = Math.max(W, H);
            for (let i = 0; i < 18; i++) {
                ctx.fillStyle = lv >= 4 ? `hsl(${i * 20 + el / 3}, 100%, 60%)` : PALETTE[Math.min(lv, 3)][i % 2];
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.arc(0, 0, R, i * Math.PI / 9, i * Math.PI / 9 + Math.PI / 22);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }
        ctx.restore();
    }
    // 「ツモ！」「ロン！」：衝撃の輪と、金の文字を叩きつける
    function drawWinText(f, now, L) {
        const el = now - f.t, k = el / WIN_TEXT_LIFE, lv = f.level || 0;
        const fade = k > 0.8 ? (1 - k) / 0.2 : 1;
        ctx.save();
        ctx.translate(L.cx, L.cy);
        const rk = Math.min(1, el / 450);
        if (rk < 1) {
            ctx.globalAlpha = (1 - rk) * 0.9;
            ctx.strokeStyle = '#fff6d0';
            ctx.lineWidth = 14 * (1 - rk) + 1;
            ctx.beginPath();
            ctx.arc(0, 0, 30 + rk * L.tW * 0.6, 0, Math.PI * 2);
            ctx.stroke();
        }
        const sc = el < 150 ? 2.6 - 1.68 * (el / 150) : el < 230 ? 0.92 + 0.08 * ((el - 150) / 80) : 1 + 0.025 * Math.sin(el / 90);
        const size = Math.min(72 + lv * 6, L.PW * 0.24, L.PH * 0.26);
        ctx.globalAlpha = fade;
        ctx.rotate(-0.06);
        ctx.scale(sc, sc);
        ctx.font = '900 ' + size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
        if (lv >= 4) for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(i * 55 + el / 2) % 360}, 100%, 62%)`);
        else { g.addColorStop(0, '#fffbe0'); g.addColorStop(0.5, '#ffd84d'); g.addColorStop(1, '#ff9d00'); }
        ctx.lineWidth = size * 0.2;
        ctx.strokeStyle = '#1a0d00';
        ctx.shadowColor = lv >= 4 ? '#ff7eb6' : '#ffb300';
        ctx.shadowBlur = 30;
        ctx.strokeText(f.text, 0, 0);
        ctx.shadowBlur = 0;
        ctx.fillStyle = g;
        ctx.fillText(f.text, 0, 0);
        ctx.restore();
    }
    const WIN_TEXT_LIFE = 1300;

    function drawFx(now, L) {
        S.fx = S.fx.filter(f => now - f.t < (f.kind === 'win' ? WIN_TEXT_LIFE : f.kind === 'zone' ? 1500 : 1000));
        for (const f of S.fx) {
            if (now < f.t) continue;
            if (f.kind === 'win') { drawWinText(f, now, L); continue; }
            const k = (now - f.t) / (f.kind === 'win' ? 1100 : f.kind === 'zone' ? 1500 : 1000);
            const pop = Math.min(1, (now - f.t) / 160);
            const size = f.kind === 'win' ? 64 : f.kind === 'riichi' || f.kind === 'zone' || f.kind === 'kan' || f.kind === 'call' ? 40 : 30;
            ctx.save();
            ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
            ctx.translate(L.cx, L.cy + (f.kind === 'riichi' || f.kind === 'kan' || f.kind === 'call' ? L.down * 0.62 : f.kind === 'zone' ? -L.up * 0.6 : 0));
            ctx.scale(0.6 + 0.4 * pop + (f.kind === 'win' ? 0.2 * (1 - pop) : 0), 0.6 + 0.4 * pop);
            ctx.font = '900 ' + size + 'px ' + FONT;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = size * 0.16;
            ctx.strokeStyle = '#111';
            ctx.strokeText(f.text, 0, 0);
            ctx.fillStyle = f.kind === 'win' ? '#ffd84d' : f.kind === 'riichi' ? '#ff6b6b' : f.kind === 'kan' ? '#7fdcff' : f.kind === 'call' ? '#ffb84d' : f.kind === 'zone' ? `hsl(${(now / 4) % 360}, 100%, 70%)` : '#ffffff';
            ctx.fillText(f.text, 0, 0);
            ctx.restore();
        }
        if (S.flash) {
            const k = (now - S.flash.t) / S.flash.life;
            if (k >= 1) S.flash = null;
            else { ctx.globalAlpha = S.flash.a * (1 - k); ctx.fillStyle = S.flash.color; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
        }
    }

    // ------------------------------------------------------------ 粒（火花・紙吹雪）。#fx に描く
    const parts = [];
    // 演出の強さごとの色（4・5 は虹色）
    const PALETTE = [['#fff3b0', '#ffd84d', '#ffffff'], ['#ffd84d', '#ffb300', '#fff3b0', '#ffffff'], ['#ff7a3d', '#ffd84d', '#ff4d4d', '#fff3b0'], ['#ff4fd8', '#a96bff', '#ffd84d', '#7fdcff']];
    const palette = lv => PALETTE[lv] || null;
    const STREAK_COLORS = ['#7fdcff', '#bdf0ff', '#ffffff', '#4fb8ff'];
    // lv は演出の強さ（色の組）か、色の並び
    function burst(x, y, n, lv, speed = 1) {
        if (RM) n = Math.ceil(n / 4);
        const colors = Array.isArray(lv) ? lv : palette(lv);
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, v = (90 + Math.random() * 420) * speed;
            parts.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140 * speed, g: 600, drag: 0.985, life: 600 + Math.random() * 800, age: 0,
                size: 2 + Math.random() * 3.5, color: colors ? colors[i % colors.length] : null, hue: Math.random() * 360,
                kind: Math.random() < 0.45 ? 'star' : 'dot', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, sway: 0});
        }
    }
    function confetti(n, lv) {
        if (RM) n = Math.ceil(n / 4);
        const colors = palette(Math.max(1, lv));
        for (let i = 0; i < n; i++) {
            parts.push({x: Math.random() * W, y: -10 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 60, vy: 80 + Math.random() * 120, g: 40, drag: 0.995,
                life: 2600 + Math.random() * 1800, age: 0, size: 5 + Math.random() * 5, color: colors ? colors[i % colors.length] : null, hue: Math.random() * 360,
                kind: 'paper', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, sway: Math.random() * 6});
        }
    }
    let fxLast = 0;
    const bolts = [];
    let fxFlash = null;
    // 稲妻：上から文字の近くまで、ぎざぎざの線
    function makeBolt(x2, y2) {
        const pts = [];
        let x = x2 + (Math.random() - 0.5) * W * 0.8;
        const n = 11;
        for (let i = 0; i <= n; i++) {
            const k = i / n;
            pts.push([x + (x2 - x) * k + (i && i < n ? (Math.random() - 0.5) * 60 : 0), -10 + (y2 + 10) * k]);
        }
        return pts;
    }
    // 四倍役満から上：結果の画面が出ている間、火花の噴水（四倍〜）、稲妻（五倍〜）、花火と色の点滅と揺れ（六倍）
    function labelFxTick(now) {
        const L = S.labelFx;
        if (!L || $('win').hidden) return;
        if (now > L.until) { S.labelFx = null; return; }
        const rk = L.rank;
        if (now - L.spark > (rk >= 11 ? 55 : rk >= 10 ? 85 : 130)) {
            L.spark = now;
            burst(L.x + (Math.random() - 0.5) * L.w, L.y + (Math.random() - 0.5) * 30, rk >= 11 ? 14 : 8, 5, 0.7);
        }
        if (rk >= 10 && now - L.bolt > (rk >= 11 ? 360 : 700)) {
            L.bolt = now;
            bolts.push({t: now, pts: makeBolt(L.x + (Math.random() - 0.5) * L.w * 0.6, L.y)});
            if (Math.random() < 0.6) bolts.push({t: now + 40, pts: makeBolt(L.x + (Math.random() - 0.5) * L.w, L.y)});
            fxFlash = {color: '#e8f6ff', a: 0.35, t: now, life: 160};
            if (!S.bot && soundOn()) click(0.5, 7000);
        }
        if (rk >= 11 && now - L.fw > 420) {
            L.fw = now;
            burst((W - RES_R) * (0.1 + Math.random() * 0.8), H * (0.1 + Math.random() * 0.5), 60, 5, 1.3);
            confetti(14, 5);
            fxFlash = {color: `hsl(${Math.random() * 360}, 100%, 60%)`, a: 0.3, t: now, life: 220};
            if (!S.bot && soundOn()) boom(ac.currentTime, 0.2);
        }
        if (rk >= 11 && now - L.quake > 900) {
            L.quake = now;
            const panel = $('win');
            panel.classList.remove('shake');
            void panel.offsetWidth;
            panel.classList.add('shake');
        }
    }
    function drawParts(now) {
        const dt = Math.max(0, Math.min(50, now - (fxLast || now))) / 1000;
        fxLast = now;
        labelFxTick(now);
        fctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        fctx.clearRect(0, 0, W, H);
        if (fxFlash) {
            const k = (now - fxFlash.t) / fxFlash.life;
            if (k >= 1) fxFlash = null;
            else if (k >= 0) { fctx.globalAlpha = fxFlash.a * (1 - k); fctx.fillStyle = fxFlash.color; fctx.fillRect(0, 0, W, H); fctx.globalAlpha = 1; }
        }
        for (let i = bolts.length - 1; i >= 0; i--) {
            const b = bolts[i], age = now - b.t;
            if (age > 170) { bolts.splice(i, 1); continue; }
            if (age < 0) continue;
            fctx.save();
            fctx.globalAlpha = 1 - age / 170;
            fctx.strokeStyle = '#ffffff';
            fctx.shadowColor = '#7fdcff';
            fctx.shadowBlur = 18;
            fctx.lineJoin = 'round';
            [5, 2].forEach((lw, j) => {
                fctx.lineWidth = lw;
                fctx.strokeStyle = j ? '#ffffff' : 'rgba(127, 220, 255, .9)';
                fctx.beginPath();
                b.pts.forEach(([x, y], k) => (k ? fctx.lineTo(x, y) : fctx.moveTo(x, y)));
                fctx.stroke();
            });
            fctx.restore();
        }
        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.age += dt * 1000;
            if (p.age >= p.life || p.y > H + 30) { parts.splice(i, 1); continue; }
            p.vy += p.g * dt;
            p.vx *= p.drag;
            p.vy *= p.drag;
            p.x += p.vx * dt + (p.kind === 'paper' ? Math.sin(p.age / 300 + p.sway) * 0.6 : 0);
            p.y += p.vy * dt;
            p.rot += p.vr * dt;
            fctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2.5);
            fctx.fillStyle = p.color || `hsl(${(p.hue + now / 4) % 360}, 100%, 65%)`;
            fctx.save();
            fctx.translate(p.x, p.y);
            fctx.rotate(p.rot);
            if (p.kind === 'paper') fctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 * (0.4 + 0.6 * Math.abs(Math.sin(p.age / 140 + p.sway))));
            else if (p.kind === 'star') {
                const sz = p.size * 1.6;
                fctx.beginPath();
                for (let j = 0; j < 8; j++) { const r = j % 2 ? sz * 0.32 : sz; fctx.lineTo(Math.cos(j * Math.PI / 4) * r, Math.sin(j * Math.PI / 4) * r); }
                fctx.closePath();
                fctx.fill();
            } else { fctx.beginPath(); fctx.arc(0, 0, p.size, 0, Math.PI * 2); fctx.fill(); }
            fctx.restore();
        }
        fctx.globalAlpha = 1;
    }

    function draw(now) {
        const L = layout();
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.save();
        if (!RM && S.shake > 0.3) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
        S.shake *= 0.85;
        drawTable(now, L);
        drawWinRays(now, L);
        if (S.mode !== 'title') drawRivers(now, L);
        drawHand(now, L);
        drawRiichiList(L);
        ctx.restore();
        drawHud(L);
        drawFx(now, L);
        drawParts(now);
    }

    // 上がった手を、結果の画面に描く（和了牌は少し離して光らせる）
    function drawWinHand(w) {
        const cvh = $('win-hand');
        const ids = sortHand(w.ids.filter(x => x !== w.winId));
        const melds = w.melds || [];
        const units = ids.length + 1.5 + (melds.length ? 0.5 + melds.reduce((a, m) => a + meldUnits(m), 0) + (melds.length - 1) * 0.3 : 0) + 0.2;
        const tw = Math.min(960 / 15.2, 952 / units), th = tw * 1.38;
        // 加槓は2段に重なるので、そのときだけ高さを取って下に寄せる。ないときは牌の高さに合わせて詰める
        const kakan = melds.some(m => m.added != null);
        cvh.height = kakan ? 150 : Math.ceil(th + 12);
        const c = cvh.getContext('2d');
        c.clearRect(0, 0, 960, cvh.height);
        const top = kakan ? 150 - 6 - th : 6;
        const dk = doraKinds().concat(w.riichi ? uraKinds() : []);
        const isDora = id => isRed(id) || dk.includes(kindOf(id));
        ids.forEach((id, i) => drawTile(c, 4 + i * tw, top, tw - 3, th, id, {dora: isDora(id)}));
        const wx = 4 + ids.length * tw + tw * 0.5;
        drawTile(c, wx, top, tw - 3, th, w.winId, {hl: true, dora: isDora(w.winId)});
        let mx = wx + tw * 1.5;
        melds.forEach(m => { mx += drawMeld(c, m, mx, top + th, tw, isDora) + tw * 0.3; });
    }

    // 確かめる用
    window.__mj = {
        S, rec, MJ: window.MJ, furiten: () => furiten(), doKan: k => doKan(k), doCall: i => doCall(S.calls[i]), nextHand: () => nextHand(), passCall: () => passCall(), oppStep: () => oppStep(), discard: id => discard(id), myTurn: () => myTurn(), riichiInfo: () => riichiInfo(), updateActions: () => updateActions(),
        seed(n) { let r = n; rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; },
        start(bot) { fake = fake ?? performance.now(); S.bot = !!bot; startChallenge(); },
        run(ms) {
            fake = fake ?? performance.now();
            const end = fake + ms;
            for (; fake < end; fake += 1000 / 60) update(fake);
            draw(fake);
            return {mode: S.mode, streak: S.streak, score: S.score, live: S.live.length};
        },
        draw() { draw(fake); },
        resetRec() { Object.keys(rec).forEach(k => { rec[k] = typeof rec[k] === 'number' ? 0 : (typeof rec[k] === 'string' ? '' : (Array.isArray(rec[k]) ? [] : {})); }); saveRec(); }
    };

    resize();
    titleRecords();
    requestAnimationFrame(frame);
})();
