/*
 * アメリカンクラッカーの物理（ひも）。
 * 玉は2つ。それぞれ長さ L のひもで手（輪っか）につながっている。
 * ひもは引っぱるだけで押さない。ぴんと張っている間だけ玉を手のほうへ引き、
 * たるんでいる間は、玉は重力だけで自由に飛ぶ。
 * だから、手を急に下げるとひもがたるみ、手の上を回るときに勢いが足りないと、ひもがたるんで玉が内側へ落ちる。
 * 玉どうしは円としてぶつかり合う（正面なら勢いを入れ替え、斜めならそれていく）。
 * 玉がこぶしに当たると「いたい」。
 * 座標は画面のまま（px、y は下向き）。
 */
(function (root) {
    'use strict';

    function createClacker(hand, opts) {
        const o = Object.assign({
            L1: 150,            // 右の玉のひもの長さ（輪っかから玉の中心まで、px）
            L2: 147,            // 左の玉のひもの長さ（本物も完全にはそろっていない）
            r: 24,              // 玉の半径（px）
            g: 1900,            // 重力（px/s²）
            drag: 0.0006,       // 空気で減っていく分（速いほど強く効く）
            damping: 0.2,       // そのほかで減っていく分（1/s）
            restitution: 0.85,  // 玉どうしがぶつかったときに残る速さの割合
            stringBounce: 0.05, // ひもがぴんと張った瞬間の跳ね返り（ほぼ伸びない）
            wobble: 0.03,       // ぶつかるたびの跳ね方のずれ（玉が真ん丸でも正面でもないため）
            fist: {dx: 0, dy: 42, r: 30}, // こぶし（輪っかからの位置と大きさ）
            rand: Math.random
        }, opts || {});
        const a1 = Math.asin(o.r / o.L1) + 0.004, a2 = Math.asin(o.r / o.L2) + 0.004;
        const b1 = {x: hand.x + Math.sin(a1) * o.L1, y: hand.y + Math.cos(a1) * o.L1, vx: 0, vy: 0, L: o.L1, taut: true};
        const b2 = {x: hand.x - Math.sin(a2) * o.L2, y: hand.y + Math.cos(a2) * o.L2, vx: 0, vy: 0, L: o.L2, taut: true};
        return {balls: [b1, b2], o};
    }

    /**
     * dt 秒すすめる。hand = {x, y, vx, vy}（輪っかの位置と速さ）。
     * 起きたことの配列を返す：{type:'clack', speed, top, square} / {type:'ouch', speed}
     */
    function step(s, dt, hand) {
        const {g, drag, damping, r} = s.o;
        const events = [];
        // 1. 重力と空気
        for (const b of s.balls) {
            const sp = Math.hypot(b.vx, b.vy);
            const k = 1 - (damping + drag * sp) * dt;
            b.vx *= k;
            b.vy = b.vy * k + g * dt;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
        }
        // 2. ひも：伸びきったら引き戻す（押しはしない）
        for (const b of s.balls) {
            const dx = b.x - hand.x, dy = b.y - hand.y;
            const d = Math.hypot(dx, dy);
            if (d > b.L) {
                const nx = dx / d, ny = dy / d;
                b.x = hand.x + nx * b.L;
                b.y = hand.y + ny * b.L;
                // 手から見て外へ向かう速さを止める（少しだけ跳ね返る）
                const vr = (b.vx - hand.vx) * nx + (b.vy - hand.vy) * ny;
                if (vr > 0) {
                    const j = vr * (1 + s.o.stringBounce);
                    b.vx -= j * nx;
                    b.vy -= j * ny;
                }
                b.taut = true;
            } else {
                b.taut = d > b.L - 1.5;
            }
        }
        // 3. 玉どうし
        const [p, q] = s.balls;
        let dx = p.x - q.x, dy = p.y - q.y;
        let d = Math.hypot(dx, dy);
        if (d < 2 * r && d > 0) {
            const nx = dx / d, ny = dy / d;
            const push = (2 * r - d) / 2;
            p.x += nx * push; p.y += ny * push;
            q.x -= nx * push; q.y -= ny * push;
            const vn = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
            if (vn < 0) {
                const j = -(1 + s.o.restitution) * vn / 2;
                p.vx += j * nx; p.vy += j * ny;
                q.vx -= j * nx; q.vy -= j * ny;
                if (s.o.wobble > 0) {
                    for (const b of s.balls) {
                        const a = (s.o.rand() - 0.5) * 2 * s.o.wobble;
                        const vx = b.vx, vy = b.vy;
                        b.vx = vx * Math.cos(a) - vy * Math.sin(a);
                        b.vy = vx * Math.sin(a) + vy * Math.cos(a);
                    }
                }
                // 正面から当たった度合い：2つの玉がまっすぐ向かい合っていたほど 1 に近い
                const s1 = Math.hypot(p.vx, p.vy) + Math.hypot(q.vx, q.vy) || 1;
                events.push({type: 'clack', speed: -vn, top: (p.y + q.y) / 2 < hand.y, square: Math.min(1, -vn / s1)});
            }
        }
        // 4. こぶしに当たる
        const fx = hand.x + s.o.fist.dx, fy = hand.y + s.o.fist.dy, fr = s.o.fist.r;
        for (const b of s.balls) {
            dx = b.x - fx;
            dy = b.y - fy;
            d = Math.hypot(dx, dy);
            if (d < fr + r && d > 0) {
                const nx = dx / d, ny = dy / d;
                b.x = fx + nx * (fr + r);
                b.y = fy + ny * (fr + r);
                const vn = (b.vx - hand.vx) * nx + (b.vy - hand.vy) * ny;
                if (vn < 0) {
                    b.vx -= 1.4 * vn * nx;
                    b.vy -= 1.4 * vn * ny;
                    if (-vn > 250) {
                        events.push({type: 'ouch', speed: -vn});
                    }
                }
            }
        }
        return events;
    }

    const api = {createClacker, step};
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.ClackerPhysics = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
