// No.010「無限凧揚げ」。試作 C:\Claude\tako-age の shape.js を tools/to-web100.js で写したもの
// 形の式から、なめらかな立体の網目を作る
import * as THREE from 'three';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k;
export function meshOf(f, lo, hi, st) {
    const nx = Math.ceil((hi[0] - lo[0]) / st) + 1, ny = Math.ceil((hi[1] - lo[1]) / st) + 1, nz = Math.ceil((hi[2] - lo[2]) / st) + 1, D = new Float32Array(nx * ny * nz), at = (x, y, z) => x + nx * (y + ny * z), P = [], I = [], id = new Int32Array(nx * ny * nz).fill(-1);
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) D[at(x, y, z)] = f(lo[0] + x * st, lo[1] + y * st, lo[2] + z * st);
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) { let m = 0, sx = 0, sy = 0, sz = 0; const v = [0, 1, 2, 3, 4, 5, 6, 7].map(c => D[at(x + (c & 1), y + (c >> 1 & 1), z + (c >> 2))]); for (const [a, b] of ED) { if (v[a] < 0 === v[b] < 0) continue; const u = v[a] / (v[a] - v[b]); sx += mix(a & 1, b & 1, u); sy += mix(a >> 1 & 1, b >> 1 & 1, u); sz += mix(a >> 2, b >> 2, u); m++; } if (m) { id[at(x, y, z)] = P.length / 3; P.push(lo[0] + (x + sx / m) * st, lo[1] + (y + sy / m) * st, lo[2] + (z + sz / m) * st); } }
    const q = (a, b, c, d, s) => s ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c);
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const a = D[at(x, y, z)] < 0; if (a !== D[at(x + 1, y, z)] < 0) q(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], a); if (a !== D[at(x, y + 1, z)] < 0) q(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], a); if (a !== D[at(x, y, z + 1)] < 0) q(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], a); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
export const cap = (ax, ay, az, bx, by, bz, ra, rb) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz; return (x, y, z) => { const u = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l, 0, 1); return Math.hypot(x - ax - dx * u, y - ay - dy * u, z - az - dz * u) - mix(ra, rb, u); }; };
export const egg = (cx, cy, cz, a, b, c) => (x, y, z) => { const k = Math.hypot((x - cx) / a, (y - cy) / b, (z - cz) / c); return (k - 1) * Math.min(a, b, c); };
export const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return mix(b, a, h) - k * h * (1 - h); };
