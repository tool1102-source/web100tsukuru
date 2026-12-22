// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の stick.js を tools/to-web100.js で写したもの
// 指の入力。置いた所が中心になり、離れすぎると中心が指についてくる（だから切り返しがすぐ効く）
export const STICK_R = 44;
export function createStick() {
    return {on: false, ax: 0, ay: 0, px: 0, py: 0, x: 0, y: 0, path: 0};
}
export function stickDown(s, px, py) { s.on = true; s.ax = s.px = px; s.ay = s.py = py; s.x = s.y = 0; }
export function stickMove(s, px, py) {
    s.px = px; s.py = py;
    let dx = px - s.ax, dy = py - s.ay;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) { s.ax += dx - dx / d * STICK_R; s.ay += dy - dy / d * STICK_R; dx = px - s.ax; dy = py - s.ay; }
    const nx = dx / STICK_R, ny = dy / STICK_R;
    s.path += Math.hypot(nx - s.x, ny - s.y); // 棒の向きがどれだけ動いたか（まっすぐ引いているだけでは増えない）
    s.x = nx; s.y = ny;
}
export function stickUp(s) { s.on = false; }
// 前に読んでからの動きの量を取り出す
export function takePath(s) { const p = s.path; s.path = 0; return p; }
