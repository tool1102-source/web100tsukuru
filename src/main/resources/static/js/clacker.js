// No.005「カチカチ！アメリカンクラッカー」の本体（玉とひもの動きは clacker-physics.js）
(() => {
    'use strict';
    const {createClacker, step} = window.ClackerPhysics;
    const cv = document.getElementById('game');
    const ctx = cv.getContext('2d');
    const fxc = document.getElementById('confetti'); // 紙吹雪・コイン・ハートのかけら（おしまいの画面より手前に出す）
    const fctx = fxc.getContext('2d');
    // 動きを減らす設定の人には、画面のゆれ・ズーム・光を弱める
    const RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const FONT = 'system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
    // W・H・手・ひも・玉は「盤面の長さ」。背の低い画面（X の中で開いた小さい iPhone など）では、上の点数から下で鳴る玉、
    // その下の遊び方の文までが全部入るように、盤面ごと Z 倍に縮めて描く。Q は点数などの文字の縮め方（読めるように、盤面ほどは縮めない）
    // FOOT は、X の中で開いたときに X のボタンが重なる下の空き（CSS の --foot を盤面の長さにしたもの）
    let W = 0, H = 0, DPR = 1, Z = 1, Q = 1, FOOT = 0;
    // 上の表示の下の端／手から玉の端まで（ひも150＋玉24）／手を上下にふる幅／はじめの画面の遊び方の文の高さ
    const HUD_LOW = 136, BALL_REACH = 174, SWING = 110, HOWTO = 72;

    function resize() {
        DPR = Math.min(2, window.devicePixelRatio || 1);
        const r = cv.getBoundingClientRect(), foot = parseFloat(getComputedStyle(cv).getPropertyValue('--foot')) || 0;
        // 使える高さに、上の表示（Q 倍）と、玉の届く長さ2つ分＋手をふる幅（Z 倍）が入る縮め方。はじめの画面では、手をふる幅の代わりに遊び方の文が入る
        const room = r.height - foot - HUD_LOW / 2, world = HUD_LOW / 2 + BALL_REACH * 2;
        Z = Math.max(0.4, Math.min(1, room / (world + SWING), (room - HOWTO) / world));
        Q = (1 + Z) / 2;
        W = r.width / Z;
        H = r.height / Z;
        FOOT = foot / Z;
        cv.width = fxc.width = Math.round(r.width * DPR);
        cv.height = fxc.height = Math.round(r.height * DPR);
    }
    const hud = v => v * Q / Z; // 上の表示の中での長さを、盤面の長さにする
    window.addEventListener('resize', () => {
        resize();
        // 縮め方が変わると盤面の広さも変わるので、はじめの画面では手と玉を真ん中へ置き直す
        if (S.mode === 'title') resetPhysics();
    });
    resize();

    // web100 の中では、シェアの URL と遊ばれた数を play.js に任せる（試作では何もしない）
    const W100 = window.WEB100 || {rival: 0, record: '', tell() {}, versus: () => ''};
    const store = {
        get(k, d) { try { const v = localStorage.getItem('clacker-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
        set(k, v) { try { localStorage.setItem('clacker-' + k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } }
    };

    // ------------------------------------------------------------ 決まり（遊び手の上手さ別に試算して決めた数。score.js）
    // 試算の目安：名人 約1万点・約3分、上手 約5千点・約1分半、ふつう 約2千点・約1分、はじめて 約250点・約20秒
    const RULE = {
        bottom: 10, top: 30,           // 1回の点：手の下で鳴らすと10、手の上で鳴らすと30
        square: 1.5, glance: 0.5,      // 正面から当たった「カチン」は1.5倍、斜めの「コッ」は半分
        comboStep: 0.1, comboMax: 5,   // 上下に交互に鳴らすたび倍率+0.1（最大5倍）
        feverAt: 40,                   // 倍率が最大（5倍）になったらフィーバー（見た目と音だけ。点の決まりは同じ）
        bottomRepeat: 6,               // 下だけで6回続くと、点が入らなくなる
        hp: 3, invincible: 3000,       // ハート3つ。当たったあと3秒は当たらない（続けざまに減らないように）
        gustFrom: 20000, gustEvery: [10000, 16000], gustBase: 400, gustGrow: 6 // 突風：20秒から10〜16秒ごと。強さは時間とともに増す
    };
    const TITLES = [[0, 'ぶらぶら'], [100, 'カチカチ見習い'], [500, '昭和の小学生'], [1500, 'クラッカー番長'], [5000, '町内チャンピオン'], [20000, '伝説の名人']];
    const titleOf = score => TITLES.filter(([s]) => score >= s).pop()[1];
    const rankOf = score => score >= 10000 ? 'S' : score >= 5000 ? 'A' : score >= 1500 ? 'B' : score >= 500 ? 'C' : 'D';
    // 上下の連続の節目（お祝いする回数）
    const isMilestone = alt => [5, 10, 20, 30, 40, 50, 75, 100].includes(alt) || (alt > 100 && alt % 50 === 0);
    // 連続の段階ごとの色（文字：白→黄→橙→桃→虹）
    const TIER = ['#ffffff', '#ffe66d', '#ffb347', '#ff7eb6', 'rainbow'];
    const tierOf = alt => alt >= RULE.feverAt ? 4 : Math.min(3, Math.floor(alt / 10));
    // お祝いの格（0〜4。上に行くほど音が高く、紙吹雪が多い）
    const levelOf = alt => alt >= RULE.feverAt ? 4 : alt >= 30 ? 3 : alt >= 20 ? 2 : alt >= 10 ? 1 : 0;
    const CONFETTI = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#007aff', '#af52de', '#ff2d92'];
    const FIREWORK = ['#ff4d6d', '#ffd23f', '#3ae374', '#4dd8ff', '#b36bff', '#ffffff', '#ff9f1c'];
    const pick = a => a[Math.random() * a.length | 0];

    // ------------------------------------------------------------ 音（その場で合成する）
    let ac = null;
    let muted = store.get('muted', false);
    const muteButton = document.getElementById('mute');
    const showMute = () => { muteButton.textContent = muted ? '🔇' : '🔊'; muteButton.setAttribute('aria-label', muted ? '音を出す' : '音を消す'); };
    showMute();
    muteButton.addEventListener('click', e => {
        e.stopPropagation();
        muted = !muted;
        store.set('muted', muted);
        showMute();
    });
    function audio() {
        if (!ac) {
            const A = window.AudioContext || window.webkitAudioContext;
            if (A) ac = new A();
        }
        if (ac && ac.state === 'suspended') ac.resume();
        return ac;
    }
    const soundOn = () => !muted && !!audio();
    let noise = null;
    function noiseBuffer() {
        if (!noise) {
            noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.04), ac.sampleRate);
            const d = noise.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        }
        return noise;
    }
    // 正面から強く当たるほど高く鋭い「カチン」、斜めに当たると鈍い「コッ」
    function clackSound(strength, square, top) {
        if (!soundOn()) return;
        const t = ac.currentTime;
        const v = Math.min(1, 0.2 + strength * 0.8);
        const src = ac.createBufferSource();
        src.buffer = noiseBuffer();
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400 + 2800 * square + (top ? 600 : 0);
        bp.Q.value = 2.5;
        const g = ac.createGain();
        g.gain.value = v * 0.9;
        src.connect(bp).connect(g).connect(ac.destination);
        src.start(t);
        const osc = ac.createOscillator();
        osc.frequency.value = 900 + 1400 * square + (top ? 500 : 0);
        const og = ac.createGain();
        og.gain.setValueAtTime(v * 0.16 * square, t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        osc.connect(og).connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.08);
    }
    function note(freq, at, dur, vol, type = 'triangle') {
        const o = ac.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = ac.createGain();
        g.gain.setValueAtTime(vol, at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g).connect(ac.destination);
        o.start(at);
        o.stop(at + dur + 0.02);
    }
    function tone(type, f0, f1, dur, vol) {
        if (!soundOn()) return;
        const t = ac.currentTime;
        const o = ac.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        const g = ac.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(ac.destination);
        o.start(t);
        o.stop(t + dur + 0.02);
    }
    // 上下の連続が続くほど、1音ずつ音階が上がっていく（フィーバー中は高いところで回る）
    const PENTA = [0, 2, 4, 7, 9];
    function comboNote(alt) {
        if (!soundOn()) return;
        const s = alt >= RULE.feverAt ? 10 + (alt % 3) : Math.min(12, Math.max(0, alt - 2));
        const n = PENTA[s % 5] + 12 * Math.floor(s / 5);
        note(392 * Math.pow(2, n / 12), ac.currentTime, 0.14, 0.07);
    }
    // 節目のファンファーレ（最後は和音でジャーン）
    function fanfare(shift, big) {
        if (!soundOn()) return;
        const t = ac.currentTime, base = 523.25 * Math.pow(2, shift / 12);
        const seq = big ? [0, 4, 7, 12, 16, 19] : [0, 4, 7];
        seq.forEach((n, i) => note(base * Math.pow(2, n / 12), t + i * 0.065, 0.1, 0.05, 'square'));
        const end = t + seq.length * 0.065;
        for (const n of [12, 16, 19, big ? 24 : 12]) note(base * Math.pow(2, n / 12), end, big ? 0.7 : 0.4, 0.035, 'square');
    }
    // コインが点数に届いたときの「チャリン」
    let lastChing = 0;
    function ching(delay) {
        if (!soundOn()) return;
        const at = ac.currentTime + delay;
        if (at - lastChing < 0.09) return;
        lastChing = at;
        note(1975.5, at, 0.07, 0.035, 'square');
        note(2637, at + 0.05, 0.14, 0.035, 'square');
    }
    // 花火の「ドン」
    function boom(delay) {
        if (!soundOn()) return;
        const len = Math.floor(ac.sampleRate * 0.5);
        const buf = ac.createBuffer(1, len, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
        const src = ac.createBufferSource();
        src.buffer = buf;
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 500;
        const g = ac.createGain();
        g.gain.value = 0.5;
        src.connect(lp).connect(g).connect(ac.destination);
        src.start(ac.currentTime + delay);
    }
    function crackSound() {
        if (!soundOn()) return;
        const src = ac.createBufferSource();
        src.buffer = noiseBuffer();
        const hp = ac.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2500;
        const g = ac.createGain();
        g.gain.value = 0.6;
        src.connect(hp).connect(g).connect(ac.destination);
        src.start(ac.currentTime);
    }
    function windSound() {
        if (!soundOn()) return;
        const len = Math.floor(ac.sampleRate * 0.8);
        const buf = ac.createBuffer(1, len, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
        const src = ac.createBufferSource();
        src.buffer = buf;
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 700;
        const g = ac.createGain();
        g.gain.value = 0.35;
        src.connect(lp).connect(g).connect(ac.destination);
        src.start(ac.currentTime);
    }
    const tick = () => { if (soundOn()) note(1300, ac.currentTime, 0.03, 0.035, 'square'); };
    // スマホのふるえ（音を消しているときはふるえない）
    function buzz(pattern) {
        if (muted) return;
        try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ふるえなくても遊べる */ }
    }

    // ------------------------------------------------------------ 状態
    const S = {
        mode: 'title', // title（はじめ）/ play（遊んでいる）/ over（おしまい）
        startAt: 0, score: 0, hp: RULE.hp, invUntil: 0,
        alt: 0, lastHit: -9e9, lastTop: null, bottoms: 0, bestAlt: 0, clacks: 0, tops: 0,
        nextGust: 0, gustWarn: 0, gustAt: -9e9, gustDir: 1,
        high: store.get('high', 0), newHigh: false, firstTop: false, passedHigh: false,
        fx: [], rings: [], banners: [], flashes: [], shake: 0, punch: 0, ouchAt: -9e9, boostAt: -9e9, nextFw: 0,
        shown: 0, bank: [], scorePopAt: -9e9, trails: [[], []]
    };
    const P = []; // 粒（火花・きらきら・紙吹雪・コイン・ハートのかけら・花火）
    const hand = {x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0};
    let phys = null;
    let rnd = Math.random;
    let fake = null; // 確かめる用の時計（ふだんは null）
    // ゲームの中の時計。やられた瞬間は止まり（止め絵）、そのあとしばらくゆっくり進む（スローモーション）
    const KO = {stop: 380, slow: 1700, over: 2500}; // やられてからの時間（ms）：止め絵の長さ／スローが終わる／結果の画面を出す
    let vt = null, lastReal = 0, realNow = 0;
    const clock = () => vt ?? performance.now();
    function timeScale(real) {
        if (!S.ko) return 1;
        const k = real - S.ko.real;
        return k < KO.stop ? 0 : k < KO.slow ? 0.25 : 1;
    }
    function tickTime(real) {
        realNow = real;
        if (vt === null) {
            vt = real;
            lastReal = real;
        }
        const d = Math.max(0, Math.min(100, real - lastReal));
        lastReal = real;
        vt += d * timeScale(real);
        return vt;
    }
    const isFever = () => S.mode === 'play' && S.alt >= RULE.feverAt;

    // 手を上げられる限り（ひもの長さ＋玉の大きさの分だけ、上の点数表示から離す）
    const handTop = () => Math.max(H * 0.3, hud(HUD_LOW) + BALL_REACH);
    const handLimits = () => [Math.min(handTop(), H * 0.7), H * 0.85];

    function resetPhysics() {
        hand.x = hand.tx = W / 2;
        // はじめは、さがった玉の下に遊び方の文が入る高さ
        hand.y = hand.ty = Math.round(Math.max(Math.min(H * 0.5, H - FOOT - HOWTO / Z - BALL_REACH), handLimits()[0]));
        hand.vx = hand.vy = 0;
        // こぶしは輪っかの上（輪っかを上からつまむ）。勢いが足りず、ひもがたるんで落ちてきた玉が当たる
        phys = createClacker(hand, {fist: {dx: 0, dy: -31, r: 28}});
        S.trails = [[], []];
    }

    function startGame(now) {
        W100.tell('start');
        resetPhysics();
        Object.assign(S, {
            mode: 'play', startAt: now, score: 0, hp: RULE.hp, invUntil: 0,
            alt: 0, lastHit: -9e9, lastTop: null, bottoms: 0, bestAlt: 0, clacks: 0, tops: 0,
            nextGust: now + RULE.gustFrom, gustWarn: 0, gustAt: -9e9, newHigh: false, firstTop: false, passedHigh: false,
            fx: [], rings: [], banners: [], flashes: [], shown: 0, bank: [], boostAt: -9e9, ko: null
        });
        P.length = 0;
        document.getElementById('over').hidden = true;
        tick();
    }

    // ------------------------------------------------------------ 演出
    function addFx(x, y, text, kind, now, extra) {
        S.fx.push(Object.assign({x, y, text, kind, t: now}, extra));
    }
    // 真ん中の文字（いまは「コンボ切れ…」だけ）
    function banner(text, sub) {
        S.banners.length = 0;
        S.banners.push({text, sub, t: 0, life: 1200});
    }
    function flash(color, a, now, life = 260) {
        S.flashes.push({color, a: RM ? a * 0.3 : a, t: now, life});
    }
    // 粒をまとめて飛ばす。o.angle を省くと全方向。o.delay で少しあとから出せる
    function burst(x, y, n, o, now) {
        for (let i = 0; i < n; i++) {
            const a = (o.angle ?? Math.random() * Math.PI * 2) + (o.spread ? (Math.random() - 0.5) * o.spread : 0);
            const sp = o.speed[0] + Math.random() * (o.speed[1] - o.speed[0]);
            P.push({
                x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: now + (o.delay || 0),
                life: o.life * (0.7 + Math.random() * 0.6), size: o.size * (0.6 + Math.random() * 0.8),
                color: typeof o.color === 'function' ? o.color(i) : o.color, kind: o.kind, layer: o.layer, g: o.g, drag: o.drag ?? 3.5,
                rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14
            });
        }
        if (P.length > 900) P.splice(0, P.length - 900);
    }
    // 鳴った瞬間の火花と、正面から当たったときの輪
    function sparks(x, y, strength, good, now) {
        const fever = isFever();
        const n = Math.round(((good ? 6 : 2) + 18 * strength * (good ? 1 : 0.4)) * (fever ? 2 : 1));
        burst(x, y, n, {
            kind: 'spark', layer: 'world', speed: [120, 300 + 700 * strength], life: 380, size: good ? 3.5 : 2.5, g: 900,
            color: () => fever ? `hsl(${Math.random() * 360 | 0}, 100%, 65%)` : (Math.random() < 0.5 ? '#ffffff' : '#ffe66d')
        }, now);
        if (good) S.rings.push({x, y, t: now, r0: 8, r1: 34 + 70 * strength, life: 260, rainbow: fever});
    }
    // 点はコインになって、上の点数へ飛んでいく
    function coins(x, y, n, now) {
        for (let i = 0; i < n; i++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = 260 + Math.random() * 460;
            P.push({kind: 'coin', layer: 'top', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 1400, drag: 4, t: now + i * 16, life: 780, size: 9, rot: Math.random() * 6.28, tx: W / 2, ty: hud(30)});
        }
        if (P.length > 900) P.splice(0, P.length - 900);
    }
    // 左右の下の角から、クラッカーのように紙吹雪を打ち上げる
    function popper(n, now) {
        for (const [x, a] of [[0, -Math.PI / 3], [W, -Math.PI * 2 / 3]]) {
            burst(x, H, n, {kind: 'confetti', layer: 'top', angle: a, spread: 0.7, speed: [800, 1500], life: 2200, size: 11, g: 420, drag: 2.2, color: () => pick(CONFETTI)}, now);
        }
    }
    // 上から紙吹雪が降る（ハイスコア更新）
    function confettiRain(n, now) {
        for (let i = 0; i < n; i++) {
            burst(Math.random() * W, -20 - Math.random() * 160, 1, {kind: 'confetti', layer: 'top', angle: Math.PI / 2, spread: 0.8, speed: [80, 260], life: 3400, size: 11, g: 160, drag: 2.2, color: () => pick(CONFETTI)}, now);
        }
    }
    // 花火：下から上がって、at+550ms に開く
    function firework(x, y, at, layer) {
        P.push({kind: 'rocket', layer, x, y: H + 10, ty: y, t: at, life: 550, size: 3, color: '#ffffff'});
        const c1 = pick(FIREWORK), c2 = pick(FIREWORK);
        burst(x, y, 52, {kind: 'fw', layer, speed: [120, 430], life: 1400, size: 2.8, g: 140, drag: 1.7, delay: 550 + (at - clock()), color: i => i % 3 ? c1 : c2}, clock());
        boom(Math.max(0, (at - clock()) / 1000) + 0.55);
    }
    // 節目のお祝い：ファンファーレ・光・ズーム・後光・紙吹雪・きらきら・ふるえ（手元が隠れないよう、大きな文字は出さない）
    function celebrate(level, now, big) {
        fanfare(level * 2, big || level >= 3);
        flash('#ffffff', big ? 0.7 : 0.35, now);
        S.punch = Math.max(S.punch, big ? 0.1 : 0.06);
        S.boostAt = now;
        popper(big ? 70 : 24 + level * 8, now);
        burst(W / 2, H * 0.56, 14 + level * 6, {kind: 'glitter', layer: 'world', speed: [200, 620], life: 800, size: 11, g: 0, drag: 3, color: () => level >= 4 ? `hsl(${Math.random() * 360 | 0}, 100%, 70%)` : '#fff3a0'}, now);
        buzz(big ? [40, 30, 40, 30, 60] : 30);
    }
    function comboBreak(prev) {
        if (prev < 10) return;
        banner('コンボ切れ…', prev + ' 連続でストップ' + (prev >= RULE.feverAt ? '（フィーバー終了）' : ''));
        tone('triangle', 440, 150, 0.35, 0.12);
    }
    // フィーバー突入：画面が夜空に切りかわり、花火が上がり続ける
    function enterFever(now) {
        celebrate(4, now, true);
        flash('#ffffff', 0.85, now, 420);
        tone('sawtooth', 200, 1600, 0.6, 0.05);
        for (let i = 0; i < 3; i++) firework(W * (0.2 + 0.3 * i), H * (0.18 + Math.random() * 0.15), now + i * 180, 'back');
        S.nextFw = now + 900;
    }
    // 100連続：一瞬暗くなってから、ドカンと光る
    function kamiEffect(now) {
        flash('#000000', 0.9, now, 380);
        flash('#ffffff', 0.9, now + 300, 400);
        for (let i = 0; i < 5; i++) firework(W * (0.1 + 0.2 * i), H * (0.15 + Math.random() * 0.2), now + 300 + i * 120, 'back');
    }

    // ------------------------------------------------------------ おしまい
    function endGame(now) {
        S.mode = 'over';
        if (S.score > S.high) {
            S.high = S.score;
            S.newHigh = true;
            store.set('high', S.high);
        }
        // やられ演出：止め絵（集中線・画面のひび）→ スローモーションで色が抜け、たんこぶとピヨピヨ → 結果の画面
        const kx = hand.x, ky = hand.y - 36;
        hand.tx = hand.x;
        hand.ty = hand.y;
        S.ko = {real: realNow, x: kx, y: ky, cracks: makeCracks(kx, ky)};
        S.banners.length = 0;
        S.shake = 26;
        S.rings.push({x: kx, y: ky, t: now, r0: 30, r1: 230, life: 520, color: '#ff3b30'}, {x: kx, y: ky, t: now + 120, r0: 20, r1: 170, life: 520, color: '#ffffff'});
        koSound();
        buzz([120, 60, 320]);
        const secs = Math.round((now - S.startAt) / 1000);
        const detail = document.getElementById('over-detail');
        detail.textContent = '';
        for (const line of ['上下カンカン 最高 ' + S.bestAlt + ' 連続', 'カチカチ ' + S.clacks + ' 回（手の上で ' + S.tops + ' 回）', secs + ' 秒もちこたえた']) {
            const div = document.createElement('div');
            div.textContent = line;
            detail.appendChild(div);
        }
        setTimeout(showOver, KO.over);
    }
    // 画面のひび：当たったところから、ぎざぎざに広がる線
    function makeCracks(x, y) {
        const out = [];
        for (let i = 0; i < 9; i++) {
            let a = i / 9 * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
            const len = 120 + Math.random() * 260;
            let px = x + Math.cos(a) * 14, py = y + Math.sin(a) * 14, d = 0;
            const pts = [[px, py]];
            while (d < len) {
                const seg = 18 + Math.random() * 26;
                a += (Math.random() - 0.5) * 0.7;
                px += Math.cos(a) * seg;
                py += Math.sin(a) * seg;
                d += seg;
                pts.push([px, py]);
                if (Math.random() < 0.18) {
                    const b = a + (Math.random() < 0.5 ? -0.8 : 0.8), bl = 40 + Math.random() * 50;
                    out.push([[px, py], [px + Math.cos(b) * bl * 0.5, py + Math.sin(b) * bl * 0.5 + 4], [px + Math.cos(b) * bl, py + Math.sin(b) * bl]]);
                }
            }
            out.push(pts);
        }
        return out;
    }
    // やられの音：ゴン → ひゅ〜（落ちていく笛）→ しょんぼりラッパ（4音で下がり、最後はふるえる）
    function koSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        boom(0);
        crackSound();
        tone('sine', 140, 40, 0.4, 0.5);
        const o = ac.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(1500, t + 0.38);
        o.frequency.exponentialRampToValueAtTime(160, t + 1.3);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.setValueAtTime(0.07, t + 0.38);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
        o.connect(g).connect(ac.destination);
        o.start(t + 0.38);
        o.stop(t + 1.4);
        [196, 185, 174.6, 164.8].forEach((f, i) => {
            const at = t + 1.45 + i * 0.32, dur = i === 3 ? 1.1 : 0.28;
            const v = ac.createOscillator();
            v.type = 'sawtooth';
            v.frequency.value = f;
            const lp = ac.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.value = 1000;
            const vg = ac.createGain();
            vg.gain.setValueAtTime(0.0001, at);
            vg.gain.linearRampToValueAtTime(0.08, at + 0.03);
            vg.gain.setValueAtTime(0.08, at + dur - 0.08);
            vg.gain.linearRampToValueAtTime(0.0001, at + dur);
            v.connect(lp).connect(vg).connect(ac.destination);
            if (i === 3) {
                const lfo = ac.createOscillator();
                lfo.frequency.value = 6;
                const lg = ac.createGain();
                lg.gain.value = 5;
                lfo.connect(lg).connect(v.frequency);
                lfo.start(at);
                lfo.stop(at + dur);
            }
            v.start(at);
            v.stop(at + dur + 0.02);
        });
    }
    // 点数を0から数え上げ → ランクのメダルと称号のはんこ → ハイスコア更新なら虹色の文字・花火・紙吹雪
    function showOver() {
        if (S.mode !== 'over') return;
        W100.tell('end');
        const over = document.getElementById('over');
        const scoreEl = document.getElementById('over-score');
        const resultEl = document.getElementById('over-result');
        const rankEl = document.getElementById('over-rank');
        const titleEl = document.getElementById('over-title');
        const recordEl = document.getElementById('over-record');
        const detail = document.getElementById('over-detail');
        const rays = document.getElementById('over-rays');
        for (const el of [resultEl, recordEl, detail]) el.classList.add('later');
        rankEl.className = 'medal';
        titleEl.className = 'stamp';
        // シェアから来たとき：相手との差を、くわしい数の上に出す
        const vs = W100.versus(S.score);
        if (vs) { const v = document.createElement('div'); v.textContent = vs; v.style.cssText = 'color:#ffe066;font-weight:900;font-size:17px'; detail.prepend(v); }
        recordEl.classList.remove('rainbow');
        rays.classList.toggle('rainbow', S.newHigh);
        scoreEl.textContent = '0 点';
        over.hidden = false;
        const t0 = performance.now(), dur = Math.min(1800, 600 + S.score / 12);
        let lastTick = 0;
        const count = () => {
            if (S.mode !== 'over') return;
            const k = Math.min(1, (performance.now() - t0) / dur);
            scoreEl.textContent = Math.round(S.score * (1 - Math.pow(1 - k, 3))).toLocaleString('ja-JP') + ' 点';
            if (k < 1) {
                if (performance.now() - lastTick > 50) { tick(); lastTick = performance.now(); }
                requestAnimationFrame(count);
            } else {
                reveal();
            }
        };
        requestAnimationFrame(count);
        function reveal() {
            tone('sine', 160, 50, 0.25, 0.4);
            const rank = rankOf(S.score);
            rankEl.textContent = rank;
            rankEl.setAttribute('aria-label', 'ランク ' + rank);
            rankEl.className = 'medal go ' + rank;
            titleEl.textContent = '';
            const cap = document.createElement('small');
            cap.textContent = '称号';
            titleEl.append(cap, titleOf(S.score));
            titleEl.className = 'stamp go';
            resultEl.classList.remove('later');
            setTimeout(() => {
                if (S.mode !== 'over') return;
                if (S.newHigh) {
                    recordEl.textContent = 'ハイスコア更新！';
                    recordEl.classList.add('rainbow');
                    fanfare(0, true);
                    const now = clock();
                    confettiRain(170, now);
                    for (let i = 0; i < 7; i++) firework(W * (0.12 + Math.random() * 0.76), H * (0.1 + Math.random() * 0.3), now + i * 300, 'top');
                    buzz([40, 30, 40, 30, 80]);
                } else {
                    recordEl.textContent = 'ハイスコア ' + S.high.toLocaleString('ja-JP') + ' 点';
                }
                recordEl.classList.remove('later');
                detail.classList.remove('later');
            }, 650);
        }
    }

    function multiplier() {
        return Math.min(RULE.comboMax, 1 + RULE.comboStep * S.alt);
    }

    function onClack(e, now) {
        if (e.speed < 150) return;
        const strength = Math.min(1, e.speed / 3500);
        clackSound(strength, e.square, e.top);
        S.shake = Math.max(S.shake, strength * 6);
        const [b1, b2] = phys.balls;
        const x = (b1.x + b2.x) / 2, y = (b1.y + b2.y) / 2;
        const good = e.square > 0.8;
        if (S.mode !== 'play') {
            sparks(x, y, strength, good, now);
            addFx(x, y, good ? 'カチッ' : 'コッ', 'small', now);
            return;
        }
        const prevAlt = S.alt, prevScore = S.score;
        const gap = now - S.lastHit;
        S.alt = (gap < 700 && S.lastTop !== null && e.top !== S.lastTop) ? (S.alt === 0 ? 2 : S.alt + 1) : 0;
        if (S.alt === 0) comboBreak(prevAlt);
        S.bottoms = e.top ? 0 : S.bottoms + 1;
        S.lastTop = e.top;
        S.lastHit = now;
        S.clacks++;
        if (e.top) S.tops++;
        S.bestAlt = Math.max(S.bestAlt, S.alt);
        let pts = e.top ? RULE.top : (S.bottoms >= RULE.bottomRepeat ? 0 : RULE.bottom);
        pts *= good ? RULE.square : (e.square < 0.5 ? RULE.glance : 1);
        pts = Math.round(pts * multiplier());
        S.score += pts;
        if (S.alt >= 2) comboNote(S.alt);
        sparks(x, y, strength, good, now);
        if (good && e.top) S.punch = Math.max(S.punch, 0.02 + 0.03 * strength);
        // 手の上で鳴ったときは、文字を玉の左右に出す（上の点数表示に重ならないように）
        if (e.top) addFx(x - 96, y + 40, good ? 'カチン！' : 'コッ', good ? 'big' : 'small', now);
        else addFx(x, y, good ? 'カチッ' : 'コッ', good && strength > 0.5 ? 'big' : 'small', now);
        const m = multiplier();
        if (pts > 0) {
            addFx(x + 66, y + (e.top ? 28 : 4), '+' + pts, 'points', now, {size: 18 + (m - 1) * 4.5, color: TIER[tierOf(S.alt)]});
            // コインが届いたときに、上の点数が増える
            coins(x, y, Math.min(10, 1 + Math.floor(pts / 25)), now);
            S.bank.push({at: now + 760, pts});
            ching(0.76);
        } else if (S.bottoms === RULE.bottomRepeat) addFx(W / 2, hud(HUD_LOW) + 20, '下ばかり！ 上でも鳴らそう', 'hint', now);
        // 節目
        if (e.top && !S.firstTop) {
            S.firstTop = true;
            if (!isMilestone(S.alt)) celebrate(1, now, false);
        }
        if (S.alt === RULE.feverAt) enterFever(now);
        else if (isMilestone(S.alt)) {
            celebrate(levelOf(S.alt), now, S.alt >= 50);
            if (S.alt === 100) kamiEffect(now);
            else if (S.alt >= 50) for (let i = 0; i < 3; i++) firework(W * (0.2 + 0.3 * i), H * (0.15 + Math.random() * 0.2), now + i * 150, 'back');
        }
        if (titleOf(prevScore) !== titleOf(S.score)) {
            fanfare(5, false);
            popper(20, now);
            S.boostAt = now;
        }
        if (!S.passedHigh && S.high > 0 && prevScore <= S.high && S.score > S.high) {
            S.passedHigh = true;
            fanfare(7, true);
            popper(40, now);
            S.boostAt = now;
        }
    }

    function onOuch(now) {
        if (S.mode !== 'play' || now < S.invUntil) return;
        const final = S.hp === 1; // 最後の1つ：音・文字・ふるえはやられ演出にまかせる
        if (!final) {
            tone('triangle', 220, 90, 0.18, 0.25);
            crackSound();
            buzz([60, 30, 60]);
            comboBreak(S.alt);
        }
        S.hp--;
        S.invUntil = now + RULE.invincible;
        S.alt = 0;
        S.bottoms = 0;
        S.lastHit = -9e9;
        S.ouchAt = now;
        S.shake = Math.max(S.shake, 14);
        flash('#ff3b30', 0.4, now);
        // 減ったハートが砕ける
        burst(hud(26 + S.hp * 32), hud(28), 16, {kind: 'shard', layer: 'top', speed: [150, 420], life: 700, size: 6, g: 1400, color: '#ff3b30'}, now);
        S.rings.push({x: hand.x, y: hand.y - 31, t: now, r0: 20, r1: 90, life: 300, color: '#ff3b30'});
        if (!final) addFx(hand.x + 44, hand.y - 60, 'いたっ！', 'big', now);
        if (S.hp <= 0) endGame(now);
    }

    // ------------------------------------------------------------ 入力（つかんだところから、指を動かした分だけ手が動く）
    // 触った場所へ手が飛ぶと、急な動きで玉が跳ねて手に当たってしまうため
    let grab = null;
    function point(e) {
        const r = cv.getBoundingClientRect();
        return [(e.clientX - r.left) / Z, (e.clientY - r.top) / Z];
    }
    function beginGrab(e) {
        const [x, y] = point(e);
        grab = {dx: hand.tx - x, dy: hand.ty - y};
    }
    function moveTo(e) {
        if (!grab || S.mode === 'over') return; // やられたあとは手が止まる
        const [x, y] = point(e);
        hand.tx = Math.max(50, Math.min(W - 50, x + grab.dx));
        // 上で鳴らした玉が上の点数表示に重ならない高さまで
        const [top, bottom] = handLimits();
        hand.ty = Math.max(top, Math.min(bottom, y + grab.dy));
    }
    cv.addEventListener('pointerdown', e => {
        e.preventDefault();
        audio();
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* なにもしない */ }
        if (S.mode === 'title') startGame(clock());
        beginGrab(e);
    });
    cv.addEventListener('pointermove', e => {
        // マウスはボタンを押さなくても動かせる（最初に動かしたところでつかんだことにする）
        if (e.pointerType === 'mouse' && !grab) beginGrab(e);
        if (e.pointerType === 'mouse' || e.buttons) moveTo(e);
    });
    const release = e => { if (e.pointerType !== 'mouse') grab = null; };
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', release);
    cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') grab = null; });

    document.getElementById('again').addEventListener('click', () => startGame(clock()));
    document.getElementById('share').addEventListener('click', () => {
        W100.tell('share');
        const text = 'カチカチ！アメリカンクラッカーで ' + S.score.toLocaleString('ja-JP') + '点・ランク' + rankOf(S.score) + '（上下カンカン ' + S.bestAlt + '連続・称号：' + titleOf(S.score) + '）';
        window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(W100.url ? W100.url(S.score + '-' + S.bestAlt) : (document.querySelector('link[rel=canonical]') || location).href.split(/[?#]/)[0]), '_blank', 'noopener');
    });

    // ------------------------------------------------------------ 進める
    const A_MAX = 5000; // 人の手首が出せる速さの上限（ふり回すだけでは鳴らない）
    let last = performance.now();
    function update(now) {
        const dt = Math.min(0.034, Math.max(0, (now - last) / 1000));
        last = now;
        // 突風：来る1秒前に知らせてから、玉を横に押す。時間がたつほど強い
        if (S.mode === 'play' && !S.gustWarn && now > S.nextGust - 1000) {
            S.gustWarn = now;
            S.gustDir = rnd() < 0.5 ? -1 : 1;
            addFx(W / 2, hud(HUD_LOW) + 20, S.gustDir > 0 ? '突風 →' : '← 突風', 'warn', now);
        }
        if (S.mode === 'play' && now > S.nextGust) {
            const power = RULE.gustBase + RULE.gustGrow * (now - S.startAt) / 1000;
            for (const b of phys.balls) b.vx += S.gustDir * power * (0.8 + rnd() * 0.4);
            S.gustAt = now;
            S.gustWarn = 0;
            S.nextGust = now + RULE.gustEvery[0] + rnd() * (RULE.gustEvery[1] - RULE.gustEvery[0]);
            windSound();
        }
        const N = 8, h = dt / N;
        for (let i = 0; i < N; i++) {
            const ay = Math.max(-A_MAX, Math.min(A_MAX, 1600 * (hand.ty - hand.y) - 80 * hand.vy));
            const ax = Math.max(-A_MAX, Math.min(A_MAX, 1600 * (hand.tx - hand.x) - 80 * hand.vx));
            hand.vy += ay * h; hand.y += hand.vy * h;
            hand.vx += ax * h; hand.x += hand.vx * h;
            for (const e of step(phys, h, hand)) {
                if (e.type === 'clack') onClack(e, now);
                else if (e.type === 'ouch') onOuch(now);
            }
        }
        if (S.alt > 0 && now - S.lastHit > 700) {
            if (S.mode === 'play') comboBreak(S.alt);
            S.alt = 0;
        }
        // 玉の残像のための、ここ数こまの位置
        phys.balls.forEach((b, i) => {
            S.trails[i].push([b.x, b.y]);
            if (S.trails[i].length > 8) S.trails[i].shift();
        });
        // 上下が10連続をこえると、玉からきらきらがこぼれる
        if (S.mode === 'play' && S.alt >= 10) {
            const fever = isFever();
            for (const b of phys.balls) {
                if (Math.random() < (fever ? 0.9 : 0.35)) {
                    burst(b.x + (Math.random() - 0.5) * 30, b.y + (Math.random() - 0.5) * 30, 1, {kind: 'glitter', layer: 'world', speed: [10, 60], life: 650, size: fever ? 9 : 7, g: -40, drag: 2, color: () => fever ? `hsl(${Math.random() * 360 | 0}, 100%, 72%)` : '#fff3a0'}, now);
                }
            }
        }
        // フィーバー中は花火が上がり続ける
        if (isFever() && now > S.nextFw) {
            firework(W * (0.12 + Math.random() * 0.76), H * (0.12 + Math.random() * 0.3), now, 'back');
            S.nextFw = now + 450 + Math.random() * 500;
        }
    }
    function frame(now) {
        if (fake === null) {
            const v = tickTime(now);
            update(v);
            draw(v);
        }
        requestAnimationFrame(frame);
    }

    // ------------------------------------------------------------ 描く
    function outlinedText(text, x, y, size, fill, stroke = '#111', align = 'center') {
        ctx.font = '900 ' + size + 'px ' + FONT;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, size * 0.16);
        ctx.strokeStyle = stroke;
        ctx.strokeText(text, x, y);
        ctx.fillStyle = fill;
        ctx.fillText(text, x, y);
    }
    // 虹色（時間とともに流れる）
    function rainbowFill(x0, x1, now) {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(now / 4 + i * 60) % 360}, 100%, 62%)`);
        return g;
    }
    // 金色（白い光の帯が横に流れる）
    function goldFill(x0, x1, now) {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        const p = (now / 1100) % 1.6 - 0.3;
        g.addColorStop(0, '#ffd84a');
        if (p > 0.1 && p < 0.9) {
            g.addColorStop(p - 0.1, '#ffc400');
            g.addColorStop(p, '#fffbe6');
            g.addColorStop(p + 0.1, '#ffc400');
        }
        g.addColorStop(1, '#ffb000');
        return g;
    }
    const paint = (color, x0, x1, now) => color === 'rainbow' ? rainbowFill(x0, x1, now) : color;
    // 4つの角をもつ星（きらきら）
    function star(c, x, y, s) {
        c.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4, rr = i % 2 ? s * 0.28 : s;
            c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        c.closePath();
        c.fill();
    }

    function drawBackground(now, fever) {
        if (fever) {
            // フィーバー：夜空のステージ
            const g = ctx.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.45, Math.hypot(W, H) * 0.6);
            g.addColorStop(0, '#5a1fa0');
            g.addColorStop(0.55, '#24104f');
            g.addColorStop(1, '#090320');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = '#ffffff';
            for (let i = 0; i < 46; i++) {
                ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(now / 380 + i * 1.3));
                star(ctx, ((i * 0.6180339) % 1) * W, ((i * 0.4142135 + 0.13) % 1) * H, 2 + (i % 3) * 1.6);
            }
            ctx.globalAlpha = 1;
        } else {
            // ふだん：黄色。上下カンカンが続くほど赤く熱くなる
            const heat = S.mode === 'play' ? Math.min(1, S.alt / RULE.feverAt) : 0;
            ctx.fillStyle = heat > 0 ? `hsl(${45 - heat * 45}, 95%, ${60 - heat * 8}%)` : '#ffd23f';
            ctx.fillRect(0, 0, W, H);
            ctx.save();
            ctx.globalAlpha = 0.14;
            ctx.fillStyle = '#fff';
            const off = (now / (40 - heat * 25)) % 60;
            for (let x = -H; x < W + H; x += 60) {
                ctx.beginPath();
                ctx.moveTo(x + off, 0);
                ctx.lineTo(x + off + 24, 0);
                ctx.lineTo(x + off + 24 - H, H);
                ctx.lineTo(x + off - H, H);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }
        // 突風の線（来る前の知らせと、吹いている間）
        const k = (now - S.gustAt) / 700;
        if (S.mode === 'play' && (k < 1 || S.gustWarn)) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,.85)';
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            const run = S.gustWarn ? (now - S.gustWarn) * 0.25 : (W + 240) * k;
            for (let i = 0; i < 8; i++) {
                const y = H * (0.16 + i * 0.09);
                const len = 50 + (i % 3) * 30;
                const p = (run + i * 97) % (W + 240) - 120;
                const x = S.gustDir > 0 ? p : W - p;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x - S.gustDir * len, y);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    // 後光：手のまわりから光の筋が回る。連続が増えるほど濃く、節目でぱっと強く、フィーバーで虹色
    function drawRays(now, fever) {
        const boost = Math.max(0, 1 - (now - S.boostAt) / 1400);
        const base = S.mode === 'play' ? Math.min(1, S.alt / RULE.feverAt) * 0.55 : 0;
        const k = fever ? 1 : Math.min(1, base + boost);
        if (k < 0.04) return;
        const R = Math.hypot(W, H), n = 18, rot = RM ? 0 : now / (fever ? 1300 : 2600);
        for (let i = 0; i < n; i++) {
            const a = rot + i * Math.PI * 2 / n;
            ctx.fillStyle = fever ? `hsla(${(i * 40 + now / 8) % 360}, 100%, 62%, .3)` : `rgba(255, 255, 255, ${0.34 * k})`;
            ctx.beginPath();
            ctx.moveTo(hand.x, hand.y);
            ctx.lineTo(hand.x + Math.cos(a - 0.075) * R, hand.y + Math.sin(a - 0.075) * R);
            ctx.lineTo(hand.x + Math.cos(a + 0.075) * R, hand.y + Math.sin(a + 0.075) * R);
            ctx.closePath();
            ctx.fill();
        }
    }

    // 画面の下に、いまの連続数を大きく
    function drawBigCombo(now, fever) {
        if (S.mode !== 'play' || S.alt < 5) return;
        const hit = Math.max(0, 1 - (now - S.lastHit) / 160);
        const base = Math.min(170, W * 0.42), size = Math.round(base * (1 + 0.12 * hit));
        const y = Math.min(H * 0.82, H - FOOT - base * 0.78); // 下の「連続」の字まで、X のボタンより上に
        ctx.save();
        ctx.globalAlpha = fever ? 0.55 : 0.22;
        ctx.font = '900 ' + size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = fever ? rainbowFill(W / 2 - size, W / 2 + size, now) : '#ffffff';
        ctx.fillText(String(S.alt), W / 2, y);
        ctx.font = '900 ' + Math.round(size * 0.18) + 'px ' + FONT;
        ctx.fillText('連続', W / 2, y + size * 0.58);
        ctx.restore();
    }

    // 大きな文字は玉の後ろに出す（玉が見えなくならないように）
    function drawBanner(now) {
        const b = S.banners[0];
        if (!b) return;
        if (!b.t) b.t = now;
        const age = now - b.t;
        if (age > b.life) {
            S.banners.shift();
            return;
        }
        const k = age / b.life;
        const size = Math.round(hud(Math.min(40, W * Z * 0.1)));
        ctx.save();
        ctx.globalAlpha = k > 0.78 ? (1 - k) / 0.22 : 1;
        ctx.translate(W / 2, H * 0.56 - 24 * (1 - Math.min(1, age / 220)) + 14 * k);
        outlinedText(b.text, 0, 0, size, '#e5e5e5');
        if (b.sub) outlinedText(b.sub, 0, size * 0.95, Math.round(size * 0.36), '#ffffff');
        ctx.restore();
    }

    // 腕（右上から）。玉が腕の後ろに隠れないよう、玉より先に描く
    function drawArm() {
        const x = hand.x, y = hand.y;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 4;
        ctx.fillStyle = '#3a86ff';
        ctx.beginPath();
        ctx.moveTo(x + 6, y - 56);
        ctx.lineTo(x + 30, y - 28);
        ctx.lineTo(W + 60, y - 150);
        ctx.lineTo(W + 60, y - 215);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    function drawHand(now) {
        // 当たったあとの当たらない間は、手が点滅する
        if (S.mode === 'play' && now < S.invUntil && Math.floor(now / 100) % 2 === 0) return;
        const x = hand.x, y = hand.y;
        const hurt = now - S.ouchAt < 400 || !!S.ko;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 4;
        // 輪っかを上からつまむこぶし（玉が当たると赤くなる）
        ctx.fillStyle = hurt ? '#ff8a80' : '#ffd6a5';
        ctx.beginPath();
        ctx.roundRect(x - 28, y - 58, 56, 44, 17);
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 3;
        for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.moveTo(x + i * 13, y - 50);
            ctx.lineTo(x + i * 13, y - 38);
            ctx.stroke();
        }
        // 輪っかをつまむ指
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(x - 8, y - 20, 16, 20, 7);
        ctx.fill();
        ctx.stroke();
    }

    function drawClacker(now, fever) {
        const r = phys.o.r;
        // 速く動く玉の残像（フィーバー中は虹色）
        S.trails.forEach(tr => {
            for (let j = 0; j < tr.length - 1; j++) {
                const [x0, y0] = tr[j], [x1, y1] = tr[j + 1];
                if (Math.hypot(x1 - x0, y1 - y0) < 10) continue;
                const k = (j + 1) / tr.length;
                ctx.globalAlpha = (fever ? 0.6 : 0.35) * k;
                ctx.fillStyle = fever ? `hsl(${(now / 3 + j * 40) % 360}, 100%, 62%)` : '#e8fffb';
                ctx.beginPath();
                ctx.arc(x0, y0, r * (0.45 + 0.5 * k), 0, Math.PI * 2);
                ctx.fill();
            }
        });
        ctx.globalAlpha = 1;
        // ひも：張っていればまっすぐ、たるんでいれば下にたわむ（夜空では白く）
        const line = fever ? '#ffffff' : '#111';
        ctx.strokeStyle = line;
        ctx.lineWidth = 3;
        for (const b of phys.balls) {
            const d = Math.hypot(b.x - hand.x, b.y - hand.y);
            const sag = Math.max(0, b.L - d) * 0.9;
            ctx.beginPath();
            ctx.moveTo(hand.x, hand.y);
            ctx.quadraticCurveTo((hand.x + b.x) / 2, (hand.y + b.y) / 2 + sag, b.x, b.y);
            ctx.stroke();
        }
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, 7, 0, Math.PI * 2);
        ctx.stroke();
        for (const b of phys.balls) {
            // 玉は背景（黄→赤）にまぎれない青緑。フィーバー中は光る
            ctx.save();
            if (fever) {
                ctx.shadowColor = `hsl(${(now / 5) % 360}, 100%, 60%)`;
                ctx.shadowBlur = 26;
            }
            ctx.fillStyle = '#12c2a8';
            ctx.beginPath();
            ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,.75)';
            ctx.beginPath();
            ctx.ellipse(b.x - r * 0.35, b.y - r * 0.38, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawRings(now) {
        S.rings = S.rings.filter(g => now - g.t < g.life);
        for (const g of S.rings) {
            const k = (now - g.t) / g.life;
            if (k < 0) continue;
            const rad = g.r0 + (g.r1 - g.r0) * (1 - Math.pow(1 - k, 3));
            ctx.globalAlpha = 1 - k;
            ctx.lineWidth = 7 * (1 - k) + 1;
            ctx.strokeStyle = g.rainbow ? `hsl(${(now / 2) % 360}, 100%, 65%)` : (g.color || '#ffffff');
            ctx.beginPath();
            ctx.arc(g.x, g.y, rad, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    // 粒は時間から位置を計算する（こまの間隔によらず同じ動き）。layer：back（花火）/ world（火花・きらきら）/ top（紙吹雪・コイン・かけら）
    function drawParticles(c, now, layer) {
        for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            const age = now - p.t;
            if (age > p.life) {
                P.splice(i, 1);
                continue;
            }
            if (age < 0 || p.layer !== layer) continue;
            const s = age / 1000;
            const e = Math.exp(-p.drag * s), d = (1 - e) / p.drag;
            let x = p.x + p.vx * d;
            let y = p.y + p.vy * d + 0.5 * p.g * s * s;
            c.globalAlpha = Math.max(0, 1 - Math.pow(age / p.life, 2));
            if (p.kind === 'spark') {
                const vx = p.vx * e, vy = p.vy * e + p.g * s;
                c.strokeStyle = p.color;
                c.lineWidth = p.size;
                c.lineCap = 'round';
                c.beginPath();
                c.moveTo(x, y);
                c.lineTo(x - vx * 0.025, y - vy * 0.025);
                c.stroke();
            } else if (p.kind === 'glitter') {
                c.fillStyle = p.color;
                star(c, x, y, p.size * (0.55 + 0.45 * Math.sin(age / 45 + p.rot)));
            } else if (p.kind === 'confetti') {
                x += Math.sin(s * 7 + p.rot) * 12;
                c.save();
                c.translate(x, y);
                c.rotate(p.rot + p.vr * s);
                c.scale(Math.cos(s * 9 + p.rot), 1);
                c.fillStyle = p.color;
                c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
                c.restore();
            } else if (p.kind === 'coin') {
                // はじめに跳ね上がり、そのあと点数へ吸いこまれる
                const s1 = 0.2, L = p.life / 1000;
                if (s > s1) {
                    const e1 = Math.exp(-p.drag * s1), d1 = (1 - e1) / p.drag;
                    const x1 = p.x + p.vx * d1, y1 = p.y + p.vy * d1 + 0.5 * p.g * s1 * s1;
                    const u = Math.min(1, (s - s1) / (L - s1)), uu = u * u, v = 1 - uu;
                    x = v * v * x1 + 2 * v * uu * x1 + uu * uu * p.tx;
                    y = v * v * y1 + 2 * v * uu * (y1 - 160) + uu * uu * p.ty;
                }
                c.globalAlpha = 1;
                c.save();
                c.translate(x, y);
                c.scale(Math.max(0.15, Math.abs(Math.cos(s * 14 + p.rot))), 1);
                c.fillStyle = '#ffcf33';
                c.strokeStyle = '#7a4b00';
                c.lineWidth = 2;
                c.beginPath();
                c.arc(0, 0, p.size, 0, Math.PI * 2);
                c.fill();
                c.stroke();
                c.strokeStyle = '#e09b00';
                c.beginPath();
                c.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
                c.stroke();
                c.fillStyle = 'rgba(255,255,255,.85)';
                c.fillRect(-p.size * 0.45, -p.size * 0.55, p.size * 0.3, p.size * 0.3);
                c.restore();
            } else if (p.kind === 'rocket' || p.kind === 'fw') {
                c.globalCompositeOperation = 'lighter';
                if (p.kind === 'rocket') {
                    const u = age / p.life;
                    y = p.y + (p.ty - p.y) * (1 - Math.pow(1 - u, 2));
                    x = p.x;
                    c.strokeStyle = 'rgba(255,240,200,.9)';
                    c.lineWidth = 3;
                    c.beginPath();
                    c.moveTo(x, y);
                    c.lineTo(x, y + 26);
                    c.stroke();
                } else {
                    const vx = p.vx * e, vy = p.vy * e + p.g * s;
                    c.strokeStyle = p.color;
                    c.lineWidth = p.size;
                    c.lineCap = 'round';
                    c.beginPath();
                    c.moveTo(x, y);
                    c.lineTo(x - vx * 0.06, y - vy * 0.06);
                    c.stroke();
                }
                c.globalCompositeOperation = 'source-over';
            } else {
                c.save();
                c.translate(x, y);
                c.rotate(p.rot + p.vr * s);
                c.fillStyle = p.color;
                c.strokeStyle = '#111';
                c.lineWidth = 1.5;
                c.beginPath();
                c.moveTo(0, -p.size);
                c.lineTo(p.size * 0.8, p.size * 0.6);
                c.lineTo(-p.size * 0.8, p.size * 0.6);
                c.closePath();
                c.fill();
                c.stroke();
                c.restore();
            }
        }
        c.globalAlpha = 1;
    }

    const LIFE = {points: 650, big: 600, small: 500, hint: 1400, warn: 1000};
    function drawFx(now) {
        S.fx = S.fx.filter(f => now - f.t < LIFE[f.kind]);
        for (const f of S.fx) {
            const k = (now - f.t) / LIFE[f.kind];
            ctx.save();
            ctx.globalAlpha = 1 - k * k;
            if (f.kind === 'points') {
                const pop = 1 + 0.4 * Math.max(0, 1 - k * 6);
                const size = Math.round(f.size * pop);
                outlinedText(f.text, f.x, f.y - k * 30, size, paint(f.color, f.x - size * 1.5, f.x + size * 1.5, now));
            } else if (f.kind === 'big') outlinedText(f.text, f.x, f.y - 30 - k * 30, 30, '#fff');
            else if (f.kind === 'small') outlinedText(f.text, f.x + 20, f.y - 30 - k * 30, 20, '#ffe66d');
            else if (f.kind === 'warn') outlinedText(f.text, f.x, f.y, Math.round(hud(34)), '#fff');
            else outlinedText(f.text, f.x, f.y, Math.round(hud(18)), '#fff');
            ctx.restore();
        }
    }

    // 画面のふちが、連続の色でぼんやり光る（鳴るたびに脈打つ）
    function drawVignette(now, fever) {
        if (S.mode !== 'play' || S.alt < 10) return;
        const hit = Math.max(0, 1 - (now - S.lastHit) / 250);
        const col = fever ? `hsla(${(now / 6) % 360}, 100%, 60%, ` : ['rgba(255,255,255,', 'rgba(255,230,109,', 'rgba(255,170,60,', 'rgba(255,110,180,'][tierOf(S.alt)];
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
        g.addColorStop(0, col + '0)');
        g.addColorStop(1, col + (0.25 + 0.3 * hit).toFixed(3) + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
    }

    function drawHeart(x, y, s, full) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(s / 24, s / 24);
        ctx.beginPath();
        ctx.moveTo(0, 9);
        ctx.bezierCurveTo(-16, -1, -10, -15, 0, -6);
        ctx.bezierCurveTo(10, -15, 16, -1, 0, 9);
        ctx.closePath();
        ctx.fillStyle = full ? '#ff3b30' : 'rgba(0,0,0,.18)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#111';
        ctx.stroke();
        ctx.restore();
    }

    // 文字は、盤面ほどは縮めない（はじめの画面の文は、まったく縮めない）。w・h・foot は、この中での画面の大きさ
    function drawHud(now, fever) {
        const title = S.mode === 'title', q = title ? 1 : Q, w = W * Z / q;
        ctx.save();
        ctx.scale(q / Z, q / Z);
        if (title) drawTitle(now, w, H * Z / q, FOOT * Z / q);
        else drawStatus(now, fever, w, q);
        ctx.restore();
    }
    function drawTitle(now, w, h, foot) {
        // 金色に光るタイトル
        const bob = 1 + 0.04 * Math.sin(now / 300);
        outlinedText('カチカチ！', w / 2, h * 0.1, Math.round(48 * bob), goldFill(w / 2 - 130, w / 2 + 130, now));
        outlinedText('アメリカンクラッカー', w / 2, h * 0.17, 26, '#ffffff');
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 5; i++) {
            ctx.globalAlpha = Math.max(0, Math.sin(now / 260 + i * 1.9));
            star(ctx, w / 2 + [-140, 130, -100, 150, 0][i], h * 0.1 + [-22, -16, 26, 22, -34][i], 9);
        }
        ctx.globalAlpha = 1;
        if (S.high > 0) outlinedText('ハイスコア ' + S.high.toLocaleString('ja-JP'), w / 2, h * 0.23, 18, '#fff');
        if (W100.rival) outlinedText('相手の記録 ' + W100.record, w / 2, h * (S.high > 0 ? 0.28 : 0.24), 24, '#ffe066');
        // 遊び方の文は、X のボタンが重なる下の空き（foot）より上に。背の低い画面では、行の間を詰めずに下から順に置く
        const low = h - foot, line = (k, px) => low < 640 ? low - px : low * k;
        const beat = 1 + 0.08 * Math.sin(now / 160);
        outlinedText('タップしてスタート', w / 2, line(0.86, 58), Math.round(24 * beat), '#fff');
        outlinedText('手を持って上下にふり、玉を鳴らそう', w / 2, line(0.915, 32), 16, '#fff');
        outlinedText('上と下で交互に鳴らすと点が大きくなる', w / 2, line(0.95, 12), 14, '#fff');
    }
    function drawStatus(now, fever, w, q) {
        // ハート（減った1つは、ふるえながらふくらんで消える）
        for (let i = 0; i < RULE.hp; i++) {
            const lost = i === S.hp && now - S.ouchAt < 350;
            const k = lost ? (now - S.ouchAt) / 350 : 0;
            drawHeart(26 + i * 32 + (lost ? (Math.random() - 0.5) * 8 : 0), 28, lost ? 28 * (1.5 - 0.5 * k) : 28, i < S.hp || lost);
        }
        // 点数：コインが届いた分だけ数え上がる
        let pending = 0, arrived = false;
        S.bank = S.bank.filter(b => {
            if (b.at > now) {
                pending += b.pts;
                return true;
            }
            arrived = true;
            return false;
        });
        if (arrived) S.scorePopAt = now;
        const target = S.score - pending;
        S.shown += (target - S.shown) * 0.3;
        if (Math.abs(target - S.shown) < 0.5) S.shown = target;
        const pop = Math.max(0, 1 - (now - S.scorePopAt) / 180);
        outlinedText(Math.round(S.shown).toLocaleString('ja-JP'), w / 2, 30, Math.round(32 + pop * 9), pop > 0 ? goldFill(w / 2 - 80, w / 2 + 80, now) : '#fff');
        if (S.alt >= 2) {
            const tier = tierOf(S.alt);
            const hit = Math.max(0, 1 - (now - S.lastHit) / 150);
            outlinedText('上下カンカン ' + S.alt + ' 連続', w / 2, 74, Math.round(22 + hit * 5), paint(TIER[tier], w / 2 - 120, w / 2 + 120, now));
            const beat = fever ? 1 + 0.12 * Math.abs(Math.sin(now / 90)) : 1;
            outlinedText('×' + multiplier().toFixed(1), w / 2, 99, Math.round(26 * beat), paint(TIER[tier], w / 2 - 40, w / 2 + 40, now));
            if (fever) outlinedText('フィーバー中！', w / 2, 126, 18, rainbowFill(w / 2 - 70, w / 2 + 70, now));
        }
        // 「連続」の字にかぶらないように、ハートのすぐ下に
        outlinedText('ハイスコア ' + Math.max(S.high, S.score).toLocaleString('ja-JP'), 14, 50, Math.max(13, 11.5 / q), '#fff', '#111', 'left');
    }

    function drawFlash(now) {
        S.flashes = S.flashes.filter(f => now - f.t < f.life);
        for (const f of S.flashes) {
            const k = (now - f.t) / f.life;
            if (k < 0) continue;
            ctx.globalAlpha = f.a * (1 - k);
            ctx.fillStyle = f.color;
            ctx.fillRect(0, 0, W, H);
        }
        ctx.globalAlpha = 1;
    }

    function draw(now) {
        const fever = isFever();
        ctx.setTransform(DPR * Z, 0, 0, DPR * Z, 0, 0);
        drawBackground(now, fever);
        ctx.save();
        if (!RM) {
            if (S.shake > 0.2) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
            // ズーム（いい音や節目で、画面がぐっと寄る）
            if (S.punch > 0.002) {
                ctx.translate(W / 2, H / 2);
                ctx.scale(1 + S.punch, 1 + S.punch);
                ctx.translate(-W / 2, -H / 2);
            }
        }
        S.shake *= 0.85;
        S.punch *= 0.82;
        applyCamera();
        drawRays(now, fever);
        drawParticles(ctx, now, 'back');
        drawBigCombo(now, fever);
        // 大きな文字は手より手前・玉より奥（文字が読めて、玉も見える）
        drawArm();
        drawHand(now);
        drawBanner(now);
        drawClacker(now, fever);
        drawRings(now);
        drawParticles(ctx, now, 'world');
        drawFx(now);
        ctx.restore();
        drawVignette(now, fever);
        drawHud(now, fever);
        drawKO();
        drawFlash(now);
        fctx.setTransform(DPR * Z, 0, 0, DPR * Z, 0, 0);
        fctx.clearRect(0, 0, W, H);
        drawParticles(fctx, now, 'top');
    }

    // ------------------------------------------------------------ やられ演出
    // カメラ：当たったところへぐっと寄り、スローの間さらにじわじわ寄る
    function applyCamera() {
        if (!S.ko || RM) return;
        const k = realNow - S.ko.real;
        const z = 1 + 0.22 * Math.min(1, k / 140) + 0.12 * Math.min(1, Math.max(0, (k - KO.stop) / 1300));
        ctx.translate(S.ko.x, S.ko.y);
        ctx.scale(z, z);
        ctx.translate(-S.ko.x, -S.ko.y);
    }
    // 5つの角の星（ピヨピヨ）
    function star5(x, y, r) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
            ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }
    function drawKO() {
        if (!S.ko) return;
        const k = realNow - S.ko.real;
        // 時間が止まったあと、まわりの色が抜けていく（やられ演出だけは色つきのまま）
        const gray = Math.min(1, Math.max(0, (k - KO.stop) / 900)) * 0.85;
        if (gray > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'saturation';
            ctx.globalAlpha = gray;
            ctx.fillStyle = 'hsl(0, 0%, 50%)';
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
        }
        // 集中線（止め絵の間はっきり、そのあと消えていく）
        if (k < 1400 && !RM) {
            let seed = Math.floor(k / 70) + 1;
            const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
            const R = Math.hypot(W, H);
            ctx.save();
            ctx.globalAlpha = (k < 900 ? 1 : 1 - (k - 900) / 500) * 0.85;
            ctx.fillStyle = '#111';
            for (let i = 0; i < 56; i++) {
                const a = i / 56 * Math.PI * 2 + r() * 0.1, rin = 110 + r() * 120, w = 0.006 + r() * 0.012;
                ctx.beginPath();
                ctx.moveTo(S.ko.x + Math.cos(a) * rin, S.ko.y + Math.sin(a) * rin);
                ctx.lineTo(S.ko.x + Math.cos(a - w) * R, S.ko.y + Math.sin(a - w) * R);
                ctx.lineTo(S.ko.x + Math.cos(a + w) * R, S.ko.y + Math.sin(a + w) * R);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }
        // 画面のひび
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        for (const [w, col] of [[5, 'rgba(0,0,0,.55)'], [2, 'rgba(255,255,255,.95)']]) {
            ctx.lineWidth = w;
            ctx.strokeStyle = col;
            for (const pts of S.ko.cracks) {
                ctx.beginPath();
                pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
                ctx.stroke();
            }
        }
        ctx.restore();
        // こぶしのたんこぶと、頭の上を回るピヨピヨの星（カメラに合わせて描く）
        ctx.save();
        applyCamera();
        const grow = Math.min(1, Math.max(0, (k - 200) / 300));
        if (grow > 0) {
            const bx = hand.x + 8, by = hand.y - 57, br = 4 + 10 * grow;
            ctx.fillStyle = '#ff6b6b';
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(bx, by, br, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,.8)';
            ctx.beginPath();
            ctx.arc(bx - br * 0.35, by - br * 0.45, br * 0.22, 0, Math.PI * 2);
            ctx.fill();
        }
        if (k > KO.stop) {
            ctx.fillStyle = '#ffe14d';
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
                const a = realNow / 260 + i * 2.094;
                star5(hand.x + Math.cos(a) * 40, hand.y - 86 + Math.sin(a) * 11, 9);
            }
        }
        ctx.restore();
        // 「いったーー！！」（止め絵の瞬間にドンと出る）
        const s = k < 160 ? 3 - 2 * (k / 160) : 1;
        ctx.save();
        ctx.translate(W / 2 + (k < 700 && !RM ? (Math.random() - 0.5) * 6 : 0), Math.min(H * 0.8, H - FOOT - 45));
        ctx.rotate(-0.06);
        ctx.scale(s, s);
        outlinedText('いったーー！！', 0, 0, Math.round(hud(Math.min(58, W * Z * 0.13))), '#ff3b30');
        ctx.restore();
    }

    // 確かめる用：時間を指定して進める（finger(t) は輪っかの目標の位置 [x, y] を返す）。ふだんの遊びには使わない
    window.__clacker = {
        S, P, phys: () => phys, hand, RULE,
        start() { fake = fake ?? performance.now(); const v = tickTime(fake); last = v; startGame(v); },
        seed(n) { let r = n; rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; },
        run(ms, finger) {
            fake = fake ?? performance.now();
            const end = fake + ms;
            for (; fake < end; fake += 1000 / 60) {
                const v = tickTime(fake);
                if (finger && S.mode !== 'over') { const [x, y] = finger(v); hand.tx = x; hand.ty = y; }
                update(v);
            }
            draw(vt);
            return {mode: S.mode, score: S.score, hp: S.hp, alt: S.alt, bestAlt: S.bestAlt, clacks: S.clacks, tops: S.tops, high: S.high};
        },
        draw() { draw(vt); },
        now: () => vt,
        real: () => fake,
        view: () => ({Z, Q, W, H, foot: FOOT, top: handLimits()[0], bottom: handLimits()[1]})
    };

    resetPhysics();
    requestAnimationFrame(frame);
})();
