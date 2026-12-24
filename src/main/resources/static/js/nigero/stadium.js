// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の stadium.js を tools/to-web100.js で写したもの
// 競技場：芝・線・ゴールの網・看板・観客・照明
import * as THREE from './vendor/three.module.js';
import {toonRamp} from './people.js?v=f7eb6c8c9b';

export const FAR = -57, SIDE = 22; // 奥のゴールライン、タッチライン
const ADS = [['牛乳', '#fff', '#1666c5'], ['ねじ', '#222', '#ffd23f'], ['ふとん', '#fff', '#d8435f'], ['電球', '#222', '#ffffff'], ['みそ', '#fff', '#8a4b20'], ['畳', '#fff', '#2f8f4e'], ['やかん', '#fff', '#2b2f3a']];

function grass() {
    const W = 1024, H = 1500, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'), X0 = -28, X1 = 28, Z0 = FAR - 6, Z1 = 19, px = v => (v - X0) / (X1 - X0) * W, pz = v => (v - Z0) / (Z1 - Z0) * H, L = v => v / (X1 - X0) * W;
    for (let i = 0, z = Z0; z < Z1; i++, z += 4.4) { x.fillStyle = i % 2 ? '#35b04a' : '#2b9c41'; x.fillRect(0, pz(z), W, pz(z + 4.4) - pz(z) + 1); }
    let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 9000; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,160,.05)' : 'rgba(0,50,10,.07)'; x.fillRect(rnd() * W, rnd() * H, 2, 5); }
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.fillStyle = x.strokeStyle; x.lineWidth = L(0.17);
    const rect = (a, b, w, h) => x.strokeRect(px(a), pz(b), L(w), pz(b + h) - pz(b));
    rect(-SIDE, FAR, SIDE * 2, -FAR);
    const mid = FAR / 2; x.beginPath(); x.moveTo(px(-SIDE), pz(mid)); x.lineTo(px(SIDE), pz(mid)); x.stroke();
    x.beginPath(); x.arc(px(0), pz(mid), L(7), 0, 7); x.stroke(); x.beginPath(); x.arc(px(0), pz(mid), L(0.3), 0, 7); x.fill();
    for (const s of [1, -1]) {
        const g = s > 0 ? 0 : FAR; const box = (w, d) => rect(-w / 2, s > 0 ? g - d : g, w, d);
        box(28, 13); box(14, 5);
        x.beginPath(); x.arc(px(0), pz(g - s * 9), L(0.25), 0, 7); x.fill();
        x.save(); x.beginPath(); x.rect(0, s > 0 ? 0 : pz(g + 13), W, s > 0 ? pz(g - 13) : H); x.clip(); x.beginPath(); x.arc(px(0), pz(g - s * 9), L(6.6), 0, 7); x.stroke(); x.restore();
        for (const e of [1, -1]) { x.beginPath(); x.arc(px(e * SIDE), pz(g), L(1), 0, 7); x.save(); x.clip(); x.stroke(); x.restore(); }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), new THREE.MeshLambertMaterial({map: t}));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0, (Z0 + Z1) / 2); m.receiveShadow = true;
    return m;
}
function adTexture(goal) {
    const W = 2048, H = 96, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
    const F = '"Hiragino Sans", "Noto Sans JP", "Yu Gothic", "Meiryo", sans-serif';
    if (goal) { x.fillStyle = '#ff5a1f'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.font = `900 70px ${F}`; for (let i = 0; i < 6; i++) x.fillText('ゴール！', (i + 0.5) * W / 6, H / 2 + 4); }
    else { const w = W / 8; for (let i = 0; i < 8; i++) { const [t, fg, bg] = ADS[i % ADS.length]; x.fillStyle = bg; x.fillRect(i * w, 0, w, H); x.fillStyle = fg; x.font = `900 62px ${F}`; x.fillText(t, (i + 0.5) * w, H / 2 + 4); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
}
// 観客：体と頭だけの形をまとめて描き、はねる動きは頂点の計算でつける
function crowd(scene, time, rows) {
    const shape = fine => {
    const body = new THREE.BoxGeometry(0.5, 0.62, 0.32), head = fine ? new THREE.IcosahedronGeometry(0.23, 1) : new THREE.SphereGeometry(0.24, 7, 5).toNonIndexed();
    body.translate(0, 0.31, 0); head.translate(0, 0.84, 0);
    const b = body.toNonIndexed(), pos = [], nor = [], tag = [];
    for (const [g, v] of [[b, 0], [head, 1]]) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) tag.push(v); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('aHead', new THREE.Float32BufferAttribute(tag, 1));
    return geo; };
    const fineG = shape(true), rough = shape(false); // 近い客席だけ丸く
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = s => {
        s.uniforms.uT = time;
        s.vertexShader = 'uniform float uT;\nattribute float aHead;\nattribute vec3 aSkin;\n' + s.vertexShader
            .replace('#include <begin_vertex>', 'vec3 transformed = position; float h = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453); transformed.y += abs(sin(uT * (5. + h * 3.) + h * 40.)) * .34;')
            .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(vColor.rgb, aSkin, aHead);');
    };
    let r = 99; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const COL = ['#ff5a1f', '#ff5a1f', '#ff5a1f', '#ff7a3f', '#ffffff', '#ffffff', '#ffd23f', '#33415f', '#c23b1a'], SK = ['#f6c9a0', '#efb98c', '#d99a6c', '#8a5a36'];
    const m4 = new THREE.Matrix4(), col = new THREE.Color(), e = new THREE.Euler(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (const {list, ry, to} of rows) {
        const g = (to === scene ? rough : fineG).clone(), mesh = new THREE.InstancedMesh(g, mat, list.length), skin = new Float32Array(list.length * 3);
        list.forEach(([x, y, z], i) => {
            e.set(0, ry + (rnd() - 0.5) * 0.5, 0); q.setFromEuler(e); p.set(x + (rnd() - 0.5) * 0.3, y, z + (rnd() - 0.5) * 0.2); mesh.setMatrixAt(i, m4.compose(p, q, one));
            mesh.setColorAt(i, col.set(COL[Math.floor(rnd() * COL.length)])); col.set(SK[Math.floor(rnd() * SK.length)]); skin.set([col.r, col.g, col.b], i * 3);
        });
        g.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skin, 3));
        mesh.computeBoundingSphere();
        to.add(mesh);
    }
}

export function buildStadium(scene) {
    const ramp = toonRamp(), time = {value: 0};
    scene.add(grass());
    const base = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshLambertMaterial({color: 0x1d5d34})); base.rotation.x = -Math.PI / 2; base.position.set(0, -0.03, -28); scene.add(base);
    // ---- 看板
    const tex = [adTexture(false), adTexture(true)], ads = [];
    const near = new THREE.Group(); scene.add(near); // 手前の看板と客席（山を写すときだけ消す）
    const board = (len, x, z, ry, to = scene) => { const mt = new THREE.MeshBasicMaterial({map: tex[0].clone(), color: 0xe8e8e8}); mt.map.repeat.set(len / 42, 1); const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.16), [new THREE.MeshLambertMaterial({color: 0x22262f}), new THREE.MeshLambertMaterial({color: 0x22262f}), new THREE.MeshLambertMaterial({color: 0x7d879c}), new THREE.MeshLambertMaterial({color: 0x22262f}), mt, new THREE.MeshLambertMaterial({color: 0x56617a})]); m.position.set(x, 0.42, z); m.rotation.y = ry; to.add(m); ads.push(mt); };
    board(51, 0, FAR - 3.4, 0); board(51, 0, 5.4, Math.PI, near); board(64, -25.6, -27, Math.PI / 2); board(64, 25.6, -27, -Math.PI / 2);
    // ---- 観客席（段）と観客
    const step = new THREE.MeshLambertMaterial({color: 0x3a4252});
    const rows = [];
    const stand = (n, x0, z0, dx, dz, len, ry, gap, rise, to = scene) => {
        const list = [];
        for (let i = 0; i < n; i++) {
            const x = x0 + dx * i * 1.15, z = z0 + dz * i * 1.15, y = 0.5 + i * rise;
            const s = new THREE.Mesh(new THREE.BoxGeometry(dx ? 1.15 : len, y, dx ? len : 1.15), step); s.position.set(x, y / 2, z); to.add(s);
            for (let k = -len / 2 + 0.5; k < len / 2 - 0.3; k += gap) list.push(dx ? [x, y, z + k] : [x + k, y, z]);
        }
        rows.push({list, ry, to});
    };
    stand(8, 0, FAR - 5.2, 0, -1, 54, 0, 0.86, 0.72);
    stand(6, -28, -28, -1, 0, 66, Math.PI / 2, 0.92, 0.7);
    stand(6, 28, -28, 1, 0, 66, -Math.PI / 2, 0.92, 0.7);
    stand(9, 0, 7.2, 0, 1, 58, Math.PI, 1.02, 0.12, near);
    crowd(scene, time, rows);
    // ---- 照明
    const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,252,230,.85)'); g.addColorStop(0.5, 'rgba(200,220,255,.22)'); g.addColorStop(1, 'rgba(160,190,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
    for (const [x, z] of [[-30, FAR - 12], [30, FAR - 12], [-40, -22], [40, -22]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 19, 6), new THREE.MeshLambertMaterial({color: 0x5a6376})); pole.position.set(x, 9.5, z); scene.add(pole);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(5, 2.4, 0.4), new THREE.MeshBasicMaterial({color: 0xfffdf0})); lamp.position.set(x, 19.5, z); lamp.lookAt(0, 0, -20); scene.add(lamp);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true})); sp.scale.set(17, 13, 1); sp.position.set(x, 19.5, z + 0.6); scene.add(sp);
    }
    // ---- ゴール（枠と網）
    const white = new THREE.MeshToonMaterial({color: 0xffffff, gradientMap: ramp});
    const netTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 4.4; x.strokeRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
    const nets = [], props = []; // props：山を手前から写すとき、じゃまになったら消す物
    const goal = (z, s) => {
        const G = new THREE.Group(); G.position.z = z; G.rotation.y = s > 0 ? 0 : Math.PI;
        const bar = (len, x, y, zz, rx, rz) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, len, 8), white); m.position.set(x, y, zz); m.rotation.set(rx, 0, rz); m.castShadow = true; G.add(m); };
        bar(2.6, -3.66, 1.3, 0, 0, 0); bar(2.6, 3.66, 1.3, 0, 0, 0); bar(7.4, 0, 2.6, 0, 0, Math.PI / 2);
        const net = (w, h, sx, sy, px, py, pz, rx, ry) => { const t = netTex.clone(); t.repeat.set(w / 0.32, h / 0.32); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, sx, sy), new THREE.MeshBasicMaterial({map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.62})); m.position.set(px, py, pz); m.rotation.set(rx, ry, 0, 'YXZ'); G.add(m); return m; };
        const back = net(7.32, 2.6, 28, 10, 0, 1.3, 2.2, 0, 0);
        net(7.32, 2.2, 1, 1, 0, 2.6, 1.1, -Math.PI / 2, 0); net(2.2, 2.6, 1, 1, -3.66, 1.3, 1.1, 0, Math.PI / 2); net(2.2, 2.6, 1, 1, 3.66, 1.3, 1.1, 0, Math.PI / 2);
        if (s > 0) nets.push({m: back, rest: back.geometry.attributes.position.array.slice(), amp: 0, v: 0, x: 0, y: 0});
        scene.add(G); props.push({o: G, x: 0, hw: 3.66, z0: Math.min(z, z + s * 2.2), z1: Math.max(z, z + s * 2.2)});
    };
    goal(0, 1); goal(FAR, -1);
    // ---- コーナーの旗・ベンチ
    const red = new THREE.MeshToonMaterial({color: 0xffd23f, gradientMap: ramp, side: THREE.DoubleSide}), flags = [];
    for (const x of [-SIDE, SIDE]) for (const z of [0, FAR]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 6), white); const G = new THREE.Group(); p.position.set(x, 0.8, z); G.add(p); scene.add(G); props.push({o: G, x, hw: 0.5, z0: z, z1: z}); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.38), red); f.position.set(x + 0.28, 1.4, z); G.add(f); flags.push(f); }
    const roof = new THREE.MeshToonMaterial({color: 0xff7a3f, gradientMap: ramp}), seat = new THREE.MeshToonMaterial({color: 0x2f3a55, gradientMap: ramp});
    { const r = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 9), roof); r.position.set(-27.5, 2.35, -25); r.rotation.z = -0.12; scene.add(r); const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 9), seat); b.position.set(-27.9, 1.15, -25); scene.add(b); }
    return {
        time, near, props,
        goalAds(on) { for (const m of ads) { const r = m.map.repeat.x; const o = m.map; m.map = tex[on ? 1 : 0].clone(); m.map.repeat.set(r, 1); m.needsUpdate = true; o.dispose(); } this.scroll = on; },
        hitNet(x, y, v) { const n = nets[0]; n.x = x; n.y = y; n.v = v; },
        update(dt, t) {
            time.value = t;
            if (this.scroll) for (const m of ads) m.map.offset.x = (t * 0.12) % 1;
            flags.forEach((f, i) => { f.rotation.y = Math.sin(t * 5 + i) * 0.35; });
            const n = nets[0];
            if (Math.abs(n.v) > 0.002 || Math.abs(n.amp) > 0.002) {
                n.v += (-90 * n.amp - 5.5 * n.v) * dt; n.amp += n.v * dt;
                const a = n.m.geometry.attributes.position;
                for (let i = 0; i < a.count; i++) { const x = n.rest[i * 3], y = n.rest[i * 3 + 1], d = Math.hypot(x - n.x, y + 1.3 - n.y), e = Math.min(1, (3.66 - Math.abs(x)) * 2) * Math.min(1, (1.3 - y) * 3); a.array[i * 3 + 2] = n.amp * Math.exp(-d * d / 2.2) * e; }
                a.needsUpdate = true;
            }
        }
    };
}
