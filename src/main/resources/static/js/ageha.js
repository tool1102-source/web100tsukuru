// No.006「アゲハ蝶と火の粉」の本体（試作は ageha-proto/index.html）
(() => {
    'use strict';
    const cv = document.getElementById('game');
    const ctx = cv.getContext('2d');
    // 動きを減らす設定の人には、画面のゆれと光を弱める
    const RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const FONT = 'system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
    let W = 0, H = 0, DPR = 1, FOOT = 0; // FOOT は、X の中で開いたときに X のボタンが重なる下の空き（CSS の --foot）

    function resize() {
        DPR = Math.min(2, window.devicePixelRatio || 1);
        FOOT = parseFloat(getComputedStyle(cv).getPropertyValue('--foot')) || 0;
        const r = cv.getBoundingClientRect();
        W = r.width;
        H = r.height;
        cv.width = Math.round(W * DPR);
        cv.height = Math.round(H * DPR);
    }
    window.addEventListener('resize', resize);
    resize();

    // web100 の中では、シェアの URL と遊ばれた数を play.js に任せる（試作では何もしない）
    const W100 = window.WEB100 || {rival: 0, record: '', tell() {}, versus: () => ''};
    const store = {
        get(k, d) { try { const v = localStorage.getItem('ageha-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
        set(k, v) { try { localStorage.setItem('ageha-' + k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } }
    };

    // ------------------------------------------------------------ 決まり
    const RULE = {
        duration: 40000,                                   // 火の粉が降る長さ
        segs: 20, segHp: 3,                                // 盾は20のかけら。1つのかけらは3回まで受け止められる
        shieldR: 72, shieldThick: 12,                      // 盾（上向きの弧）の大きさと厚み
        arcFrom: -Math.PI * 0.94, arcTo: -Math.PI * 0.06,  // 弧の向き（左から上を通って右まで）
        lift: 64,                                          // 指で隠れないよう、盾は指より少し上（マウスのときは0）
        butterflyHp: 3, invincible: 1400,                  // アゲハ蝶は3回当たると燃えてしまう。当たったあとしばらくは当たらない
        rate: [1.3, 6.5],                                  // 火の粉の数（1秒あたり、はじめ→おわり）
        aim: [0.12, 0.45],                                 // アゲハ蝶をねらって落ちてくる割合（はじめ→おわり）
        fall: [120, 230],                                  // 落ちる速さ（px/秒、はじめ→おわり）
        tall: 634, slow: 1.3,                              // 画面の高さがこれより低いときは、落ちる速さをゆるめる（ふつうのスマホの高さと、ゆるめ方の強さ）
        bigFrom: 15000, bigEvery: [2600, 4600], bigDamage: 2, // 15秒から大きな火の塊（かけらを2回分焦がす）
        calm: 1600                                         // 火の粉がやんでから、かけらになるまで
    };
    const lerp = (a, b, k) => a + (b - a) * k;
    const segAngle = i => RULE.arcFrom + (RULE.arcTo - RULE.arcFrom) * (i + 0.5) / RULE.segs;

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
    const buffers = {};
    function noise(len, curve) {
        const key = len + ':' + curve;
        if (!buffers[key]) {
            const b = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate);
            const d = b.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, curve);
            buffers[key] = b;
        }
        return buffers[key];
    }
    function play(buf, filterType, freq, vol, at) {
        const src = ac.createBufferSource();
        src.buffer = buf;
        const f = ac.createBiquadFilter();
        f.type = filterType;
        f.frequency.value = freq;
        const g = ac.createGain();
        g.gain.value = vol;
        src.connect(f).connect(g).connect(ac.destination);
        src.start(at || ac.currentTime);
    }
    function note(freq, at, dur, vol, type = 'sine') {
        const o = ac.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g).connect(ac.destination);
        o.start(at);
        o.stop(at + dur + 0.02);
    }
    // 火の粉が盾に当たる「ジュッ」
    let lastSizzle = 0;
    function sizzle(big) {
        if (!soundOn() || ac.currentTime - lastSizzle < 0.03) return;
        lastSizzle = ac.currentTime;
        play(noise(big ? 0.25 : 0.12, 2), 'highpass', big ? 1800 : 3200, big ? 0.4 : 0.2);
    }
    // かけらが燃えつきる「パチッ」
    function crack() {
        if (!soundOn()) return;
        play(noise(0.05, 3), 'bandpass', 2400, 0.5);
    }
    // アゲハ蝶に当たった
    function hurtSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        const o = ac.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(620, t);
        o.frequency.exponentialRampToValueAtTime(160, t + 0.35);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.22, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
        o.connect(g).connect(ac.destination);
        o.start(t);
        o.stop(t + 0.42);
        play(noise(0.3, 2), 'lowpass', 900, 0.3);
    }
    // かけらを置いたときの「リン」（置くたびに少しずつ高く）
    const PENTA = [0, 2, 4, 7, 9];
    function chime(i, delay) {
        if (!soundOn()) return;
        const n = PENTA[i % 5] + 12 * Math.floor(i / 5);
        const f = 587.33 * Math.pow(2, n / 12);
        const at = ac.currentTime + (delay || 0);
        note(f, at, 0.9, 0.07);
        note(f * 2, at, 0.5, 0.025);
    }
    function clearSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => note(f, t + i * 0.12, 1.8 - i * 0.1, 0.06));
    }
    function overSound() {
        if (!soundOn()) return;
        const t = ac.currentTime;
        [392, 349.23, 311.13, 261.63].forEach((f, i) => note(f, t + i * 0.28, 0.9, 0.08, 'triangle'));
    }
    function buzz(pattern) {
        if (muted) return;
        try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ふるえなくても遊べる */ }
    }

    // ------------------------------------------------------------ 状態
    const S = {
        mode: 'title', // title（はじめ）/ play（火の粉）/ calm（やんだ）/ ending（すくう）/ clear / over
        startAt: 0, calmAt: 0, endAt: 0, clearAt: 0, overAt: 0,
        segs: [], sparks: [], frags: [], heart: null, bfly: null,
        blocked: 0, invUntil: 0, hurtAt: -9e9, nextSpawn: 0, nextBig: 0, wind: 0, windTarget: 0, nextWind: 0,
        placed: 0, score: 0, high: store.get('high', 0), newHigh: false, reason: '', shake: 0, flash: null
    };
    const P = []; // 粒（火の粉のしぶき・灰・きらきら）
    const finger = {x: 0, y: 0, down: false, type: 'mouse'};
    const shield = {x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0};
    let rnd = Math.random;
    let fake = null;
    const clock = () => fake ?? performance.now();

    function newButterfly(now) {
        return {x: W / 2, y: H * 0.66, vx: 0, vy: 0, tx: W / 2, ty: H * 0.66, nextTarget: now + 600, hp: RULE.butterflyHp, dart: false, fallen: false, rot: 0};
    }

    function startGame(now) {
        W100.tell('start');
        Object.assign(S, {
            mode: 'play', startAt: now, segs: Array.from({length: RULE.segs}, () => ({hp: RULE.segHp, hitAt: -9e9})),
            sparks: [], frags: [], heart: null, bfly: newButterfly(now), blocked: 0, invUntil: 0, hurtAt: -9e9,
            nextSpawn: now + 900, nextBig: now + RULE.bigFrom, wind: 0, windTarget: 0, nextWind: now + 4000,
            placed: 0, score: 0, newHigh: false, reason: '', shake: 0, flash: null
        });
        P.length = 0;
        shield.x = shield.tx = W / 2;
        shield.y = shield.ty = H * 0.56;
        shield.vx = shield.vy = 0;
        document.getElementById('over').hidden = true;
    }

    // ------------------------------------------------------------ 演出の粒
    function burst(x, y, n, o, now) {
        for (let i = 0; i < n; i++) {
            const a = (o.angle ?? Math.random() * Math.PI * 2) + (o.spread ? (Math.random() - 0.5) * o.spread : 0);
            const sp = o.speed[0] + Math.random() * (o.speed[1] - o.speed[0]);
            P.push({x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: now, life: o.life * (0.7 + Math.random() * 0.6),
                size: o.size * (0.6 + Math.random() * 0.8), color: typeof o.color === 'function' ? o.color() : o.color,
                kind: o.kind || 'dot', g: o.g ?? 0, drag: o.drag ?? 3, rot: Math.random() * 6.28});
        }
        if (P.length > 600) P.splice(0, P.length - 600);
    }
    const EMBER = () => ['#ffd36b', '#ff9b3d', '#ff6a2a', '#fff1b8'][Math.random() * 4 | 0];

    // ------------------------------------------------------------ 火の粉
    function progress(now) {
        return Math.min(1, Math.max(0, (now - S.startAt) / RULE.duration));
    }
    // 背の低い画面（X の中で開いた小さい iPhone など）で同じ速さのまま落とすと、早く届くぶん狙いが外れにくく、クリアが約半分に減る。
    // 高さに合わせてゆるめ、ふつうのスマホと同じくらいの難しさにする（まねた遊び手3人に300回ずつ遊ばせて決めた）
    const slowdown = () => Math.min(1, Math.pow(H / RULE.tall, RULE.slow));
    function spawnSpark(now, big) {
        const k = progress(now);
        const fall = lerp(RULE.fall[0], RULE.fall[1], k) * (0.8 + rnd() * 0.4) * (big ? 0.7 : 1) * slowdown();
        let x;
        if (rnd() < lerp(RULE.aim[0], RULE.aim[1], k)) {
            // アゲハ蝶をねらう：落ちるまでの間にアゲハ蝶が動く分を少しだけ見込む
            const tFall = (S.bfly.y + 10) / fall;
            x = S.bfly.x + S.bfly.vx * tFall * 0.4 - S.wind * tFall + (rnd() - 0.5) * 50;
        } else {
            x = rnd() * W;
        }
        S.sparks.push({x, y: -10, vx: S.wind, vy: fall, r: big ? 8 : 3.2, big, phase: rnd() * 6.28, trail: []});
    }

    function hitShield(s, now) {
        const dx = s.x - shield.x, dy = s.y - shield.y;
        const d = Math.hypot(dx, dy);
        if (Math.abs(d - RULE.shieldR) > RULE.shieldThick / 2 + s.r) return false;
        const a = Math.atan2(dy, dx);
        if (a < RULE.arcFrom || a > RULE.arcTo) return false;
        const i = Math.floor((a - RULE.arcFrom) / (RULE.arcTo - RULE.arcFrom) * RULE.segs);
        const seg = S.segs[i];
        if (!seg || seg.hp <= 0) return false; // 穴はすり抜ける
        seg.hp = Math.max(0, seg.hp - (s.big ? RULE.bigDamage : 1));
        seg.hitAt = now;
        S.blocked++;
        sizzle(s.big);
        burst(s.x, s.y, s.big ? 18 : 8, {speed: [60, s.big ? 260 : 170], life: 420, size: 2.4, g: 260, color: EMBER}, now);
        if (seg.hp === 0) {
            // かけらが燃えつきて、灰になって落ちる
            crack();
            const a2 = segAngle(i);
            burst(shield.x + Math.cos(a2) * RULE.shieldR, shield.y + Math.sin(a2) * RULE.shieldR, 10, {speed: [10, 60], life: 1400, size: 3, g: 60, drag: 1.5, kind: 'ash', color: () => (Math.random() < 0.5 ? '#6b5b6e' : '#ff8a3d')}, now);
            if (S.segs.every(g => g.hp === 0)) gameOver('shield', now);
        }
        return true;
    }

    function hurtButterfly(s, now) {
        const b = S.bfly;
        b.hp--;
        S.invUntil = now + RULE.invincible;
        S.hurtAt = now;
        S.shake = Math.max(S.shake, 10);
        S.flash = {color: '#ff4a2a', a: RM ? 0.12 : 0.35, t: now, life: 300};
        hurtSound();
        buzz(60);
        burst(b.x, b.y, 22, {speed: [40, 220], life: 700, size: 3, g: 120, color: EMBER}, now);
        if (b.hp <= 0) gameOver('butterfly', now);
    }

    function updateSparks(dt, now) {
        const live = S.mode === 'play' || S.mode === 'calm';
        for (let i = S.sparks.length - 1; i >= 0; i--) {
            const s = S.sparks[i];
            s.trail.push([s.x, s.y]);
            if (s.trail.length > 7) s.trail.shift();
            s.vx += (S.wind - s.vx) * Math.min(1, dt * 1.5);
            s.x += (s.vx + Math.sin(now / 300 + s.phase) * 18) * dt;
            s.y += s.vy * dt;
            if (live && hitShield(s, now)) {
                S.sparks.splice(i, 1);
                continue;
            }
            const b = S.bfly;
            if (live && !b.fallen && now >= S.invUntil && Math.hypot(s.x - b.x, s.y - b.y) < 15 + s.r) {
                S.sparks.splice(i, 1);
                hurtButterfly(s, now);
                continue;
            }
            if (s.y > H + 20) S.sparks.splice(i, 1);
        }
    }

    // ------------------------------------------------------------ アゲハ蝶（ひらひら、ときどき急に飛ぶ）
    function updateButterfly(dt, now) {
        const b = S.bfly;
        if (!b) return;
        if (b.fallen) {
            b.vy += 260 * dt;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.rot += 3 * dt;
            return;
        }
        if (S.mode === 'clear') {
            // 月へ飛んでいく
            b.tx = W - 70;
            b.ty = 88;
            b.dart = false;
        } else if (now > b.nextTarget) {
            b.dart = S.mode === 'play' && rnd() < 0.18;
            if (S.mode === 'ending') {
                // かけらをすくう間は、ハートのまわりを舞う
                const h = S.heart;
                b.tx = h.x + (rnd() - 0.5) * h.s * 2.6;
                b.ty = h.y - h.s * 0.9 + (rnd() - 0.5) * h.s * 0.6;
            } else {
                b.tx = 50 + rnd() * (W - 100);
                b.ty = H * (0.44 + rnd() * 0.38);
            }
            b.nextTarget = now + (b.dart ? 500 : 700 + rnd() * 1000);
        }
        const maxV = b.dart ? 250 : (S.mode === 'clear' ? 170 : 140), acc = b.dart ? 900 : 420;
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy) || 1;
        const want = Math.min(maxV, d * 2.2);
        const dvx = dx / d * want - b.vx, dvy = dy / d * want - b.vy, dv = Math.hypot(dvx, dvy) || 1;
        const a = Math.min(acc * dt, dv);
        b.vx += dvx / dv * a;
        b.vy += dvy / dv * a;
        b.x += b.vx * dt;
        b.y += b.vy * dt + Math.sin(now / 90) * 0.5;
        if (S.mode !== 'clear') {
            b.x = Math.max(30, Math.min(W - 30, b.x));
            b.y = Math.max(S.mode === 'ending' ? 60 : H * 0.4, Math.min(H * 0.88, b.y));
        }
    }

    // ------------------------------------------------------------ おわり：残ったかけらをすくって、ハートの隅へ
    function startEnding(now) {
        S.mode = 'ending';
        S.endAt = now;
        const s = Math.min(W * 0.3, 120);
        S.heart = {x: W / 2, y: H * 0.4, s, at: now, nook: {x: W / 2 - s * 0.42, y: H * 0.4 + s * 0.12}};
        S.frags = [];
        S.segs.forEach((seg, i) => {
            if (seg.hp <= 0) return;
            const a = segAngle(i);
            // ox, oy：器の中での位置 / sx, sy：ハートの隅での位置（収まるときに決める）
            S.frags.push({x: shield.x + Math.cos(a) * RULE.shieldR, y: shield.y + Math.sin(a) * RULE.shieldR,
                vx: Math.cos(a) * 30, vy: -20 - Math.random() * 30, placed: false,
                ox: (Math.random() - 0.5) * 44, oy: -Math.random() * 14, sx: 0, sy: 0,
                seed: Math.random() * 6.28, bright: seg.hp / RULE.segHp});
            seg.hp = 0;
        });
        S.bfly.nextTarget = now;
    }
    // 自動で、すくい上げてハートの隅に置く（指は使わない）：
    //   漂う → 光の器（盾をひっくり返した形）に集まる → 器ごとハートの隅まで上がる → ひとつずつ「リン」と収まる
    const SCOOP = {drift: 1300, gather: 2400, lift: 3600, step: 150};
    const ease = k => k * k * (3 - 2 * k);
    function bowlPos(now) {
        const h = S.heart, e = now - S.endAt;
        const k = ease(Math.min(1, Math.max(0, (e - SCOOP.gather) / (SCOOP.lift - SCOOP.gather))));
        return {x: lerp(W / 2, h.nook.x, k), y: lerp(H * 0.74, h.nook.y + 34, k)};
    }
    function updateFrags(dt, now) {
        const h = S.heart, e = now - S.endAt, bowl = bowlPos(now);
        S.frags.forEach((f, i) => {
            if (!f.placed && S.mode === 'ending' && e > SCOOP.lift + i * SCOOP.step) {
                f.placed = true;
                const k = S.placed++;
                const a = k * 2.4, rr = 4 + Math.sqrt(k) * 4.2;
                f.sx = Math.cos(a) * rr;
                f.sy = Math.sin(a) * rr * 0.8;
                chime(k);
                burst(h.nook.x, h.nook.y, 6, {speed: [20, 110], life: 600, size: 2.6, kind: 'star', color: '#fff3c4'}, now);
            }
            let tx = null, ty = null, stiff = 0;
            if (f.placed) {
                tx = h.nook.x + f.sx;
                ty = h.nook.y + f.sy;
                stiff = 7;
            } else if (e > SCOOP.drift) {
                tx = bowl.x + f.ox;
                ty = bowl.y - 16 + f.oy;
                stiff = e > SCOOP.gather ? 9 : 3.5;
            }
            if (tx !== null) {
                f.x += (tx - f.x) * Math.min(1, dt * stiff);
                f.y += (ty - f.y) * Math.min(1, dt * stiff);
                return;
            }
            // はじめは、ふわふわ漂う
            f.vx += (Math.sin(now / 700 + f.seed) * 16 - f.vx) * dt;
            f.vy += (10 - f.vy) * dt * 0.8;
            f.x = Math.max(16, Math.min(W - 16, f.x + f.vx * dt));
            f.y = Math.max(40, Math.min(H - 40, f.y + f.vy * dt));
        });
        if (S.mode === 'ending' && S.frags.every(f => f.placed) && e > SCOOP.lift + S.frags.length * SCOOP.step + 600) startClear(now);
    }

    function startClear(now) {
        S.mode = 'clear';
        S.clearAt = now;
        const hpLeft = S.bfly.hp;
        S.score = S.placed * 100 + hpLeft * 300 + S.blocked * 10;
        clearSound();
        buzz([30, 40, 30]);
        S.bfly.nextTarget = now;
        S.flash = {color: '#fff6dc', a: RM ? 0.15 : 0.45, t: now, life: 600};
        setTimeout(() => showResult(), 2800);
    }

    function gameOver(reason, now) {
        if (S.mode === 'over') return;
        S.mode = 'over';
        S.reason = reason;
        S.overAt = now;
        S.score = S.blocked * 10 + Math.round(Math.min(RULE.duration, now - S.startAt) / 100);
        if (reason === 'butterfly') {
            S.bfly.fallen = true;
            S.bfly.vy = -60;
        }
        overSound();
        setTimeout(() => showResult(), 1800);
    }

    function showResult() {
        if (S.mode !== 'clear' && S.mode !== 'over') return;
        const clear = S.mode === 'clear';
        W100.tell('end');
        if (S.score > S.high) {
            S.high = S.score;
            S.newHigh = true;
            store.set('high', S.high);
        }
        document.getElementById('over-title').textContent = clear ? 'クリア' : 'ゲームオーバー';
        document.getElementById('over-lead').textContent = clear ? 'アゲハ蝶は月へ飛んでいった'
            : (S.reason === 'butterfly' ? 'アゲハ蝶の羽に火がついてしまった' : '盾が燃えつきてしまった');
        document.getElementById('over-score').textContent = S.score.toLocaleString('ja-JP') + ' 点';
        document.getElementById('over-record').textContent = S.newHigh ? 'ハイスコア更新！' : 'ハイスコア ' + S.high.toLocaleString('ja-JP') + ' 点';
        const detail = document.getElementById('over-detail');
        detail.textContent = '';
        const lines = clear
            ? ['残った想い ' + S.placed + ' / ' + RULE.segs, 'アゲハ蝶の傷 ' + (RULE.butterflyHp - S.bfly.hp) + ' / ' + RULE.butterflyHp, '受け止めた火の粉 ' + S.blocked]
            : ['もちこたえた時間 ' + Math.round(Math.min(RULE.duration, S.overAt - S.startAt) / 1000) + ' 秒', '受け止めた火の粉 ' + S.blocked];
        for (const l of lines) {
            const div = document.createElement('div');
            div.textContent = l;
            detail.appendChild(div);
        }
        // シェアから来たとき：相手との差を、くわしい数の上に出す
        const vs = W100.versus(S.score);
        if (vs) { const v = document.createElement('div'); v.textContent = vs; v.style.cssText = 'color:#ffe066;font-weight:900;font-size:17px'; detail.prepend(v); }
        document.getElementById('over').hidden = false;
    }

    // ------------------------------------------------------------ 入力
    function point(e) {
        const r = cv.getBoundingClientRect();
        finger.x = e.clientX - r.left;
        finger.y = e.clientY - r.top;
        finger.type = e.pointerType;
    }
    cv.addEventListener('pointerdown', e => {
        e.preventDefault();
        audio();
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* なにもしない */ }
        point(e);
        finger.down = true;
        if (S.mode === 'title') startGame(clock());
    });
    cv.addEventListener('pointermove', e => point(e));
    const up = () => { finger.down = false; };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    document.getElementById('again').addEventListener('click', () => startGame(clock()));
    document.getElementById('share').addEventListener('click', () => {
        W100.tell('share');
        const text = S.mode === 'clear'
            ? 'アゲハ蝶と火の粉をクリア！ ' + S.score.toLocaleString('ja-JP') + '点（残った想い ' + S.placed + '/' + RULE.segs + '）'
            : 'アゲハ蝶と火の粉で ' + S.score.toLocaleString('ja-JP') + '点';
        window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(W100.url ? W100.url(S.score + (S.mode === 'clear' ? '-1-' + S.placed : '-0-' + Math.round(Math.min(RULE.duration, S.overAt - S.startAt) / 1000))) : (document.querySelector('link[rel=canonical]') || location).href.split(/[?#]/)[0]), '_blank', 'noopener');
    });

    // ------------------------------------------------------------ 進める
    let last = performance.now();
    function update(now) {
        const dt = Math.min(0.034, Math.max(0, (now - last) / 1000));
        last = now;
        // 盾は指にばねで追いつく
        if (S.mode === 'play' || S.mode === 'calm') {
            shield.tx = finger.x;
            shield.ty = finger.y - (finger.type === 'mouse' ? 0 : RULE.lift);
            const N = 4, h = dt / N;
            for (let i = 0; i < N; i++) {
                shield.vx += (1400 * (shield.tx - shield.x) - 70 * shield.vx) * h;
                shield.vy += (1400 * (shield.ty - shield.y) - 70 * shield.vy) * h;
                shield.x += shield.vx * h;
                shield.y += shield.vy * h;
            }
        }
        if (S.mode === 'play') {
            const k = progress(now);
            // 風：ときどき向きと強さが変わる
            if (now > S.nextWind) {
                S.windTarget = (rnd() - 0.5) * 2 * lerp(10, 50, k);
                S.nextWind = now + 4000 + rnd() * 3000;
            }
            S.wind += (S.windTarget - S.wind) * Math.min(1, dt * 0.8);
            while (now > S.nextSpawn) {
                spawnSpark(now, false);
                // 火の粉の数は画面の幅に比例させる（幅520pxで決めた密度を、スマホの狭い画面でも同じにする）
                S.nextSpawn += 1000 / (lerp(RULE.rate[0], RULE.rate[1], k) * W / 520) * (0.5 + rnd());
            }
            if (now > S.nextBig) {
                spawnSpark(now, true);
                S.nextBig = now + RULE.bigEvery[0] + rnd() * (RULE.bigEvery[1] - RULE.bigEvery[0]);
            }
            if (now - S.startAt >= RULE.duration) {
                // 火の粉がやむ：まだ降っている火の粉は、その場でふっと消える（やんだあとに当たらない）
                S.mode = 'calm';
                S.calmAt = now;
                for (const s of S.sparks) burst(s.x, s.y, 3, {speed: [5, 30], life: 900, size: 2.2, g: -20, drag: 1.5, color: '#ffcf8a'}, now);
                S.sparks.length = 0;
            }
        } else if (S.mode === 'calm' && now - S.calmAt > RULE.calm) {
            startEnding(now);
        }
        updateSparks(dt, now);
        updateButterfly(dt, now);
        if (S.mode === 'ending' || S.mode === 'clear') updateFrags(dt, now);
    }
    function frame(now) {
        if (fake === null) {
            update(now);
            draw(now);
        }
        requestAnimationFrame(frame);
    }

    // ------------------------------------------------------------ 描く
    function outlinedText(text, x, y, size, fill, align = 'center', stroke = 'rgba(5,6,20,.85)') {
        ctx.font = '900 ' + size + 'px ' + FONT;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(3, size * 0.14);
        ctx.strokeStyle = stroke;
        ctx.strokeText(text, x, y);
        ctx.fillStyle = fill;
        ctx.fillText(text, x, y);
    }

    const STARS = Array.from({length: 60}, (_, i) => [((i * 0.6180339) % 1), ((i * 0.4142135 + 0.07) % 1) * 0.75, 0.6 + (i % 3) * 0.5, i * 1.7]);
    function drawBackground(now) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0a0d2e');
        g.addColorStop(0.6, '#161246');
        g.addColorStop(1, '#22164f');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // 星
        ctx.fillStyle = '#ffffff';
        for (const [sx, sy, r, ph] of STARS) {
            ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(now / 900 + ph));
            ctx.beginPath();
            ctx.arc(sx * W, sy * H, r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        // 月
        const mx = W - 70, my = 88;
        const mg = ctx.createRadialGradient(mx, my, 10, mx, my, 120);
        mg.addColorStop(0, 'rgba(255, 244, 200, .35)');
        mg.addColorStop(1, 'rgba(255, 244, 200, 0)');
        ctx.fillStyle = mg;
        ctx.fillRect(mx - 120, my - 120, 240, 240);
        ctx.fillStyle = '#fff4cf';
        ctx.beginPath();
        ctx.arc(mx, my, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(220, 205, 150, .35)';
        ctx.beginPath();
        ctx.arc(mx - 8, my - 6, 6, 0, Math.PI * 2);
        ctx.arc(mx + 9, my + 8, 4, 0, Math.PI * 2);
        ctx.fill();
        // 上のほうの火の明かり（火の粉が降っている間だけ）
        let fire = 0;
        if (S.mode === 'play') fire = 0.35 + 0.35 * progress(now);
        else if (S.mode === 'calm') fire = Math.max(0, 0.7 * (1 - (now - S.calmAt) / RULE.calm));
        else if (S.mode === 'over' && S.reason) fire = 0.4;
        if (fire > 0) {
            const fg = ctx.createLinearGradient(0, 0, 0, H * 0.35);
            fg.addColorStop(0, `rgba(255, 110, 40, ${fire * (0.85 + 0.15 * Math.sin(now / 130))})`);
            fg.addColorStop(1, 'rgba(255, 110, 40, 0)');
            ctx.fillStyle = fg;
            ctx.fillRect(0, 0, W, H * 0.35);
        }
    }

    function drawSparks() {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const s of S.sparks) {
            // 尾（先ほど細く、うすく）
            const tr = s.trail;
            for (let i = 1; i < tr.length; i++) {
                const k = i / tr.length;
                ctx.strokeStyle = `rgba(255, ${110 + 60 * k | 0}, 30, ${0.55 * k})`;
                ctx.lineWidth = s.r * (0.6 + 1.1 * k);
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(tr[i - 1][0], tr[i - 1][1]);
                ctx.lineTo(tr[i][0], tr[i][1]);
                ctx.stroke();
            }
            // ゆらめく光
            const fl = 0.8 + 0.2 * Math.sin(s.phase + s.y / 9);
            const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 4);
            g.addColorStop(0, `rgba(255, 230, 150, ${0.95 * fl})`);
            g.addColorStop(0.3, `rgba(255, 140, 40, ${0.6 * fl})`);
            g.addColorStop(1, 'rgba(255, 80, 20, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(s.x - s.r * 4, s.y - s.r * 4, s.r * 8, s.r * 8);
            ctx.fillStyle = '#fff6d8';
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r * 0.7, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    // 光の盾（僕）：かけらごとに、焦げると橙色になって揺らぎ、燃えつきると穴になる
    function drawShield(now) {
        if (S.mode !== 'play' && S.mode !== 'calm' && !(S.mode === 'over' && S.reason === 'butterfly')) return;
        const R = RULE.shieldR, span = (RULE.arcTo - RULE.arcFrom) / RULE.segs;
        ctx.save();
        // 形の目安（燃えつきた所もうっすら）
        ctx.strokeStyle = 'rgba(160, 200, 255, .12)';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 6]);
        ctx.beginPath();
        ctx.arc(shield.x, shield.y, R, RULE.arcFrom, RULE.arcTo);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'butt';
        S.segs.forEach((seg, i) => {
            if (seg.hp <= 0) return;
            const a0 = RULE.arcFrom + span * i + 0.012, a1 = a0 + span - 0.024;
            const hot = Math.max(0, 1 - (now - seg.hitAt) / 250);
            const k = seg.hp / RULE.segHp;
            const col = k > 0.99 ? [170, 215, 255] : k > 0.5 ? [255, 200, 130] : [255, 120, 60];
            const flick = k < 0.99 ? 0.75 + 0.25 * Math.sin(now / 60 + i) : 1;
            ctx.strokeStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${0.18 * flick})`;
            ctx.lineWidth = RULE.shieldThick + 12;
            ctx.beginPath();
            ctx.arc(shield.x, shield.y, R, a0, a1);
            ctx.stroke();
            ctx.strokeStyle = hot > 0 ? `rgba(255, 255, 255, ${0.6 + 0.4 * hot})` : `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${0.85 * flick})`;
            ctx.lineWidth = RULE.shieldThick;
            ctx.beginPath();
            ctx.arc(shield.x, shield.y, R, a0, a1);
            ctx.stroke();
        });
        // 盾をささえる光（僕）
        const cg = ctx.createRadialGradient(shield.x, shield.y, 2, shield.x, shield.y, 30);
        cg.addColorStop(0, 'rgba(200, 230, 255, .55)');
        cg.addColorStop(1, 'rgba(200, 230, 255, 0)');
        ctx.fillStyle = cg;
        ctx.fillRect(shield.x - 30, shield.y - 30, 60, 60);
        ctx.restore();
    }

    // アゲハ蝶：黄色の羽に黒いふち、後ろの羽に青い点と橙の目玉、尾がある。羽ばたくと羽の幅が変わる
    function wingFore(c) {
        c.beginPath();
        c.moveTo(2, -3);
        c.bezierCurveTo(12, -30, 40, -36, 47, -27);
        c.bezierCurveTo(46, -14, 34, -4, 4, 1);
        c.closePath();
    }
    function wingHind(c) {
        c.beginPath();
        c.moveTo(3, 2);
        c.bezierCurveTo(28, -1, 38, 12, 31, 23);
        c.lineTo(33, 37);
        c.lineTo(26, 27);
        c.bezierCurveTo(18, 31, 8, 23, 3, 7);
        c.closePath();
    }
    function drawButterflyAt(x, y, now, scale, rot, hurt, alpha) {
        const flap = 0.3 + 0.7 * Math.abs(Math.sin(now / 75));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.scale(scale, scale);
        for (const side of [1, -1]) {
            ctx.save();
            ctx.scale(side * flap, 1);
            // 後ろの羽
            wingHind(ctx);
            ctx.fillStyle = hurt ? '#ff7b5a' : '#ffd84d';
            ctx.fill();
            ctx.lineWidth = 4;
            ctx.strokeStyle = '#1b1b24';
            ctx.stroke();
            ctx.fillStyle = '#3aa0ff';
            for (const [bx, by] of [[22, 18], [15, 21], [28, 12]]) {
                ctx.beginPath();
                ctx.arc(bx, by, 2.6, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillStyle = '#ff7a3a';
            ctx.beginPath();
            ctx.arc(8, 15, 3, 0, Math.PI * 2);
            ctx.fill();
            // 前の羽
            wingFore(ctx);
            ctx.fillStyle = hurt ? '#ff9b6a' : '#ffe066';
            ctx.fill();
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(6, -3);
            ctx.lineTo(36, -26);
            ctx.moveTo(8, -1);
            ctx.lineTo(42, -16);
            ctx.moveTo(10, -10);
            ctx.lineTo(22, -26);
            ctx.stroke();
            ctx.restore();
        }
        // 胴と触角
        ctx.fillStyle = '#1b1b24';
        ctx.beginPath();
        ctx.ellipse(0, 2, 3, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1b1b24';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-1, -11);
        ctx.quadraticCurveTo(-6, -20, -9, -22);
        ctx.moveTo(1, -11);
        ctx.quadraticCurveTo(6, -20, 9, -22);
        ctx.stroke();
        ctx.restore();
    }
    function drawButterfly(now) {
        const b = S.bfly;
        if (!b) return;
        const blink = now < S.invUntil && Math.floor(now / 110) % 2 === 0;
        const hurt = now - S.hurtAt < 300 || b.fallen;
        // やさしい光の輪（守る相手がどこかわかるように）
        if (!b.fallen) {
            const gg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, 46);
            gg.addColorStop(0, 'rgba(255, 230, 120, .28)');
            gg.addColorStop(1, 'rgba(255, 230, 120, 0)');
            ctx.fillStyle = gg;
            ctx.fillRect(b.x - 46, b.y - 46, 92, 92);
        }
        let scale = 0.78;
        if (S.mode === 'clear') scale *= Math.max(0.25, 1 - (now - S.clearAt) / 3000);
        drawButterflyAt(b.x, b.y, now, scale, b.rot + Math.max(-0.4, Math.min(0.4, b.vx / 500)), hurt, blink ? 0.45 : (b.fallen ? 0.8 : 1));
    }

    function heartPath(x, y, s) {
        ctx.beginPath();
        ctx.moveTo(x, y + 0.8 * s);
        ctx.bezierCurveTo(x - 1.3 * s, y + 0.05 * s, x - 0.75 * s, y - 0.95 * s, x, y - 0.35 * s);
        ctx.bezierCurveTo(x + 0.75 * s, y - 0.95 * s, x + 1.3 * s, y + 0.05 * s, x, y + 0.8 * s);
        ctx.closePath();
    }
    function drawHeart(now) {
        const h = S.heart;
        if (!h) return;
        const appear = Math.min(1, (now - h.at) / 900);
        ctx.save();
        ctx.globalAlpha = appear;
        // 灯り（クリアで満ちていく）
        const fill = S.mode === 'clear' ? Math.min(1, (now - S.clearAt) / 1200) : S.placed / Math.max(1, S.frags.length) * 0.35;
        heartPath(h.x, h.y, h.s);
        const hg = ctx.createRadialGradient(h.x, h.y, 5, h.x, h.y, h.s * 1.2);
        hg.addColorStop(0, `rgba(255, 210, 170, ${0.15 + 0.55 * fill})`);
        hg.addColorStop(1, `rgba(255, 120, 160, ${0.05 + 0.35 * fill})`);
        ctx.fillStyle = hg;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = `rgba(255, 220, 235, ${0.55 + 0.4 * fill})`;
        ctx.stroke();
        // 隅のくぼみ（ここに置く）
        if (S.mode === 'ending') {
            const pulse = 0.5 + 0.5 * Math.sin(now / 300);
            ctx.strokeStyle = `rgba(255, 243, 196, ${0.35 + 0.4 * pulse})`;
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 5]);
            ctx.beginPath();
            ctx.arc(h.nook.x, h.nook.y, 22 + 3 * pulse, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.restore();
    }

    function drawFrags(now) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const f of S.frags) {
            const tw = 0.75 + 0.25 * Math.sin(now / 180 + f.seed);
            const r = 5 + 2 * f.bright;
            const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 3.2);
            g.addColorStop(0, `rgba(255, 250, 225, ${0.95 * tw})`);
            g.addColorStop(0.35, `rgba(255, 215, 140, ${0.5 * tw})`);
            g.addColorStop(1, 'rgba(255, 180, 100, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(f.x - r * 3.2, f.y - r * 3.2, r * 6.4, r * 6.4);
        }
        ctx.restore();
    }

    // すくい上げる光の器（盾をひっくり返した形）。全部収まったら消える
    function drawBowl(now) {
        if (S.mode !== 'ending' || !S.heart) return;
        const e = now - S.endAt;
        const show = Math.min(1, Math.max(0, (e - SCOOP.drift + 300) / 500));
        const fade = Math.max(0, 1 - Math.max(0, e - (SCOOP.lift + S.frags.length * SCOOP.step)) / 500);
        const a = show * fade;
        if (a <= 0) return;
        const b = bowlPos(now);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(170, 215, 255, ${0.16 * a})`;
        ctx.lineWidth = 20;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 44, 46, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();
        ctx.strokeStyle = `rgba(200, 230, 255, ${0.7 * a})`;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 44, 46, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();
        ctx.restore();
    }

    function drawParticles(now) {
        ctx.save();
        for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            const age = now - p.t;
            if (age > p.life) {
                P.splice(i, 1);
                continue;
            }
            if (age < 0) continue;
            const s = age / 1000, e = Math.exp(-p.drag * s), d = (1 - e) / p.drag;
            const x = p.x + p.vx * d + (p.kind === 'ash' ? Math.sin(s * 3 + p.rot) * 8 : 0);
            const y = p.y + p.vy * d + 0.5 * p.g * s * s;
            ctx.globalAlpha = Math.max(0, 1 - Math.pow(age / p.life, 2));
            ctx.globalCompositeOperation = p.kind === 'ash' ? 'source-over' : 'lighter';
            ctx.fillStyle = p.color;
            if (p.kind === 'star') {
                const r = p.size * 2;
                ctx.beginPath();
                for (let k = 0; k < 8; k++) {
                    const a = k * Math.PI / 4, rr = k % 2 ? r * 0.3 : r;
                    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
                }
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.arc(x, y, p.size, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function drawHud(now) {
        if (S.mode === 'title') {
            outlinedText('アゲハ蝶と火の粉', W / 2, H * 0.14, Math.round(Math.min(44, W * 0.11)), '#ffe9a8');
            outlinedText('降ってくる火の粉から、アゲハ蝶を守ろう', W / 2, H * 0.21, 16, '#ffffff');
            if (S.high > 0) outlinedText('ハイスコア ' + S.high.toLocaleString('ja-JP'), W / 2, H * 0.26, 15, '#ffd84d');
            if (W100.rival) outlinedText('相手の記録 ' + W100.record, W / 2, H * (S.high > 0 ? 0.31 : 0.27), 22, '#ffe066');
            // 遊び方の文は、X のボタンが重なる下の空き（FOOT）より上に。背の低い画面では、行の間を詰めずに下から順に置く
            const low = H - FOOT, line = (k, px) => low < 640 ? low - px : low * k;
            const beat = 1 + 0.06 * Math.sin(now / 200);
            outlinedText('タップしてスタート', W / 2, line(0.86, 56), Math.round(22 * beat), '#ffffff');
            outlinedText('指で光の盾を動かして、火の粉を受け止める', W / 2, line(0.915, 31), 14, '#dfe6ff');
            outlinedText('盾は受けるたびに焦げて、欠けていく', W / 2, line(0.95, 12), 13, '#dfe6ff');
            return;
        }
        // アゲハ蝶の残り（羽の印）
        for (let i = 0; i < RULE.butterflyHp; i++) {
            ctx.save();
            ctx.globalAlpha = i < S.bfly.hp ? 1 : 0.25;
            // 羽を開いた形で描く（羽ばたきの時刻を固定）
            drawButterflyAt(26 + i * 30, 30, 118, 0.32, 0, false, i < S.bfly.hp ? 1 : 0.3);
            ctx.restore();
        }
        if (S.mode === 'play' || S.mode === 'calm') {
            // 火の粉がやむまで
            const left = Math.max(0, RULE.duration - (now - S.startAt));
            const bw = Math.min(200, W * 0.42), bx = W / 2 - bw / 2, by = 22;
            ctx.fillStyle = 'rgba(255,255,255,.15)';
            ctx.fillRect(bx, by, bw, 6);
            ctx.fillStyle = '#ffb347';
            ctx.fillRect(bx, by, bw * (left / RULE.duration), 6);
            outlinedText(S.mode === 'calm' ? '火の粉がやんだ' : '火の粉がやむまで ' + Math.ceil(left / 1000) + ' 秒', W / 2, 44, 14, '#ffe9a8');
            const alive = S.segs.filter(g => g.hp > 0).length;
            outlinedText('想い ' + alive + ' / ' + RULE.segs, W / 2, 66, 14, alive <= 5 ? '#ff8a6a' : '#cfe3ff');
        } else if (S.mode === 'ending') {
            outlinedText('残った想い ' + S.frags.length + ' / ' + RULE.segs, W / 2, 30, 16, '#ffe9a8');
        }
    }

    function draw(now) {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        drawBackground(now);
        ctx.save();
        if (!RM && S.shake > 0.2) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
        S.shake *= 0.85;
        drawHeart(now);
        drawButterfly(now);
        drawShield(now);
        drawSparks();
        drawBowl(now);
        drawFrags(now);
        drawParticles(now);
        ctx.restore();
        drawHud(now);
        if (S.flash) {
            const k = (now - S.flash.t) / S.flash.life;
            if (k >= 1) S.flash = null;
            else if (k >= 0) {
                ctx.globalAlpha = S.flash.a * (1 - k);
                ctx.fillStyle = S.flash.color;
                ctx.fillRect(0, 0, W, H);
                ctx.globalAlpha = 1;
            }
        }
    }

    // 確かめる用：時間を指定して進める（finger(t) は [x, y, 押しているか] を返す）。ふだんの遊びには使わない
    window.__ageha = {
        S, P, RULE, shield, finger,
        start() { fake = fake ?? performance.now(); last = fake; startGame(fake); },
        seed(n) { let r = n; rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; },
        run(ms, fn) {
            fake = fake ?? performance.now();
            const end = fake + ms;
            for (; fake < end; fake += 1000 / 60) {
                if (fn) {
                    const [x, y, down] = fn(fake);
                    finger.x = x;
                    finger.y = y;
                    finger.down = !!down;
                }
                update(fake);
            }
            draw(fake);
            return {mode: S.mode, t: Math.round((fake - S.startAt) / 100) / 10, hp: S.bfly && S.bfly.hp,
                segs: S.segs.filter(g => g.hp > 0).length, frags: S.frags.length, placed: S.placed, blocked: S.blocked, score: S.score};
        },
        draw() { draw(fake); },
        now: () => fake
    };

    S.bfly = newButterfly(performance.now());
    requestAnimationFrame(frame);
})();
