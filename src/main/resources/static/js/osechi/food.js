// No.011「縁起がききすぎるおせち」。試作 C:\Claude\osechi-action の food.js を tools/to-web100.js で写したもの
// 具の形と色。どれも式から作る（写真も絵の部品も使わない）
import * as THREE from 'three';
import {A, H} from './core.js?v=2b24e08acc';
const {sin, cos, abs, min, max, PI, hypot, sqrt} = Math, C = c => new THREE.Color(c), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 点を動かし、色をつける
function shape(g, move, tint) {
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, col = new Float32Array(p.count * 3), v = V(), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const o = v.clone(); if (move) move(v, o); p.setXYZ(i, v.x, v.y, v.z); c.set('#fff'); if (typeof tint === 'string') c.set(tint); else if (tint) tint(c, o, v); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); smooth(g); return g;
}
// 同じ場所の点の向きをそろえて、なめらかに見せる（角は残す）
function smooth(g, keep = 0.45) {
    const p = g.attributes.position, n = new Float32Array(p.count * 3), map = new Map(), a = V(), b = V(), c = V(), f = []; for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const q = b.clone().sub(a).cross(c.clone().sub(a)); f.push(q); for (let j = 0; j < 3; j++) { const k = [p.getX(i + j), p.getY(i + j), p.getZ(i + j)].map(v => Math.round(v * 2000)).join(); (map.get(k) || map.set(k, []).get(k)).push(i / 3); } }
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2000)).join(), me = f[i / 3 | 0], u = V(), ml = me.length() || 1e-9; for (const t of map.get(k)) { const q = f[t]; if (q.dot(me) / (ml * (q.length() || 1e-9)) > keep) u.add(q); } u.normalize(); n.set([u.x, u.y, u.z], i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
}
function join(...gs) { const n = gs.reduce((a, g) => a + g.attributes.position.count, 0), o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const A = new Float32Array(n * 3); let i = 0; for (const g of gs) { A.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(A, 3)); } return o; }
const ball = (w = 14, h = 10) => new THREE.SphereGeometry(1, w, h), tube = (pts, r, tint, seg = 14, side = 6) => shape(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, side), null, tint);

export function foods() {
    const F = {};
    // 数の子：細かい粒の集まった、すこし反った房
    F.kazunoko = shape(ball(16, 9), (v, o) => { const t = 1 - abs(o.x) * 0.28; v.set(o.x * 1.5, o.y * 0.72 * t + o.x * o.x * 0.3 - 0.1, o.z * 0.8 * t); }, (c, o) => { c.set('#f09a08').lerp(C('#ffc42e'), sm(-0.6, 0.9, o.y)); const q = sin(o.x * 31 + o.z * 17) * sin(o.y * 29 - o.z * 23); c.lerp(C('#d98405'), q > 0.25 ? 0.35 : 0); });
    F.mame = shape(ball(14, 9), (v, o) => v.set(o.x * 1.16, o.y * 0.94, o.z), (c, o) => c.set('#16090f').lerp(C('#4a2030'), sm(0.5, 1, o.x) * 0.5));
    // 海老：頭・胴の節・しっぽ。前が +x
    const red = (c, o, v) => { c.set('#ee4a22').lerp(C('#ffb08c'), sm(0.1, -0.9, v.y)); };
    F.ebiSeg = shape(ball(12, 9), (v, o) => v.set(o.x * 0.95, o.y * (1 + (o.x < 0 ? -0.06 : 0.05)), o.z * 0.9), (c, o) => { c.set('#f0481f').lerp(C('#fff0e4'), sm(0.35, 0.62, abs(o.x)) * 0.9); c.lerp(C('#ffc4a6'), sm(-0.2, -0.9, o.y)); });
    { const eye = s => shape(ball(8, 6).scale(0.17, 0.17, 0.17).translate(0.95, 0.45, 0.5 * s), null, '#140a08'), feel = s => tube([V(1.1, 0.25, 0.25 * s), V(2, 1.1, 0.7 * s), V(1.2, 2, 1.3 * s), V(-1.2, 2.2, 1.9 * s), V(-3.6, 1.5, 2.3 * s)], 0.045, '#e2502c', 20, 4), leg = (x, s) => tube([V(x, -0.5, 0.45 * s), V(x + 0.35, -1, 0.9 * s), V(x + 0.15, -1.45, 0.75 * s)], 0.07, '#f07a50', 5, 4);
        F.ebiHead = join(shape(ball(14, 10), (v, o) => { const f = max(0, o.x); v.set(o.x * 1.25 + f * 0.25, o.y * (1 - f * 0.55) + f * 0.28, o.z * (0.92 - f * 0.45)); }, red), shape(new THREE.ConeGeometry(0.13, 1.1, 5).rotateZ(-PI / 2 + 0.25).translate(1.5, 0.62, 0), null, '#e8431f'), eye(1), eye(-1), feel(1), feel(-1), ...[0, 0.4, -0.45].flatMap(x => [leg(x, 1), leg(x, -1)]));
        const fan = (a, l) => shape(ball(8, 6), (v, o) => { const q = o.x + 1; v.set(-q * l, o.y * 0.14, o.z * 0.34 * (0.5 + q * 0.5)); v.applyAxisAngle(V(0, 1, 0), a); }, (c, o) => c.set('#f0481f').lerp(C('#ffe2d2'), sm(0.1, -0.5, -o.x) * 0.3)); F.ebiTail = join(shape(ball(10, 7), (v, o) => v.set(o.x * 1.1, o.y * 0.85, o.z * 0.8), red), fan(0, 1.25), fan(0.55, 1.2), fan(-0.55, 1.2)); }
    // 栗きんとん：あんのかたまりと、つやのある栗
    F.an = shape(ball(16, 12), (v, o) => { const k = 1.22 + 0.07 * sin(o.x * 5 + 1) * cos(o.z * 6) + 0.05 * sin(o.y * 9); v.set(o.x * k, o.y * k * 0.92, o.z * k); }, (c, o) => c.set('#f0a90f').lerp(C('#ffd24d'), sm(-0.3, 0.9, o.y)));
    F.kuri = shape(ball(14, 10), (v, o) => { const t = max(0, o.y); v.set(o.x * 1.1 * (1 - t * 0.3), o.y * 1.05 + t * t * 0.25, o.z * 0.95 * (1 - t * 0.3)); }, (c, o) => c.set('#ffb61f').lerp(C('#a85a10'), sm(-0.45, -0.75, o.y)));
    // れんこん：まん中と、まわりに穴
    { const s = new THREE.Shape(); for (let i = 0; i <= 60; i++) { const a = i / 60 * PI * 2, r = 2.35 + 0.13 * cos(a * 8); i ? s.lineTo(cos(a) * r, sin(a) * r) : s.moveTo(cos(a) * r, sin(a) * r); } const hole = (x, y, r) => { const h = new THREE.Path(); h.absellipse(x, y, r, r * 1.12, 0, PI * 2, true, 0); s.holes.push(h); }; hole(0, 0, 0.3); for (let i = 0; i < 8; i++) hole(cos(i * PI / 4 + 0.39) * 1.42, sin(i * PI / 4 + 0.39) * 1.42, 0.38); F.renkon = shape(new THREE.ExtrudeGeometry(s, {depth: 1, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 1, curveSegments: 9}).translate(0, 0, -0.5), null, (c, o) => { const r = hypot(o.x, o.y); c.set('#f6e6bd').lerp(C('#d9b777'), sm(2.2, 2.45, r)); }); }
    // 昆布巻：軸は x。かんぴょうの帯
    F.konbu = join(shape(new THREE.CylinderGeometry(1, 1, 3.6, 16, 6).rotateZ(PI / 2), (v, o) => { const e = abs(o.x) > 1.7 ? 0.93 : 1; v.y *= e; v.z *= e; }, (c, o) => { const r = hypot(o.y, o.z), a = Math.atan2(o.z, o.y); c.set('#1f2a14').lerp(C('#3d4a22'), 0.5 + 0.5 * sin(o.x * 7 + a * 2)); if (abs(o.x) > 1.75 && r < 0.95) c.set(sin(r * 15 + a) > 0 ? '#2c3a1a' : '#121809'); }), shape(new THREE.CylinderGeometry(1.07, 1.07, 0.5, 16, 1, true).rotateZ(PI / 2), null, '#e8cf96'), shape(ball(8, 6).scale(0.3, 0.24, 0.3).translate(0, 1.15, 0), null, '#f0dcab'), ...[1, -1].map(s => shape(ball(8, 5).scale(0.26, 0.1, 0.62).rotateY(0.5 * s).translate(0.25 * s, 1.15, 0.6 * s), null, '#e8cf96')));
    // 紅白かまぼこ：半月。平らな面が下、切り口が z
    { const s = new THREE.Shape(); s.moveTo(-2, 0); s.absarc(0, 0, 2, PI, 0, true); s.lineTo(-2, 0); F.kamaboko = shape(new THREE.ExtrudeGeometry(s, {depth: 1.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 22}).translate(0, -0.9, -0.55), null, (c, o) => { const r = hypot(o.x, o.y + 0.9); c.set(r > 1.72 ? '#f2557a' : '#fff8f0'); }); }
    // 紅白なます：大根とにんじんの細切り
    { const g = [], r = (a => () => (a = a * 16807 % 2147483647) / 2147483647)(77); for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 0.62, h = r() * 0.75 - 0.3 - d * 0.35, q = r() * 3.14, l = 0.45 + r() * 0.3, c = V(cos(a) * d, h, sin(a) * d), u = V(cos(q) * l, (r() - 0.5) * 0.3, sin(q) * l); g.push(tube([c.clone().sub(u), c.clone().addScaledVector(V(-u.z, 0.15, u.x), (r() - 0.5) * 0.5), c.clone().add(u)], 0.062, i % 3 ? '#fffaf0' : '#f0592a', 6, 4)); } F.namasu = join(...g); }
    // 水引：紅白の輪と結び目。軸は x
    { const ring = (x, c) => shape(new THREE.TorusGeometry(1, 0.085, 5, 18).rotateY(PI / 2).translate(x, 0, 0), null, c), loop = (s, c, k) => shape(new THREE.TorusGeometry(0.42 * k, 0.07, 5, 12).scale(1, 0.62, 1).translate(0.45 * s, 1.12, 0).rotateY(0.3 * s), null, c); F.mizu = join(ring(0.09, '#e0202c'), ring(-0.09, '#ffffff'), loop(1, '#e0202c', 1), loop(-1, '#ffffff', 1)); }
    F.kuwai = shape(ball(16, 12), (v, o) => { const t = max(0, o.y); v.set(o.x * (1 - t * 0.25), o.y * 0.95, o.z * (1 - t * 0.25)); }, (c, o) => { c.set('#dfe4c0').lerp(C('#9db4b0'), 0.35 + 0.35 * sin(o.y * 14)); if (o.y > 0.7) c.lerp(C('#f2e6a8'), 0.7); });
    F.gobo = shape(new THREE.CylinderGeometry(0.85, 1, 5 * 0.14 / 0.06 * 1.05, 9, 8).rotateZ(PI / 2), (v, o) => { v.y += 0.1 * sin(o.x * 2); v.z += 0.1 * cos(o.x * 1.7); }, (c, o) => { c.set('#8a6238').lerp(C('#5c3d20'), 0.5 + 0.5 * sin(o.x * 5 + o.z * 3)); if (sin(o.x * 9) * sin(o.z * 11 + o.y * 7) > 0.45) c.set('#f1e2bf'); });
    F.leaf = shape(ball(8, 5), (v, o) => { const q = o.x + 1; v.set(q * 1, o.y * 0.06 + q * q * 0.12, o.z * 0.3 * (1 - abs(o.x) * 0.3)); }, (c, o) => c.set('#5d9a2f').lerp(C('#a5cf52'), sm(-1, 1, o.x)));
    F.ear = (() => { const g = []; for (let i = 0; i < 9; i++) g.push(shape(ball(6, 4).scale(0.1, 0.18, 0.1).translate((i % 2 - 0.5) * 0.16, 0.2 + i * 0.13, 0), null, '#e7bb3c')); return join(...g); })();
    return F;
}

// 曲がる体（ぶり・鯛）：5つの球の並びにそって、毎こま形を作り直す
const N = 22, M = 12, EYE = new THREE.SphereGeometry(1, 10, 7).scale(1, 0.6, 1), EW = new THREE.MeshStandardMaterial({color: '#fff3c4', roughness: 0.3}), EB = new THREE.MeshStandardMaterial({color: '#08080a', roughness: 0.12});
export class Fish {
    constructor(kind, mats) {
        this.kind = kind; const n = (N + 1) * (M + 1), t = kind === 'tai', fin = [['tail', 6, 5], ['back', 12, 3], ['belly', 6, 2]], extra = fin.reduce((a, f) => a + (f[1] + 1) * (f[2] + 1), 0), g = new THREE.BufferGeometry(), idx = []; this.pos = new Float32Array((n + extra) * 3); this.fin = fin; const col = new Float32Array((n + extra) * 3), gold = new Float32Array((n + extra) * 3), c = new THREE.Color();
        for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = i / N, a = j / M * PI * 2, h = cos(a), k = i * (M + 1) + j; if (t) { c.set('#e8475a').lerp(C('#ffd3cf'), sm(0.15, -0.95, h)); if (sin(u * 60) * sin(a * 9 + i) > 0.72 && h > -0.2) c.lerp(C('#7fc6ff'), 0.55); if (u < 0.2) c.lerp(C('#c92f46'), 0.3); } else { c.set('#1f5a72').lerp(C('#eef4f4'), sm(0.25, -0.2, h)); if (abs(h - 0.13) < 0.16 && u > 0.1) c.set('#f2c41c'); if (u < 0.16) c.lerp(C('#3d6f80'), 0.35); }
            const gill = i === (t ? 7 : 6) && abs(h) < 0.72; if (gill) c.multiplyScalar(0.45); col.set([c.r, c.g, c.b], k * 3); { const s = gill ? 0.28 : (t ? (sin(i * 2.1) * sin(a * 9 + i * 1.6) > 0.2 ? 0.66 : 1) : abs(h - 0.13) < 0.16 && u > 0.1 ? 1.15 : 1) * sm(1.1, -0.1, h) * 0.45 + 0.5; gold.set([s, s * 0.97, s * 0.9], k * 3); } if (i < N && j < M) idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); }
        let o = n; for (const f of fin) { const [, a, b] = f; f.push(o); for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { const k = o + i * (b + 1) + j; c.set(t ? (i % 2 ? '#d83a50' : '#ff8d8d') : f[0] === 'tail' ? '#e9bc2a' : i % 2 ? '#b99a30' : '#39606c'); col.set([c.r, c.g, c.b], k * 3); { const s = i % 2 ? 0.55 : 0.95; gold.set([s, s, s * 0.9], k * 3); } if (i < a && j < b) { idx.push(k, k + 1, k + b + 1, k + 1, k + b + 2, k + b + 1); } } o += (a + 1) * (b + 1); }
        g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.col = [col, gold].map(a => new THREE.BufferAttribute(a, 3)); g.setAttribute('color', this.col[0]); g.setIndex(idx); this.mats = mats; this.mesh = new THREE.Mesh(g, mats[0]); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.flip = 0;
        // 目
        this.eyes = [1, -1].map(() => { const e = new THREE.Group(), w = new THREE.Mesh(EYE, EW), b = new THREE.Mesh(EYE, EB); b.scale.setScalar(0.62); b.position.y = 0.5; e.add(w, b); this.mesh.add(e); return e; });
    }
    set(P, R, gold, box) { // P: 5点 R: 半径 box: 箱の中にいるときは、ひれや尾が壁を突き抜けないように中へ曲げる
        const t = this.kind === 'tai', e0 = P[0].clone().sub(P[1]).setLength(R[0] * 1.25).add(P[0]), e1 = P[4].clone().sub(P[3]).setLength(R[4] * 1.2).add(P[4]), cv = new THREE.CatmullRomCurve3([e0, ...P, e1]), up = V(0, 1, 0), p = V(), d = V(), s = V(), h = V(), pos = this.pos; let k = 0; const fr = [];
        for (let i = 0; i <= N; i++) { const u = i / N; cv.getPoint(u, p); cv.getTangent(u, d); s.copy(up).addScaledVector(d, -up.dot(d)); if (s.lengthSq() < 0.02) s.set(0.3, 0.2, 0.9); s.normalize(); h.crossVectors(s, d).normalize(); if (i === 0) { const z = P[0].clone().sub(P[4]).cross(up).z; if (!this.flip || Math.abs(z) > 0.35 * P[0].distanceTo(P[4])) this.flip = z > 0 ? -1 : 1; } h.multiplyScalar(this.flip); const q = u * 6, a = min(5, q | 0), f = q - a, RR = [R[0] * 0.15, ...R, R[4] * 0.5], r = mix(RR[a], RR[a + 1], f * f * (3 - 2 * f)) * (t ? 1.22 : 1.1), w = r * (t ? 0.52 : 0.72); fr.push([p.clone(), h.clone(), r, s.clone(), d.clone()]); for (let j = 0; j <= M; j++) { const g = j / M * PI * 2, c = cos(g) * r, z = sin(g) * w; pos[k++] = p.x + h.x * c + s.x * z; pos[k++] = p.y + h.y * c + s.y * z; pos[k++] = p.z + h.z * c + s.z * z; } }
        { const e = fr[t ? 3 : 2], r = e[2]; this.eyes.forEach((q, i) => { const sg = i ? -1 : 1; q.position.copy(e[0]).addScaledVector(e[1], r * 0.28).addScaledVector(e[3], sg * r * (t ? 0.47 : 0.66)); q.quaternion.setFromUnitVectors(up, d.copy(e[3]).multiplyScalar(sg)); q.scale.setScalar(r * (t ? 0.17 : 0.19)); }); }
        const at = (u, v, lift = 0) => { const q = min(N - 1e-3, max(0, u * N)), i = q | 0, f = q - i, A = fr[i], B = fr[i + 1], r = mix(A[2], B[2], f); return A[0].clone().lerp(B[0], f).addScaledVector(A[1].clone().lerp(B[1], f), r * 0 + v).addScaledVector(A[3], lift); }, big = max(...R);
        for (const [name, a, b, o] of this.fin) { k = o * 3; for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { let q; const x = i / a, y = j / b; if (name === 'tail') { const e = fr[N], w = (x - 0.5) * 2; q = e[0].clone().addScaledVector(e[4], y * big * (1.15 - 0.45 * (1 - abs(w)))).addScaledVector(e[1], w * (0.12 + y * (t ? 1.05 : 1.15)) * big); } else { const sg = name === 'back' ? 1 : -1, u = name === 'back' ? mix(0.26, 0.86, x) : mix(0.55, 0.84, x), i0 = min(N, Math.round(u * N)), r = fr[i0][2], hh = name === 'back' ? (t ? 0.5 * sqrt(1 - x * 0.75) * (1 + 0.14 * (i % 2)) : 0.3 * (x < 0.4 ? 0.7 : 1 - x * 0.7)) : 0.32 * (1 - x * 0.6); q = at(u, sg * (r * 0.9 + y * hh * big)); } pos[k++] = q.x; pos[k++] = q.y; pos[k++] = q.z; } }
        if (box) for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] < H + 0.03) { const x = pos[i] - box.x, z = pos[i + 2] - box.z, m = A - 0.012; pos[i] = box.x + (x > m ? m : x < -m ? -m : x); pos[i + 2] = box.z + (z > m ? m : z < -m ? -m : z); }
        const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.computeVertexNormals(); const m = this.mats[gold ? 1 : 0]; if (this.mesh.material !== m) { this.mesh.material = m; g.setAttribute('color', this.col[gold ? 1 : 0]); }
    }
    free() { this.mesh.geometry.dispose(); }
}

// 伊達巻：2列の球を、厚みのある帯にする
const BL = 26;
export class Roll {
    constructor(mats) { const g = new THREE.BufferGeometry(), n = (BL + 1) * 8, idx = [], col = new Float32Array(n * 3), c = new THREE.Color(); this.pos = new Float32Array(n * 3); for (let i = 0; i <= BL; i++) for (let j = 0; j < 8; j++) { c.set(j < 2 ? (i % 2 ? '#ffd750' : '#f8c431') : j < 4 ? (i % 2 ? '#d5872a' : '#a95c14') : j < 6 ? '#ffe483' : '#ffe483'); col.set([c.r, c.g, c.b], (i * 8 + j) * 3); } for (let i = 0; i < BL; i++) for (let s = 0; s < 4; s++) { const a = i * 8 + s * 2, b = a + 1, d = a + 8, e = b + 8; idx.push(a, b, d, b, e, d); } g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); this.mats = mats; this.mesh = new THREE.Mesh(g, mats[0]); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; }
    set(P, gold) { const a = [], b = []; for (let i = 0; i < 9; i++) { a.push(P[i * 2]); b.push(P[i * 2 + 1]); } const A = new THREE.CatmullRomCurve3(a), B = new THREE.CatmullRomCurve3(b), p = V(), q = V(), d = V(), w = V(), n = V(), th = 0.062; let k = 0; const put = v => { this.pos[k++] = v.x; this.pos[k++] = v.y; this.pos[k++] = v.z; }, t = V();
        for (let i = 0; i <= BL; i++) { const u = i / BL; A.getPoint(u, p); B.getPoint(u, q); A.getTangent(u, d); w.copy(q).sub(p); const l = w.length() || 1; w.divideScalar(l); n.crossVectors(w, d).normalize(); const P0 = p.clone().addScaledVector(w, -0.06), Q0 = q.clone().addScaledVector(w, 0.06), pt = (o, s) => t.copy(o).addScaledVector(n, s * th); put(pt(P0, 1)); put(pt(Q0, 1)); put(pt(Q0, -1)); put(pt(P0, -1)); put(pt(Q0, 1)); put(pt(Q0, -1)); put(pt(P0, -1)); put(pt(P0, 1)); }
        const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.computeVertexNormals(); const m = this.mats[gold ? 1 : 0]; if (this.mesh.material !== m) this.mesh.material = m; }
    free() { this.mesh.geometry.dispose(); }
}
