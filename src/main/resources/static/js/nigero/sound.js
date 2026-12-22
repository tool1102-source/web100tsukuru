// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の sound.js を tools/to-web100.js で写したもの
// 音はその場で合成する（録音は使わない）
export function createSound(isMuted) {
    let ac = null, out = null, noise = null, bed = null;
    function on() {
        if (isMuted()) return false;
        if (!ac) {
            const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
            ac = new A(); out = ac.createDynamicsCompressor(); const g = ac.createGain(); g.gain.value = 0.75; out.connect(g).connect(ac.destination);
            noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = b; }
        }
        if (ac.state === 'suspended') ac.resume();
        return true;
    }
    const env = (g, t, a, v, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
    function hiss(f0, f1, dur, vol, q = 1, at = 0, a = 0.01) {
        if (!on()) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, a, vol, dur);
        s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + a + 0.05);
    }
    function tone(type, f0, f1, dur, vol, at = 0, a = 0.005) {
        if (!on()) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, a, vol, dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + a + 0.05);
    }
    // 歓声（ずっと鳴っている土台。盛り上がりで大きくなる）
    function crowd(level, sec = 0.4) {
        if (!on()) return;
        if (!bed) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 720; f.Q.value = 0.7; g.gain.value = 0.0001; s.connect(f).connect(g).connect(out); s.start(); bed = {g, f}; }
        const t = ac.currentTime; bed.g.gain.cancelScheduledValues(t); bed.g.gain.setTargetAtTime(Math.max(0.0001, level * 0.5), t, sec / 3); bed.f.frequency.setTargetAtTime(560 + level * 520, t, sec / 3);
    }
    return {
        on, crowd, state: () => ({ac: ac && ac.state, bed: !!bed}),
        quiet() { if (bed && ac) bed.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.05); },
        kick() { tone('sine', 190, 55, 0.13, 0.9); hiss(1500, 500, 0.06, 0.5); },
        net() { hiss(3200, 900, 0.22, 0.4, 0.8); },
        roar() { hiss(520, 1150, 2.4, 0.7, 0.6, 0, 0.18); hiss(900, 1500, 1.6, 0.35, 1.2, 0.05, 0.2); for (let i = 0; i < 3; i++) tone('sawtooth', 220 + i * 60, 330 + i * 70, 0.9, 0.025, 0.06 * i, 0.12); },
        cling(n) { tone('sine', 150 - n * 8, 70, 0.14, 0.8); hiss(700, 260, 0.1, 0.5); },
        whoosh(k) { hiss(300 + k * 700, 900 + k * 1200, 0.13, 0.12 + k * 0.3, 1.6, 0, 0.03); },
        fling(n) { hiss(500, 3400, 0.32, 0.6, 1.1); tone('triangle', 260, 260 * Math.pow(2, 0.7 + n * 0.17), 0.26, 0.4); for (let i = 0; i < n; i++) tone('sine', 480 + i * 110, 900 + i * 190, 0.2, 0.18, 0.05 + i * 0.05); },
        point(k = 0) { tone('triangle', 880 * Math.pow(1.06, k), 1320 * Math.pow(1.06, k), 0.1, 0.2); tone('sine', 1760 * Math.pow(1.06, k), 1760 * Math.pow(1.06, k), 0.16, 0.12, 0.07); },
        rock(i, n) { const s = [523, 659, 784, 659][i % 4]; tone('sine', s, s, 0.32, 0.24); if (n) tone('sine', s * 1.5, s * 1.5, 0.3, 0.05 + n * 0.03); },
        jump() { tone('sine', 260, 620, 0.2, 0.3); hiss(500, 1800, 0.25, 0.2); },
        suu() { hiss(5200, 3000, 0.5, 0.5, 1.4, 0, 0.04); hiss(620, 900, 1.1, 0.7, 0.8, 0.06, 0.08); for (const f of [196, 233, 262, 294]) tone('sawtooth', f, f * 0.94, 0.8, 0.035, 0.1, 0.08); tone('sine', 130, 50, 0.16, 0.8); },
        oops() { tone('triangle', 330, 180, 0.25, 0.25); },
        slide() { hiss(1800, 600, 0.42, 0.24, 0.8); },
        thud(i = 0) { tone('sine', 120 + i * 5, 50, 0.13, 0.55); hiss(420, 160, 0.08, 0.35); },
        land(n) { tone('sine', 110 + n * 9, 60 + n * 4, 0.12, 0.8); tone('triangle', 210 + n * 28, 200 + n * 26, 0.09, 0.22); hiss(500, 200, 0.09, 0.45); },
        hug() { tone('triangle', 520, 780, 0.12, 0.2); tone('triangle', 660, 990, 0.14, 0.2, 0.1); },
        notice() { tone('square', 740, 740, 0.09, 0.07); tone('square', 988, 988, 0.16, 0.07, 0.1); },
        shutter() { hiss(4200, 2600, 0.05, 0.6, 2); hiss(3000, 1800, 0.06, 0.5, 2, 0.09); },
        paper() { hiss(1600, 3600, 0.4, 0.22, 0.7, 0, 0.1); tone('sine', 140, 60, 0.12, 0.6, 0.42); },
        whistle() { for (const [at, d] of [[0, 0.22], [0.32, 0.7]]) for (const f of [2350, 2480]) tone('square', f, f * 1.01, d, 0.07, at); }
    };
}
