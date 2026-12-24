// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の poses.js を tools/to-web100.js で写したもの
// 姿勢。t は時間（秒）、ph は足の運び
import {pose, HIP} from './people.js?v=f7eb6c8c9b';
const S = Math.sin, A = Math.abs, PI = Math.PI;
const legs = (o, ph, k = 1) => {
    o.llf = S(ph) * 0.95 * k + 0.12; o.rlf = -S(ph) * 0.95 * k + 0.12;
    o.llk = Math.max(0.12, S(ph - 1.9) * 1.35 * k + 0.45 * k); o.rlk = Math.max(0.12, S(ph + PI - 1.9) * 1.35 * k + 0.45 * k);
    o.py = A(S(ph)) * 0.1 * k - 0.02;
    return o;
};
export const stand = (t, id) => pose({py: -0.02 + S(t * 3 + id) * 0.008, lf: 0.1, ls: 0.16, le: 0.25, rf: 0.1, rs: 0.16, re: 0.25, lls: 0.07, rls: 0.07, llk: 0.1, rlk: 0.1, llf: 0.05, rlf: 0.05});
// うれしくて両手を広げて走ってくる（人によって手の形が違う）
export function runJoy(ph, t, style) {
    const o = legs({pitch: 0.16, bend: 0.06, hp: -0.28, hr: S(ph) * 0.1, twist: S(ph) * 0.12}, ph), w = S(t * 9 + style);
    if (style % 4 === 0) Object.assign(o, {lf: 0.45, ls: 1.75 + w * 0.12, le: 0.35, rf: 0.45, rs: 1.75 - w * 0.12, re: 0.35});
    else if (style % 4 === 1) Object.assign(o, {lf: 0.2, ls: 2.55 + w * 0.22, le: 0.15, rf: 0.2, rs: 2.55 + w * 0.22, re: 0.15});
    else if (style % 4 === 2) Object.assign(o, {lf: 1.35, ls: 0.75, le: 0.25, rf: 1.35, rs: 0.75, re: 0.25});
    else Object.assign(o, {lf: 0.3, ls: 2.3 + w * 0.3, le: 0.7, rf: 0.45, rs: 1.6, re: 0.4});
    return pose(o);
}
// 自分：飛行機のポーズで走る
export function runPlane(ph, t, bank) {
    return pose(legs({pitch: 0.2, roll: -bank, bend: 0.02, hp: -0.3, hr: bank * 0.6, lf: 0.1, ls: 1.62 + bank * 0.5, le: 0.08, rf: 0.1, rs: 1.62 - bank * 0.5, re: 0.08}, ph));
}
// 自分：指を突き上げて走る
export function runPoint(ph, t) {
    return pose(legs({pitch: 0.16, hp: -0.42, twist: S(ph) * 0.1, lf: 0.2, ls: 2.85, le: 0.05, rf: 0.7 * S(ph) + 0.3, rs: 0.25, re: 1.4}, ph));
}
// 自分：しがみつかれて引きずる
export function runDrag(ph, t, w) {
    const k = 0.75 - w * 0.05, q = 0.28 + w * 0.13;
    return pose(legs({pitch: q, bend: 0.12 + w * 0.03, hp: -q - 0.05, hr: S(ph) * 0.18, twist: S(ph) * 0.3, side: S(ph) * 0.12, lf: 0.9 - S(ph) * 0.9, ls: 0.35, le: 1.3, rf: 0.9 + S(ph) * 0.9, rs: 0.35, re: 1.3}, ph, k));
}
// 自分：ぶん回す
export function spinPose(t, w) {
    return pose({pitch: -0.12, bend: -0.1, hp: -0.1, hr: S(t * 20) * 0.12, py: -0.1, lf: 0.35, ls: 1.35 + w * 0.3, le: 0.5, rf: 0.35, rs: 1.35 + w * 0.3, re: 0.5, llf: 0.35, lls: 0.4, llk: 0.5, rlf: 0.1, rls: 0.4, rlk: 0.5});
}
export const dive = u => pose({pitch: 1.0 + u * 0.4, py: -0.1 - u * 0.1, hp: -0.75, lf: 2.35, ls: 0.45, le: 0.15, rf: 2.35, rs: 0.45, re: 0.15, llf: -0.2, lls: 0.2, llk: 0.35, rlf: 0.1, rls: 0.2, rlk: 0.7});
export const slide = t => pose({pitch: 1.5, py: -HIP + 0.23, hp: -0.95, lf: 2.5, ls: 0.55, le: 0.1, rf: 2.5, rs: 0.55, re: 0.1, llf: -0.05, lls: 0.22, llk: 0.9 + S(t * 14) * 0.25, rlf: -0.05, rls: 0.22, rlk: 0.9 - S(t * 14) * 0.25});
export const flail = (t, id) => pose({hp: -0.2, lf: 1.2 + S(t * 17 + id) * 1.1, ls: 1.3, le: 0.4, rf: 1.2 + S(t * 19 + id * 2) * 1.1, rs: 1.3, re: 0.4, llf: S(t * 15 + id) * 0.9, lls: 0.5, llk: 0.7, rlf: -S(t * 15 + id) * 0.9, rls: 0.5, rlk: 0.7});
export const onBack = t => pose({pitch: -1.5, py: -HIP + 0.22, hp: 0.2, lf: 0.2, ls: 1.9 + S(t * 6) * 0.1, le: 0.2, rf: 0.2, rs: 1.9 - S(t * 6) * 0.1, re: 0.2, llf: 0.35, lls: 0.4, llk: 0.7, rlf: 0.1, rls: 0.45, rlk: 0.4});
export const getUp = u => pose({pitch: 0.7 * (1 - u), py: -0.42 * (1 - u), bend: 0.4 * (1 - u), hp: -0.7 * (1 - u), lf: 0.9, ls: 0.4 + u, le: 0.3, rf: 0.9, rs: 0.4 + u, re: 0.3, llf: 1.2 * (1 - u), llk: 1.7 * (1 - u) + 0.1, rlf: 0.4 * (1 - u), rlk: 1.7 * (1 - u) + 0.1, lls: 0.15, rls: 0.15});
// 抱き合って跳ねる
export function hugJump(t, id) {
    const j = A(S(t * 6.5));
    return pose({py: j * 0.42 - 0.06, bend: 0.1, hp: -0.25, hr: S(t * 6.5 + id) * 0.2, lf: 1.35, ls: 0.45, le: 0.75, rf: 1.35, rs: 0.45, re: 0.75, llf: 0.25 * j, llk: 0.2 + j * 0.9, rlf: 0.25 * j, rlk: 0.2 + j * 0.9, lls: 0.12, rls: 0.12});
}
// 潰れた山の中
export const heap = (t, id, wig) => pose({pitch: 1.42, hp: -0.95 + S(t * 5 + id) * 0.12, hy: S(t * 3 + id * 2) * 0.3, lf: 1.6 + S(id * 3) * 0.9 + S(t * 11 + id) * wig, ls: 0.9 + S(id) * 0.4, le: 0.3, rf: 1.6 + S(id * 5) * 0.9 - S(t * 11 + id) * wig, rs: 0.9, re: 0.3, llf: S(id * 2) * 0.4 + S(t * 12 + id) * wig, lls: 0.35, llk: 0.5 + S(id) * 0.4, rlf: -S(id * 2) * 0.4 - S(t * 12 + id) * wig, rls: 0.35, rlk: 0.5});
export const flat = (t, up) => pose({pitch: 1.5, py: -HIP + 0.24, hp: -1.05, lf: up ? 2.9 : 2.6, ls: 0.9 + S(t * 8) * 0.12, le: 0.1, rf: 2.7, rs: 0.7 - S(t * 8) * 0.12, re: 0.15, lls: 0.3, rls: 0.3, llk: 0.1, rlk: 0.1});
// 相手の選手のうなだれ方
export function sad(style, t) {
    const b = S(t * 1.6 + style) * 0.03;
    if (style % 4 === 0) return pose({py: -0.12, pitch: 0.25, bend: 0.75 + b, hp: 0.35, lf: 0.55, ls: 0.12, le: 0.1, rf: 0.55, rs: 0.12, re: 0.1, llf: 0.55, llk: 0.75, rlf: 0.55, rlk: 0.75, lls: 0.16, rls: 0.16});
    if (style % 4 === 1) return pose({py: 0, hp: 0.35 + b, lf: 0.5, ls: 2.35, le: 2.1, rf: 0.5, rs: 2.35, re: 2.1, lls: 0.12, rls: 0.12, bend: -0.08});
    if (style % 4 === 2) return pose({py: -HIP + 0.24, bend: 0.4 + b, hp: 0.55, lf: 1.1, ls: 0.1, le: 0.5, rf: 1.1, rs: 0.1, re: 0.5, llf: 1.75, llk: 1.45, rlf: 1.75, rlk: 1.45, lls: 0.15, rls: 0.15});
    return pose({py: -0.02, hp: 0.6 + b, bend: 0.12, lf: 0.05, ls: 0.1, le: 0.1, rf: 0.05, rs: 0.1, re: 0.1, lls: 0.07, rls: 0.07});
}
export const stiff = t => pose({py: -0.02, side: S(t * 16) * 0.1, hr: S(t * 16) * 0.16, hp: 0.1, lf: 0.1, ls: 0.06, le: 0.1, rf: 0.1, rs: 0.06, re: 0.1});
// 振り上げ → 蹴る
export function kick(u) {
    const f = u < 0.45 ? -1.15 * (u / 0.45) : -1.15 + 2.75 * Math.min(1, (u - 0.45) / 0.25), k = u < 0.45 ? 1.5 * (u / 0.45) : Math.max(0.05, 1.5 - 5 * (u - 0.45));
    return pose({pitch: -0.1 + (u > 0.5 ? -0.2 : 0.15), py: -0.06, twist: u < 0.45 ? -0.4 : 0.4, lf: 0.6, ls: 1.5, le: 0.2, rf: -0.5, rs: 1.0, re: 0.4, rlf: f, rlk: k, rls: 0.12, llf: 0.1, llk: 0.3});
}
// 決まった直後の雄たけび
export const roar = t => pose({py: -0.1 + A(S(t * 9)) * 0.06, bend: -0.22, hp: -0.4, hr: S(t * 24) * 0.08, lf: 0.75, ls: 0.85, le: 1.5, rf: 0.75, rs: 0.85, re: 1.5, lls: 0.35, rls: 0.35, llf: 0.3, rlf: 0.1, llk: 0.45, rlk: 0.45});
export const cheer = (t, id) => { const j = A(S(t * 7 + id)); return pose({py: j * 0.3 - 0.04, hp: -0.3, lf: 0.2, ls: 2.6 + S(t * 14 + id) * 0.2, le: 0.2, rf: 0.2, rs: 2.6 - S(t * 14 + id) * 0.2, re: 0.2, llk: 0.2 + j * 0.6, rlk: 0.2 + j * 0.6, llf: j * 0.2, rlf: j * 0.2}); };
export const keeperDive = u => pose({pitch: 0.1, roll: 1.35 * u, py: Math.sin(u * PI) * 0.7 - (HIP - 0.25) * u, lf: 0.2, ls: 2.7, le: 0, rf: 0.2, rs: 2.4, re: 0, lls: 0.3, rls: 0.4, llk: 0.4});
export const card = t => pose({lf: 0.1, ls: 0.12, le: 0.2, rf: 0.25, rs: 2.75, re: 0.05, hp: -0.1});
export const bow = t => pose({bend: 0.95, hp: 0.2, lf: 0.8, ls: 0.05, le: 0.1, rf: 0.8, rs: 0.05, re: 0.1});
// しがみつき。引きずられているとき（低く・足が後ろに流れる）と、振られて浮いたとき
export const clingPose = {
    back: t => pose({pitch: 0.25, hp: -0.2 + S(t * 8) * 0.08, lf: 1.5, ls: -0.1, le: 1.0, rf: 1.5, rs: -0.1, re: 1.0, llf: 1.35, lls: 0.55, llk: 1.3, rlf: 1.35, rls: 0.55, rlk: 1.3}),
    waist: t => pose({pitch: 0.95, hp: -0.8, hr: S(t * 9) * 0.1, lf: 1.95, ls: -0.05, le: 0.5, rf: 1.95, rs: -0.05, re: 0.5, llf: 0.1 + S(t * 9) * 0.35, lls: 0.1, llk: 0.35, rlf: 0.1 - S(t * 9) * 0.35, rls: 0.1, rlk: 0.35}),
    leg: t => pose({pitch: 1.5, hp: -1.0, lf: 2.85, ls: 0, le: 0.1, rf: 2.85, rs: 0, re: 0.1, llf: 0, lls: 0.14 + S(t * 7) * 0.08, llk: 0.15, rlf: 0, rls: 0.14 - S(t * 7) * 0.08, rlk: 0.15}),
    air: (t, id) => pose({pitch: 1.5, hp: -0.85, lf: 2.75, ls: 0.05, le: 0.1, rf: 2.75, rs: 0.05, re: 0.1, llf: S(t * 16 + id) * 0.35, lls: 0.25, llk: 0.3, rlf: -S(t * 16 + id) * 0.35, rls: 0.25, rlk: 0.3})
};
// ---- セレブレーション
export const kneeSlide = t => pose({pitch: -0.42 + S(t * 22) * 0.02, py: -0.36, bend: -0.22, hp: -0.25, hr: S(t * 13) * 0.08, lf: 0.15, ls: 2.0 + S(t * 9) * 0.1, le: 0.25, rf: 0.15, rs: 2.0 - S(t * 9) * 0.1, re: 0.25, llf: 0.62, lls: 0.22, llk: 2.1, rlf: 0.62, rls: 0.22, rlk: 2.1});
export const suuAir = u => pose({py: 0, bend: -0.12, hp: -0.3, lf: 0.6, ls: 2.5 - u * 0.6, le: 0.5, rf: 0.6, rs: 2.5 - u * 0.6, re: 0.5, llf: 0.5, lls: 0.16, llk: 1.0, rlf: 0.1, rls: 0.16, rlk: 1.2});
export const suuLand = t => pose({py: -0.13 - Math.exp(-t * 14) * 0.16, bend: -0.26, hp: -0.42, hr: S(t * 30) * 0.05, lf: -0.5, ls: 0.62, le: 0.05, rf: -0.5, rs: 0.62, re: 0.05, lls: 0.46, rls: 0.46, llf: 0.12, rlf: 0.12, llk: 0.14, rlk: 0.14});
// ゆりかご：胸の前で腕を横に重ねて、赤ちゃんを抱くように大きく左右へ揺らす
export const cradle = t => { const w = S(t * PI * 2 / 1.1); return pose({py: -0.05 - A(w) * 0.04, roll: w * 0.1, side: w * 0.14, twist: w * 0.55, hp: 0.02, hr: w * 0.24, hy: -w * 0.2, lf: 0.98, ls: 0.12, le: 1.45, lt: 1.35, rf: 0.7, rs: 0.12, re: 1.45, rt: 1.35, lls: 0.22, rls: 0.22, llk: 0.15 + Math.max(0, w) * 0.3, rlk: 0.15 + Math.max(0, -w) * 0.3, llf: 0.08 + Math.max(0, w) * 0.15, rlf: 0.08 + Math.max(0, -w) * 0.15}); };
export const itching = (t, id) => pose({py: -0.05, pitch: 0.12, hp: -0.2, hr: S(t * 26 + id) * 0.08, lf: 1.1, ls: 0.95 + S(t * 24 + id) * 0.12, le: 0.3, rf: 1.1, rs: 0.95 - S(t * 24 + id) * 0.12, re: 0.3, llk: 0.3, rlk: 0.3, llf: 0.2, rlf: 0.2, lls: 0.15, rls: 0.15});
