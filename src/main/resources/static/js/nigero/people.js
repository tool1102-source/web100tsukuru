// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の people.js を tools/to-web100.js で写したもの
// 人の形。全員を部品ごとにまとめて描く（InstancedMesh）。姿勢は数字の並びで持ち、なめらかに次の姿勢へ移す
import * as THREE from './vendor/three.module.js';

export const HIP = 0.74, HEAD_R = 0.37;
const THIGH = 0.34, SHIN = 0.36, UPPER = 0.27, FORE = 0.25, TORSO = 0.56;
// 姿勢の並び
export const P = {py: 0, pitch: 1, roll: 2, bend: 3, twist: 4, side: 5, hp: 6, hy: 7, hr: 8, lf: 9, ls: 10, le: 11, rf: 12, rs: 13, re: 14, llf: 15, lls: 16, llk: 17, rlf: 18, rls: 19, rlk: 20, lt: 21, rt: 22}; // lt・rt：腕のねじり（プラスで、ひじから先が体の前を横切る）
export const NP = 23;
export const FACE = {joy: 0, hype: 1, shock: 2, sad: 3, strain: 4, bear: 5};
export const pose = o => { const a = new Float32Array(NP); for (const k in o) a[P[k]] = o[k]; return a; };

function faceTexture() {
    const S = 256, c = document.createElement('canvas');
    c.width = S * 3; c.height = S * 2;
    const x = c.getContext('2d');
    const at = (i, f) => { x.save(); x.translate((i % 3) * S, (i / 3 | 0) * S); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = '#2a1712'; x.lineWidth = 15; f(); x.restore(); };
    const arcEye = (cx, cy, up) => { x.beginPath(); x.arc(cx, cy, 27, up ? Math.PI * 1.08 : 0.08 * Math.PI, up ? Math.PI * 1.92 : Math.PI * 0.92); x.stroke(); };
    const eye = (cx, cy, r) => { x.beginPath(); x.ellipse(cx, cy, r * 0.8, r, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + r * 0.25, cy - r * 0.35, r * 0.3, 0, 7); x.fill(); x.fillStyle = '#2a1712'; };
    const brow = (cx, cy, t) => { x.lineWidth = 13; x.beginPath(); x.moveTo(cx - 26, cy + t); x.lineTo(cx + 26, cy - t); x.stroke(); };
    // 大きく開いた笑い口
    const laugh = (cy, w, h) => {
        x.beginPath(); x.moveTo(128 - w, cy); x.quadraticCurveTo(128, cy + 14, 128 + w, cy); x.quadraticCurveTo(128 + w * 0.8, cy + h, 128, cy + h); x.quadraticCurveTo(128 - w * 0.8, cy + h, 128 - w, cy); x.closePath();
        x.fillStyle = '#7a1420'; x.fill(); x.save(); x.clip(); x.fillStyle = '#fff'; x.fillRect(0, cy - 8, 256, 25); x.fillStyle = '#ff7c86'; x.beginPath(); x.ellipse(128, cy + h, w * 0.6, h * 0.36, 0, 0, 7); x.fill(); x.restore();
        x.lineWidth = 9; x.strokeStyle = '#2a1712'; x.stroke();
    };
    const cheeks = () => { x.fillStyle = 'rgba(255,96,96,.45)'; for (const cx of [36, 220]) { x.beginPath(); x.ellipse(cx, 142, 24, 16, 0, 0, 7); x.fill(); } x.fillStyle = '#2a1712'; };
    at(0, () => { cheeks(); arcEye(72, 104, true); arcEye(184, 104, true); laugh(140, 58, 78); });
    at(1, () => { cheeks(); brow(72, 48, 6); brow(184, 48, -6); eye(72, 98, 25); eye(184, 98, 25); laugh(140, 62, 92); });
    at(2, () => { brow(72, 42, 0); brow(184, 42, 0); x.lineWidth = 11; for (const cx of [72, 184]) { x.beginPath(); x.arc(cx, 98, 31, 0, 7); x.fillStyle = '#fff'; x.fill(); x.stroke(); x.fillStyle = '#2a1712'; x.beginPath(); x.arc(cx, 98, 10, 0, 7); x.fill(); } x.beginPath(); x.ellipse(128, 186, 26, 38, 0, 0, 7); x.fillStyle = '#7a1420'; x.fill(); x.stroke(); });
    at(3, () => { brow(72, 72, 12); brow(184, 72, -12); arcEye(72, 96, false); arcEye(184, 96, false); x.lineWidth = 13; x.beginPath(); x.arc(128, 206, 34, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); });
    at(4, () => { x.lineWidth = 15; for (const s of [-1, 1]) { const cx = 128 + s * 56; x.beginPath(); x.moveTo(cx + s * 24, 78); x.lineTo(cx - s * 18, 101); x.lineTo(cx + s * 24, 124); x.stroke(); } x.beginPath(); x.roundRect(76, 148, 104, 48, 18); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 9; x.stroke(); x.lineWidth = 6; for (const cx of [102, 128, 154]) { x.beginPath(); x.moveTo(cx, 150); x.lineTo(cx, 194); x.stroke(); } x.beginPath(); x.moveTo(78, 172); x.lineTo(178, 172); x.stroke(); });
    at(5, () => { eye(66, 96, 19); eye(190, 96, 19); x.fillStyle = '#fff4dc'; x.beginPath(); x.ellipse(128, 160, 66, 52, 0, 0, 7); x.fill(); x.fillStyle = '#2a1712'; x.beginPath(); x.ellipse(128, 128, 22, 15, 0, 0, 7); x.fill(); x.lineWidth = 10; x.beginPath(); x.arc(128, 150, 32, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
}
function numberTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '900 104px Impact, "Arial Black", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('10', 64, 70);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function toonRamp() {
    const d = new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]);
    const t = new THREE.DataTexture(d, 3, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

const M = () => new THREE.Matrix4();
const mPel = M(), mTor = M(), mHead = M(), mA = M(), mB = M(), mC = M(), mT = M();
const eul = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), scl = new THREE.Vector3();
function joint(out, parent, x, y, z, rx, ry, rz, order) {
    eul.set(rx, ry, rz, order); quat.setFromEuler(eul); pos.set(x, y, z); mT.compose(pos, quat, one);
    return parent ? out.multiplyMatrices(parent, mT) : out.copy(mT);
}
const down = (geo, len) => { geo.translate(0, -len / 2, 0); return geo; };

export class Crew {
    constructor(scene, max) {
        this.max = max;
        const ramp = toonRamp();
        const mat = new THREE.MeshToonMaterial({gradientMap: ramp});
        const line = new THREE.MeshBasicMaterial({color: 0x24140f, side: THREE.BackSide});
        line.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.028;'); };
        const cap = (r, l, seg = 8) => new THREE.CapsuleGeometry(r, Math.max(0.01, l - r * 2), 3, seg);
        const torso = new THREE.CapsuleGeometry(0.235, TORSO - 0.34, 4, 10); torso.scale(1.12, 1, 0.8); torso.translate(0, TORSO / 2, 0);
        const pel = new THREE.SphereGeometry(0.24, 10, 7); pel.scale(1.05, 0.72, 0.84);
        const head = new THREE.SphereGeometry(HEAD_R, 18, 13); head.scale(1, 0.96, 0.98);
        const hairS = new THREE.SphereGeometry(HEAD_R * 1.07, 16, 8, 0, Math.PI * 2, 0, 1.36); hairS.rotateX(-0.42);
        const hairA = new THREE.IcosahedronGeometry(HEAD_R * 1.3, 2); hairA.translate(0, HEAD_R * 0.42, -HEAD_R * 0.38);
        const hairM = new THREE.CapsuleGeometry(0.1, 0.42, 3, 8); hairM.rotateX(Math.PI / 2); hairM.scale(0.75, 1.5, 1.05); hairM.translate(0, HEAD_R * 0.86, -0.06);
        const shoe = new THREE.CapsuleGeometry(0.085, 0.15, 3, 8); shoe.rotateX(Math.PI / 2); shoe.scale(1.05, 0.85, 1); shoe.translate(0, -0.02, 0.07);
        const def = {
            torso: [torso, 1], pel: [pel, 1], head: [head, 1], hairS: [hairS, 1], hairA: [hairA, 1], hairM: [hairM, 1],
            sleeve: [down(cap(0.1, UPPER + 0.08), UPPER), 2], fore: [down(cap(0.075, FORE + 0.1), FORE), 2], hand: [new THREE.SphereGeometry(0.105, 8, 6), 2],
            short: [down(new THREE.CylinderGeometry(0.128, 0.155, 0.27, 9), 0.2), 2], thigh: [down(cap(0.1, THIGH + 0.12), THIGH), 2], shin: [down(cap(0.088, SHIN + 0.08), SHIN), 2], shoe: [shoe, 2]
        };
        this.parts = {};
        for (const [k, [geo, n]] of Object.entries(def)) {
            const mesh = new THREE.InstancedMesh(geo, mat, max * n), out = new THREE.InstancedMesh(geo, line, max * n);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); out.instanceMatrix = mesh.instanceMatrix;
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * n * 3), 3);
            mesh.frustumCulled = out.frustumCulled = false; mesh.castShadow = true;
            scene.add(mesh, out);
            this.parts[k] = {mesh, out, n, a: mesh.instanceMatrix.array, c: mesh.instanceColor};
        }
        // 顔
        const fg = new THREE.SphereGeometry(HEAD_R * 1.012, 14, 12, Math.PI / 2 - 0.92, 1.84, 0.74, 1.72); fg.scale(1, 0.96, 0.98);
        const fm = new THREE.MeshBasicMaterial({map: faceTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
        fm.onBeforeCompile = s => { s.vertexShader = 'attribute vec2 aFace;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = uv * vec2(1. / 3., .5) + aFace;'); };
        this.face = new THREE.InstancedMesh(fg, fm, max); this.face.frustumCulled = false; this.face.renderOrder = 2;
        this.aFace = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); this.aFace.setUsage(THREE.DynamicDrawUsage);
        fg.setAttribute('aFace', this.aFace);
        this.face.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(this.face);
        // 背番号（自分だけ）・ネクタイ（監督）・くまの耳
        const nm = new THREE.MeshBasicMaterial({map: numberTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2});
        const ng = new THREE.CylinderGeometry(0.262, 0.262, 0.34, 10, 1, true, Math.PI - 0.72, 1.44); ng.scale(1.02, 1, 0.76);
        const mk = (g, m) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.frustumCulled = false; o.visible = false; scene.add(o); return o; };
        this.num = mk(ng, nm);
        this.tie = mk(new THREE.BoxGeometry(0.075, 0.34, 0.03), new THREE.MeshToonMaterial({color: 0xd32f2f, gradientMap: ramp}));
        this.vee = mk(new THREE.ConeGeometry(0.115, 0.3, 3), new THREE.MeshToonMaterial({color: 0xffffff, gradientMap: ramp}));
        const ear = new THREE.SphereGeometry(0.13, 10, 8);
        this.ears = [mk(ear, new THREE.MeshToonMaterial({color: 0xb9793f, gradientMap: ramp})), mk(ear, new THREE.MeshToonMaterial({color: 0xb9793f, gradientMap: ramp}))];
        this.n = 0;
    }
    // 着る物の色を塗る
    paint(i, L) {
        const c = this._c || (this._c = new THREE.Color());
        const put = (k, col) => { const q = this.parts[k]; c.set(col); for (let j = 0; j < q.n; j++) q.c.setXYZ(i * q.n + j, c.r, c.g, c.b); q.c.needsUpdate = true; };
        put('torso', L.shirt); put('pel', L.shorts); put('head', L.skin); for (const h of ['hairS', 'hairA', 'hairM']) put(h, L.hair);
        put('sleeve', L.sleeve || L.shirt); put('fore', L.fore || L.skin); put('hand', L.hand || L.skin); put('short', L.shorts); put('thigh', L.thigh || L.skin); put('shin', L.sock); put('shoe', L.shoe);
    }
    set(k, idx, m) { m.toArray(this.parts[k].a, idx * 16); }
    zero(k, idx) { const a = this.parts[k].a, o = idx * 16; for (let j = 0; j < 16; j++) a[o + j] = 0; }
    hide(i) { for (const k in this.parts) { const n = this.parts[k].n; for (let j = 0; j < n; j++) this.zero(k, i * n + j); } const a = this.face.instanceMatrix.array; for (let j = 0; j < 16; j++) a[i * 16 + j] = 0; }
    // i 番の人を、腰の位置 (x, y, z)・向き yaw・姿勢 q で置く
    put(i, x, y, z, yaw, q, L, face, size = 1) {
        eul.set(q[1], yaw, q[2], 'YXZ'); quat.setFromEuler(eul); pos.set(x, y, z); scl.set(size, size, size); mPel.compose(pos, quat, scl);
        const fat = L.fat || 1;
        this.setS('pel', i, mPel, fat, 1, fat);
        joint(mTor, mPel, 0, 0.02, 0, q[3], q[4], q[5], 'YXZ');
        this.setS('torso', i, mTor, fat, L.fat ? 1.1 : 1, fat);
        const hs = L.head || 1;
        joint(mHead, mTor, 0, TORSO + 0.02, 0, q[6], q[7], q[8], 'YXZ');
        mT.makeTranslation(0, HEAD_R * 0.86 * hs, 0.02); mHead.multiply(mT);
        this.setS('head', i, mHead, hs, hs, hs);
        for (const [k, t] of [['hairS', 's'], ['hairA', 'a'], ['hairM', 'm']]) { if (L.style === t) this.set(k, i, mHead); else this.zero(k, i); }
        mA.copy(mHead); if (hs !== 1) { mT.makeScale(hs, hs, hs); mA.multiply(mT); }
        mA.toArray(this.face.instanceMatrix.array, i * 16);
        this.aFace.setXY(i, (face % 3) / 3, face < 3 ? 0.5 : 0);
        if (L.who === 'me') { this.num.visible = true; mT.makeTranslation(0, 0.31, 0); this.num.matrix.multiplyMatrices(mTor, mT); }
        if (L.who === 'boss') { this.tie.visible = this.vee.visible = true; mT.makeTranslation(0, 0.26, 0.195); this.tie.matrix.multiplyMatrices(mTor, mT); joint(this.vee.matrix, mTor, 0, 0.36, 0.13, Math.PI, 0.5, 0, 'YXZ'); }
        if (L.who === 'bear') this.ears.forEach((e, j) => { e.visible = true; mT.makeTranslation((j ? -1 : 1) * HEAD_R * 0.72 * hs, HEAD_R * 0.78 * hs, 0); e.matrix.multiplyMatrices(mHead, mT); });
        for (let j = 0; j < 2; j++) {
            const s = j ? -1 : 1, a = j ? 12 : 9, l = j ? 18 : 15, idx = i * 2 + j;
            joint(mA, mTor, s * 0.265 * fat, 0.46, 0, -q[a], -s * q[21 + j], s * q[a + 1], 'ZXY'); this.set('sleeve', idx, mA);
            joint(mB, mA, 0, -UPPER, 0, -q[a + 2], 0, 0, 'ZXY'); this.set('fore', idx, mB);
            mT.makeTranslation(0, -FORE - 0.05, 0); mC.multiplyMatrices(mB, mT); this.setS('hand', idx, mC, L.glove || 1, L.glove || 1, L.glove || 1);
            joint(mA, mPel, s * 0.125 * fat, -0.05, 0, -q[l], 0, s * q[l + 1], 'ZXY'); this.set('short', idx, mA); this.set('thigh', idx, mA);
            joint(mB, mA, 0, -THIGH, 0, q[l + 2], 0, 0, 'ZXY'); this.set('shin', idx, mB);
            mT.makeTranslation(0, -SHIN, 0); mC.multiplyMatrices(mB, mT); this.set('shoe', idx, mC);
        }
    }
    setS(k, idx, m, sx, sy, sz) {
        const a = this.parts[k].a, o = idx * 16; m.toArray(a, o);
        if (sx !== 1 || sy !== 1 || sz !== 1) { for (let j = 0; j < 3; j++) { a[o + j] *= sx; a[o + 4 + j] *= sy; a[o + 8 + j] *= sz; } }
    }
    begin() { this.num.visible = this.tie.visible = this.vee.visible = false; this.ears.forEach(e => { e.visible = false; }); }
    commit(count) {
        for (const k in this.parts) { const q = this.parts[k]; q.mesh.count = q.out.count = count * q.n; q.mesh.instanceMatrix.needsUpdate = true; }
        this.face.count = count; this.face.instanceMatrix.needsUpdate = true; this.aFace.needsUpdate = true;
    }
}

// ------------------------------------------------------------ 見た目（服・肌・髪）
const SKIN = ['#f6c9a0', '#efb98c', '#d99a6c', '#a86b43', '#7a4a2d'], HAIR = ['#2b1b14', '#3a2417', '#17110f', '#5b3a1f', '#8a5a2b'];
const pick = (a, r) => a[Math.floor(r() * a.length) % a.length];
const TEAM = {shirt: '#ff5a1f', shorts: '#ffffff', sock: '#ff5a1f', shoe: '#22252b'};
export function dress(kind, r) {
    const skin = pick(SKIN, r), hair = pick(HAIR, r), style = pick(['s', 's', 's', 'a', 'm', 's', ''], r);
    const L = {...TEAM, skin, hair, style, who: kind};
    if (kind === 'me') return {...L, skin: '#f6c9a0', hair: '#ffd84a', style: 's', shoe: '#ffe14a'};
    if (kind === 'gk') return {...L, shirt: '#2fd06b', shorts: '#1d9d4d', sock: '#2fd06b', fore: '#2fd06b', hand: '#ffffff', glove: 1.5, style: 's'};
    if (kind === 'sub') return {...L, shirt: '#d7ff3a', sleeve: '#ff5a1f'};
    if (kind === 'boss') return {...L, shirt: '#2b3350', shorts: '#2b3350', thigh: '#2b3350', sock: '#2b3350', fore: '#2b3350', shoe: '#101114', hair: '#d9d9de', style: 's', skin: '#efb98c'};
    if (kind === 'staff') return {...L, shirt: '#31508f', shorts: '#31508f', thigh: '#31508f', sock: '#31508f', fore: '#31508f', shoe: '#f2f2f2'};
    if (kind === 'mascot') return {...L, who: 'bear', shirt: '#ff5a1f', shorts: '#b9793f', thigh: '#b9793f', sock: '#b9793f', fore: '#b9793f', hand: '#b9793f', shoe: '#8f5a2b', skin: '#b9793f', style: '', fat: 1.55, head: 1.5, glove: 1.4};
    if (kind === 'fan') { const c = pick(['#ffffff', '#ffcf33', '#ff5a1f', '#7fd3ff', '#f58bc0'], r), j = pick(['#30466e', '#5a4636', '#3d3d45'], r); return {...L, shirt: c, shorts: j, thigh: j, sock: j, shoe: '#f2f2f2', fore: r() < 0.5 ? c : skin}; }
    if (kind === 'opp') return {...L, shirt: '#3f7dff', shorts: '#26438f', sock: '#3f7dff'};
    if (kind === 'oppgk') return {...L, shirt: '#9b6bff', shorts: '#4b3590', sock: '#9b6bff', fore: '#9b6bff', hand: '#ffffff', glove: 1.5};
    if (kind === 'ref') return {...L, shirt: '#1d1f26', shorts: '#1d1f26', sock: '#1d1f26'};
    return L;
}
