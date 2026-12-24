// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の view.js を tools/to-web100.js で写したもの
// 絵：競技場・人・カメラ・芝の切れはし。ゲームの状態（core.js）を受け取って描くだけ
import * as THREE from './vendor/three.module.js';
import {Crew, dress, HIP, FACE, NP} from './people.js?v=f7eb6c8c9b';
import * as Q from './poses.js?v=f7eb6c8c9b';
import {buildStadium} from './stadium.js?v=f7eb6c8c9b';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, ease = u => u * u * (3 - 2 * u);
const TAU = Math.PI * 2;
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const MAX = 48;

export function createView(canvas) {
    const renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x14204a); scene.fog = new THREE.Fog(0x14204a, 60, 130);
    const cam = new THREE.PerspectiveCamera(46, 1, 0.3, 200);
    scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x4d8a55, 1.75));
    const sun = new THREE.DirectionalLight(0xfff6e0, 2.3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {left: -17, right: 17, top: 22, bottom: -22, near: 5, far: 70}); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.5;
    scene.add(sun, sun.target);
    const field = buildStadium(scene), crew = new Crew(scene, MAX);

    // ---- ボール
    const ball = (() => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#23262f';
        for (const [u, v] of [[32, 30], [96, 30], [160, 30], [224, 30], [0, 78], [64, 78], [128, 78], [192, 78], [256, 78], [32, 122], [128, 4], [160, 122]]) { x.beginPath(); for (let i = 0; i < 5; i++) x.lineTo(u + Math.cos(i * TAU / 5) * 13, v + Math.sin(i * TAU / 5) * 11); x.fill(); }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshLambertMaterial({map: t})); m.castShadow = true; scene.add(m); return m;
    })();

    // ---- 足もとの輪（しがみついた重さ。5つたまると次で潰れる）
    const ring = [];
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.2, 14, 1, i / 5 * TAU + 0.07, TAU / 5 - 0.14), new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false})); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; scene.add(m); ring.push(m); }

    // ---- 粒（芝・紙吹雪・汗）
    const PN = 420, bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({side: THREE.DoubleSide}), PN); bits.frustumCulled = false; bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(bits);
    const pt = Array.from({length: PN}, () => ({life: 0})); let pi = 0;
    const col = new THREE.Color(), m4 = new THREE.Matrix4(), eu = new THREE.Euler(), qu = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    for (let i = 0; i < PN; i++) bits.setColorAt(i, col.set('#fff'));
    function spray(n, x, y, z, o) {
        for (let i = 0; i < n; i++) {
            const k = pi++ % PN, p = pt[k], a = Math.random() * TAU, v = (o.v || 3) * (0.4 + Math.random() * 0.8);
            Object.assign(p, {x: x + (Math.random() - 0.5) * (o.w || 0.3), y: y + Math.random() * 0.2, z: z + (Math.random() - 0.5) * (o.w || 0.3), vx: Math.sin(a) * v + (o.dx || 0), vz: Math.cos(a) * v + (o.dz || 0), vy: (o.up || 3) * (0.5 + Math.random()), life: (o.life || 0.7) * (0.7 + Math.random() * 0.6), g: o.g === undefined ? 12 : o.g, size: (o.size || 1) * (0.6 + Math.random() * 0.8), rx: Math.random() * 6, ry: Math.random() * 6, w: o.flut || 0});
            p.max = p.life; bits.setColorAt(k, col.set(o.c[Math.random() * o.c.length | 0]));
        }
        bits.instanceColor.needsUpdate = true;
    }
    const GRASS = ['#1f7a30', '#48c45c', '#7bdc6a', '#5c4326'], PAPER = ['#ff5a1f', '#ffffff', '#ffd23f', '#ff8a4a'];

    // ---- 人の見た目を覚えておく
    const actors = []; // {L, cur, i, ph, ...}
    let seedLook = 5; const lookRand = () => (seedLook = (seedLook * 16807) % 2147483647) / 2147483647;
    const byKey = new Map();
    function actor(key, kind) {
        let a = byKey.get(key);
        if (!a) { a = {L: dress(kind, lookRand), cur: null, i: actors.length, ph: Math.random() * 6, tm: Math.random() * 6, style: Math.floor(lookRand() * 4), yaw: null, sw: 0, seen: 0}; if (a.i >= MAX) return null; actors.push(a); byKey.set(key, a); crew.paint(a.i, a.L); }
        return a;
    }
    function reset() { actors.length = 0; byKey.clear(); seedLook = 5 + (Math.random() * 1e6 | 0); for (let i = 0; i < MAX; i++) crew.hide(i); for (const p of pt) p.life = 0; vis.swing = vis.spin = vis.spinV = vis.twist = 0; }
    function put(a, x, y, z, yaw, target, face, rate, dt, size = 1) {
        if (!a.cur) { a.cur = target.slice(); } else { const k = 1 - Math.exp(-dt * rate); for (let j = 0; j < NP; j++) a.cur[j] += (target[j] - a.cur[j]) * k; }
        a.seen = frame; a.x = x; a.y = y + (HIP + a.cur[0]) * size; a.z = z;
        crew.put(a.i, x, a.y, z, yaw, a.cur, a.L, a.L.who === 'bear' ? FACE.bear : face, size);
    }

    const vis = {swing: 0, spin: 0, spinV: 0, twist: 0, meYaw: Math.PI, bank: 0};
    let frame = 0, W = 1, H = 1;
    const C = {mode: 'shoot', p: new THREE.Vector3(0, 2, 6), l: new THREE.Vector3(0, 1, -8), k: 1, shake: 0, zoom: 1, punch: 0};
    const tp = new THREE.Vector3(), tl = new THREE.Vector3();

    function resize(w, h, dpr) {
        W = w; H = h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    }
    // 横幅と縦の両方が入る距離
    const dist = (w, h) => { const t = Math.tan(cam.fov * Math.PI / 360); return Math.max(w / (2 * t * cam.aspect), h / (2 * t)); };

    const run = (a, sp, dt, k = 1.55) => { a.ph += sp * k * dt; return a.ph; };

    // g：ゲームの状態、s：場面 {mode, t, shot}、dt：ゲームの時間、rdt：本当の時間
    function draw(g, s, dt, rdt) {
        frame++;
        const p = g.p, T = s.now;
        crew.begin();
        // ---------------- 自分
        const me = actor('me', 'me');
        const sp = Math.hypot(p.vx, p.vz), shaking = p.n > 0 ? clamp(p.meter * 1.15 + p.P * 0.22, 0, 1) : 0;
        if (s.mode === 'run') {
            vis.swing += (shaking - vis.swing) * (1 - Math.exp(-dt * 9));
            vis.spinV += ((p.n && p.meter > 0.25 ? 5 + p.meter * 15 : 0) - vis.spinV) * (1 - Math.exp(-dt * 8));
            vis.spin += vis.spinV * dt; if (vis.spinV < 0.4) vis.spin = wrap(vis.spin) * Math.exp(-dt * 10);
            vis.twist += ((p.n ? clamp(s.sx, -1, 1) * 0.9 * Math.min(1, p.P * 1.4) : 0) - vis.twist) * (1 - Math.exp(-dt * 22));
            const turn = wrap(p.dir - vis.meYaw); vis.bank += (clamp(turn * 1.6, -0.45, 0.45) - vis.bank) * (1 - Math.exp(-dt * 8));
            vis.meYaw = p.dir;
            const yaw = p.dir + vis.spin + vis.twist;
            run(me, Math.max(sp, 2.2), dt, p.n ? 1.9 : 1.5);
            me.tm += dt;
            let q, f = FACE.hype;
            const cel = p.cel; let yw = yaw, rate = 16;
            if (cel && cel.k === 'slide') { q = Q.kneeSlide(cel.t); f = FACE.hype; rate = 24; spray(2, p.x - Math.sin(p.dir) * 0.4, 0.05, p.z - Math.cos(p.dir) * 0.4, {c: GRASS, v: 1.6, up: 3.2, life: 0.5, dx: -p.vx * 0.15, dz: -p.vz * 0.15}); }
            else if (cel && cel.k === 'suu') { const u = clamp((cel.t - 0.12) / 0.54, 0, 1); q = cel.t < 0.12 ? Q.getUp(0.45) : cel.down ? Q.suuLand(cel.t - 0.66) : Q.suuAir(u); f = cel.down ? FACE.hype : FACE.strain; yw = cel.d0 + (wrap(-cel.d0) + TAU) * u; rate = 26; vis.meYaw = 0; }
            else if (cel) { q = Q.cradle(T); f = FACE.joy; rate = 12; }
            else if (p.n && vis.swing > 0.35) { q = Q.spinPose(T, vis.swing); f = FACE.strain; }
            else if (p.n) { q = Q.runDrag(me.ph, T, p.w); f = p.w >= 3 ? FACE.strain : FACE.joy; }
            else if (g.t < 1.3) q = Q.runPoint(me.ph, T);
            else q = (me.tm % 9) < 6 ? Q.runPlane(me.ph, T, vis.bank) : Q.runPoint(me.ph, T);
            if (p.boost > 0.2 && !p.n) f = FACE.joy;
            put(me, p.x, p.y, p.z, yw, q, f, rate, dt);
        } else if (s.mode === 'crush') {
            const up = g.landed >= g.stats.pile;
            p.dir += wrap(0.15 - p.dir) * (1 - Math.exp(-dt * 8)); put(me, p.x, 0, p.z + 0.95, p.dir, Q.flat(T, up), up ? FACE.joy : FACE.strain, 12, dt);
        } else if (s.mode === 'stop') {
            put(me, p.x, 0, p.z, p.dir, s.t < 1.6 ? Q.roar(T) : Q.bow(T), s.t < 1.6 ? FACE.shock : FACE.sad, 9, dt);
        } else { // 蹴る前・蹴る・雄たけび
            const u = s.kick;
            if (u < 0) put(me, 0.35, 0, -11.6, 0, Q.stand(T, 0), FACE.hype, 10, rdt);
            else if (u < 0.34) put(me, mix(0.35, 0.25, u / 0.34), 0, mix(-11.6, -10.75, u / 0.34), 0, Q.kick(u / 0.34), FACE.strain, 30, rdt);
            else if (s.net < 0) put(me, 0.25, 0, -10.5, 0, Q.kick(1), FACE.hype, 12, rdt);
            else put(me, mix(0.25, p.x, ease(clamp(s.net / 0.5, 0, 1))), 0, mix(-10.5, p.z, ease(clamp(s.net / 0.5, 0, 1))), 0, Q.roar(T), FACE.hype, 14, rdt);
            vis.meYaw = 0;
        }
        // ---------------- 仲間
        let slotN = 0; const clung = g.mates.filter(m => m.st === 'cling').length;
        for (const m of g.mates) {
            const a = actor('m' + m.id, m.kind); if (!a) continue;
            const big = m.kind === 'mascot' ? 1.2 : 1, v = Math.hypot(m.vx, m.vz);
            a.tm += dt;
            if (a.st !== m.st) { a.st = m.st; a.stT = 0; a.y0 = a.y; } a.stT += dt;
            if (s.mode !== 'run' && s.mode !== 'crush' && s.mode !== 'stop') { put(a, m.x, 0, m.z, m.dir, s.net >= 0 ? Q.cheer(T, a.i) : Q.stand(T, a.i), s.net >= 0 ? FACE.joy : FACE.hype, 10, rdt, big); a.yaw = m.dir; continue; }
            if (m.st === 'wait') { put(a, m.x, 0, m.z, m.dir, Q.cheer(T, a.i), FACE.joy, 12, dt, big); a.yaw = m.dir; }
            else if (m.st === 'run') { a.yaw = m.dir; put(a, m.x, m.out ? hop(Math.abs(m.x) - 25.6) + hop(m.z - 5.4) : 0, m.z, m.dir, Q.runJoy(run(a, Math.max(v, 2), dt), T, m.kind === 'boss' ? 1 : a.style), a.i % 3 ? FACE.joy : FACE.hype, 13, dt, big); }
            else if (m.st === 'dive') { a.yaw = m.dir; put(a, m.x, m.y, m.z, m.dir, Q.dive(clamp(m.t / m.len, 0, 1)), FACE.hype, 24, dt, big); }
            else if (m.st === 'down') {
                if (m.how === 'slide') { put(a, m.x, 0, m.z, m.dir, Q.slide(m.t), m.t < 0.35 ? FACE.shock : FACE.joy, 22, dt, big); if (v > 1.5 && Math.random() < 0.5) spray(1, m.x + Math.sin(m.dir) * 0.8, 0.05, m.z + Math.cos(m.dir) * 0.8, {c: GRASS, v: 1.4, up: 2.6, life: 0.5}); }
                else { a.yaw = m.dir; const q = Q.onBack(T + a.i); if (v > 1) q[2] = Math.sin(m.t * 12) * 1.2; put(a, m.x, 0, m.z, a.yaw, q, FACE.shock, 14, dt, big); }
            } else if (m.st === 'up') { a.yaw = m.dir; put(a, m.x, 0, m.z, m.dir, Q.getUp(clamp(m.t / 0.35, 0, 1)), FACE.joy, 16, dt, big); }
            else if (m.st === 'fly') { const q = Q.flail(T, a.i); q[1] = -m.t * m.spin; q[2] = Math.sin(m.t * 5 + a.i) * 0.5; if (!a.fly) { a.fly = true; a.cur = q.slice(); } a.cur[1] = q[1]; put(a, m.x, m.y + 0.15, m.z, m.dir, q, FACE.shock, 30, dt, big); }
            else if (m.st === 'join') { a.yaw = m.dir; const itch = m.fuse < 0.55 || m.bye; put(a, m.x, itch && !m.bye ? Math.abs(Math.sin(T * 16)) * 0.07 : 0, m.z, m.dir, m.bye ? Q.stand(T, a.i) : itch ? Q.itching(T, a.i) : m.set ? Q.cradle(T) : Q.runJoy(run(a, 5, dt), T, a.style), m.bye ? FACE.shock : itch ? FACE.hype : FACE.joy, 14, dt, big); }
            else if (m.st === 'hug') { put(a, m.x, 0, m.z, m.dir, Q.hugJump(m.grp ? m.t + (m.grp.list.indexOf(m) % 2) * 0.05 : 0, a.i), FACE.joy, 16, dt, big); a.yaw = m.dir; }
            else if (m.st === 'cling') clingTo(m, a, p, T, dt, big, slotN++, clung);
            else if (m.st === 'pile') {
                const L = m.landed, u = m.u || 0;
                if (!L && u <= 0) put(a, m.x, m.y, m.z, m.dir, m.run ? Q.runJoy(run(a, 9, dt), T, a.style) : Q.cheer(T, a.i), FACE.hype, 14, dt, big);
                else if (!L) put(a, m.x, m.y - 0.2, m.z, m.dir, Q.dive(u), FACE.hype, 20, dt, big);
                else { const e = g.ct - m.landAt, sq = Math.exp(-e * 9) * Math.sin(e * 26) * 0.16; put(a, m.x, m.y - HIP + sq + settle(g, m), m.z, Math.sin(m.idx * 2.4) * 1.05, Q.heap(T, m.idx, 0.12 + Math.exp(-e * 3) * 0.6), m.idx % 4 === 1 ? FACE.hype : FACE.joy, 16, dt, big); }
            } else if (m.st === 'stop') put(a, m.x, 0, m.z, m.dir, s.t < 1.2 ? Q.stand(T, a.i) : Q.sad(3, T), s.t < 1.2 ? FACE.shock : FACE.sad, 9, dt, big);
            if (m.st !== 'fly') a.fly = false;
        }
        // ---------------- 相手の選手
        g.opps.forEach((o, i) => { const a = actor('o' + i, 'opp'); if (!a) return; const away = s.mode === 'ready' || (s.mode === 'shot' && s.net < 0); if (away) put(a, o.x, 0, o.z, 0, Q.stand(T, i), FACE.hype, 10, rdt); else if (o.busy) put(a, o.x, Math.abs(Math.sin(T * 6.5)) * 0.12, o.z, o.dir, Q.stiff(T), FACE.shock, 14, dt); else put(a, o.x, 0, o.z, o.dir, Q.sad(i, T), FACE.sad, 6, dt); });
        { const a = actor('ogk', 'oppgk'), u = s.mode === 'ready' ? 0 : s.mode === 'shot' ? clamp((s.kick - 0.36) / 0.4, 0, 1) : 1; if (u < 1) put(a, 1.0 + u * 1.4, 0, -0.9, Math.PI, u > 0 ? Q.keeperDive(u) : Q.sad(0, T), u > 0 ? FACE.shock : FACE.hype, 30, rdt); else put(a, 2.4, 0, -0.9, Math.PI / 2, Q.slide(0), FACE.sad, 5, dt); }
        if (s.ref) { const a = actor('ref', 'ref'); const u = clamp(s.t / 1.3, 0, 1), rx = p.x + Math.sin(p.dir) * mix(9, 1.5, u), rz = p.z + Math.cos(p.dir) * mix(9, 1.5, u); put(a, rx, 0, rz, p.dir + Math.PI, u < 1 ? Q.runJoy(run(a, 7, dt), 0, 2) : Q.card(T), FACE.strain, 14, dt); cardAt(a, u >= 1); } else cardMesh.visible = false;
        for (const a of actors) if (a.seen !== frame) crew.hide(a.i);
        crew.commit(Math.max(1, actors.length));

        // ---------------- ボール
        if (s.ball) { ball.position.set(...s.ball); ball.rotation.x += rdt * s.ballSpin; }
        // ---------------- 足もとの輪
        const showRing = s.mode === 'run';
        ring.forEach((m, i) => { m.visible = showRing && !p.y && !(p.cel && p.cel.k !== 'slide'); const on = i < p.w, danger = p.w >= 5; m.material.color.set(on ? (danger ? '#ff2b2b' : p.w >= 3 ? '#ff9b1f' : '#ffe14a') : '#ffffff'); m.material.opacity = on ? 0.95 : 0.35; const k = danger ? 1 + Math.sin(T * 18) * 0.08 : 1; m.scale.set(k, k, 1); m.position.set(p.x, 0.02, p.z); });
        // ---------------- 粒
        for (let i = 0; i < PN; i++) {
            const b = pt[i];
            if (b.life <= 0) { m4.makeScale(0, 0, 0); bits.setMatrixAt(i, m4); continue; }
            b.life -= dt; b.vy -= b.g * dt; if (b.w) { b.vx += Math.sin(b.life * 9 + i) * b.w * dt; b.vy = Math.max(b.vy, -1.6); }
            b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.03) { b.y = 0.03; b.vx *= 0.8; b.vz *= 0.8; }
            b.rx += dt * 7; b.ry += dt * 5; const k = b.size * Math.min(1, b.life * 4);
            eu.set(b.rx, b.ry, 0); qu.setFromEuler(eu); m4.compose(v3.set(b.x, b.y, b.z), qu, s3.set(k, k, k)); bits.setMatrixAt(i, m4);
        }
        bits.instanceMatrix.needsUpdate = true;
        field.update(rdt, T);
        if (s.mode === 'run' && sp > 4 && !p.n && Math.random() < dt * 14) spray(1, p.x, 0.05, p.z, {c: GRASS, v: 0.8, up: 2.2, life: 0.4});
        if (s.mode === 'run' && p.n && sp > 0.8 && Math.random() < dt * 10 * p.n) spray(1, p.x - Math.sin(p.dir) * 1.3, 0.05, p.z - Math.cos(p.dir) * 1.3, {c: GRASS, v: 0.9, up: 2, life: 0.45});

        camera(g, s, rdt);
        sun.position.set(cam.userData.tx + 9, 30, cam.userData.tz + 12); sun.target.position.set(cam.userData.tx, 0, cam.userData.tz);
        renderer.render(scene, cam);
    }
    const hop = d => Math.abs(d) < 1.2 ? Math.cos(d / 1.2 * Math.PI / 2) * 1.15 : 0; // 看板を飛び越える
    // 上に乗るたび、下は少し沈む
    function settle(g, m) { let q = 0; for (const o of g.mates) if (o.landed && o.idx > m.idx) q -= Math.exp(-(g.ct - o.landAt) * 7) * 0.1 * Math.exp(-(o.idx - m.idx) / 5); return q; }

    const slots = [{a: Math.PI, r: 0.36, back: true}, {a: Math.PI + 0.75, r: 0.86}, {a: Math.PI - 0.75, r: 0.86}, {a: Math.PI + 0.28, r: 1.42, leg: true}, {a: Math.PI - 0.28, r: 1.42, leg: true}];
    function clingTo(m, a, p, T, dt, big, i, n) {
        const S = slots[m.slot] || slots[0], w = ease(vis.swing);
        // 引きずりの持ち場から、振られるほど外へ・上へ・等間隔に広がる
        const even = i / Math.max(1, n) * TAU + Math.PI;
        const lag = -vis.twist * 0.9;
        const ang = p.dir + vis.spin + vis.twist + lag * 0.5 + S.a + wrap(even - S.a) * w;
        const r = mix(S.r, 1.12, w) + (S.back ? w * 0.1 : 0);
        const y = S.back ? mix(0.5, 0.5, w) : S.leg ? mix(-HIP + 0.24, 0.42, w) : mix(-0.3, 0.45, w);
        const x = p.x + Math.sin(ang) * r, z = p.z + Math.cos(ang) * r;
        const drag = S.back ? Q.clingPose.back(T + a.i) : S.leg ? Q.clingPose.leg(T + a.i) : Q.clingPose.waist(T + a.i), air = Q.clingPose.air(T, a.i);
        for (let j = 0; j < NP; j++) drag[j] = mix(drag[j], air[j], w);
        let yaw = S.back ? ang + Math.PI : S.leg ? p.dir + vis.spin + vis.twist + (S.a - Math.PI) * 0.3 + w * wrap(ang + Math.PI - (p.dir + vis.spin + vis.twist)) : ang + Math.PI;
        const k = clamp(a.stT / 0.14, 0, 1); // つかんだ瞬間だけ、来た所からなめらかに寄る
        if (a.cx === undefined || a.stT <= dt * 1.5) { a.cx = a.x === undefined ? x : a.x; a.cz = a.z === undefined ? z : a.z; }
        put(a, mix(a.cx, x, k), y * k + Math.sin(T * 14 + a.i) * 0.03 * w, mix(a.cz, z, k), yaw, drag, w > 0.45 ? FACE.shock : FACE.joy, 26, dt, big);
        if (k >= 1) { a.cx = x; a.cz = z; }
    }
    const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.03), new THREE.MeshBasicMaterial({color: 0xffe11a})); cardMesh.visible = false; scene.add(cardMesh);
    function cardAt(a, on) { cardMesh.visible = on; cardMesh.position.set(a.x + Math.cos(vis.meYaw) * 0.28, a.y + 1.36, a.z - Math.sin(vis.meYaw) * 0.28); cardMesh.rotation.y = vis.meYaw; }

    function camera(g, s, rdt) {
        const p = g.p; let k = 5; const low = s.mode === 'crush' || s.mode === 'stop'; field.near.visible = !low;
        for (const q of field.props) q.o.visible = !(low && q.z1 > p.z - 0.3 && q.z0 < p.z + 9 && Math.abs(q.x - p.x) < q.hw + 3.2); // カメラと山の間にある旗やゴール
        if (s.mode === 'ready' || (s.mode === 'shot' && s.net < 0.12)) { // ゴールの裏から、低く
            const wide = cam.aspect > 1; tp.set(wide ? -1.2 : -0.7, 1.75, 5.0); tl.set(wide ? 0.4 : 0.15, wide ? 1.35 : 1.75, -9); k = 30;
            if (s.mode === 'ready') { tp.x += Math.sin(s.now * 0.6) * 0.25; }
        } else if (s.mode === 'crush') { // 山を低い所から
            const u = clamp(s.t / 0.5, 0, 1), top = Math.min(3.4, 1 + g.stats.pile * 0.1), d = dist(5.4, 5.6);
            tp.set(p.x + 0.8, 1.7 + top * 0.35, p.z + d); tl.set(p.x, top * 0.5 + 0.15, p.z); k = 4 + u * 3;
        } else if (s.mode === 'stop') { const d = dist(5.2, 5); tp.set(p.x + 1.2, 2.4, p.z + d); tl.set(p.x, 1.1, p.z); k = 3.5; }
        else {
            const crowd = p.n ? clamp(0.3 + p.w * 0.12, 0, 0.9) : p.cel ? (p.cel.k === 'cradle' ? 1.05 : 0.5) : 0;
            C.zoom += ((1 - crowd * 0.3 - vis.swing * 0.1) - C.zoom) * (1 - Math.exp(-rdt * 3));
            const d = dist(10.4, 18) * C.zoom, tilt = 0.8;
            C.lx = mix(C.lx === undefined ? p.x : C.lx, p.vx * 0.22, 1 - Math.exp(-rdt * 2.5)); C.lz = mix(C.lz === undefined ? 0 : C.lz, p.vz * 0.22, 1 - Math.exp(-rdt * 2.5));
            const x = p.x + clamp(C.lx, -2, 2), z = p.z + clamp(C.lz, -2, 2) + 0.6;
            tp.set(x, Math.sin(tilt) * d, z + Math.cos(tilt) * d); tl.set(x, 0.6, z); k = s.mode === 'shot' ? 4.2 : g.t < 0.7 ? 6 : 13;
        }
        const e = 1 - Math.exp(-rdt * k); C.p.lerp(tp, e); C.l.lerp(tl, e);
        C.shake *= Math.exp(-rdt * 7); C.punch *= Math.exp(-rdt * 6);
        cam.position.copy(C.p); cam.position.x += (Math.random() - 0.5) * C.shake; cam.position.y += (Math.random() - 0.5) * C.shake;
        if (C.punch) cam.position.lerp(C.l, C.punch);
        cam.lookAt(C.l); cam.userData.tx = clamp(C.l.x, -20, 20); cam.userData.tz = C.l.z - (s.mode === 'ready' ? 0 : 0);
    }
    // 新聞の写真：山を左上に置き、右に見出し・下に秒数の場所をあけて、1枚だけ別に描く。切り取る所を返す
    function photo(g, top) {
        const p = g.p, w = Math.max(6.2, top * 2.5), d = dist(w, w * 0.68), cx = p.x + w * 0.15, cy = top * 0.5 - w * 0.08;
        const o = cam.position.clone(), q = cam.quaternion.clone(); cam.position.set(cx, 1.5 + top * 0.3, p.z + d); cam.lookAt(cx, cy, p.z); cam.updateMatrixWorld();
        renderer.render(scene, cam); const c = project(cx, cy, p.z), e = project(cx + w / 2, cy, p.z), pw = (e[0] - c[0]) * 2;
        cam.position.copy(o); cam.quaternion.copy(q); cam.updateMatrixWorld(); return [c[0], c[1], pw, pw * 0.68];
    }
    const pr = new THREE.Vector3();
    const project = (x, y, z) => { pr.set(x, y, z).project(cam); return [(pr.x + 1) / 2 * W, (1 - pr.y) / 2 * H, pr.z < 1]; };
    return {
        renderer, scene, cam, field, draw, photo, resize, reset, spray, project, vis, GRASS, PAPER, cut() { C.p.copy(tp); C.l.copy(tl); },
        snapCam() { C.k = 1; const s = {mode: 'ready', now: 0}; camera({p: {x: 0, z: 0, n: 0, w: 0, vx: 0, vz: 0}, t: 0, stats: {pile: 0}}, s, 10); },
        shake(v) { C.shake = Math.max(C.shake, v); }, punch(v) { C.punch = v; },
        headOf(key) { const a = byKey.get(key); return a && a.seen === frame ? [a.x, a.y + 1.45, a.z] : null; },
        lookOf(key) { const a = byKey.get(key); return a && a.L; }
    };
}
