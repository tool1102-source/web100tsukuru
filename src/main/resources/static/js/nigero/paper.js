// No.009「ゴールを決めたら逃げろ」。試作 C:\Claude\goal-nige の paper.js を tools/to-web100.js で写したもの
// 翌朝の新聞。写真は遊んでいた画面そのもの
const F = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Noto Sans CJK JP", "BIZ UDPGothic", "Yu Gothic", "Meiryo", sans-serif';
const MF = '"Hiragino Mincho ProN", "Noto Serif JP", "BIZ UDPMincho", "Yu Mincho", serif';
export const PW = 1000, PH = 1320;
const zen = s => String(s).replace(/[0-9]/g, d => String.fromCharCode(d.charCodeAt(0) + 0xFEE0));

const moves = r => [['ヒザスラ', r.slide], ['スー', r.suu], ['ゆりかご', r.cradle]].filter(m => m[1]);
export const moveText = r => moves(r).map(([n, k]) => `${n}${k}回`).join('、');
export function headline(r) {
    if (r.end === 'whistle') return ['味方から', '逃げ切る'];
    const m = moves(r).sort((a, b) => b[1] - a[1]);
    if (r.maxJoin >= 3) return ['味方と並び', 'ゆりかご'];
    if (m.length && r.slide + r.suu + r.cradle >= 3) return ['逃げながら', {ヒザスラ: 'ヒザスラ', スー: '跳んで回る', ゆりかご: 'ゆりかご'}[m[0][0]]];
    if (r.t < 10) return ['味方に', '即捕獲'];
    if (r.t < 20) return ['味方から', '逃走'];
    if (r.t < 35) return ['味方を', '振り払う'];
    if (r.t < 60) return ['味方から', '大逃走'];
    return ['誰にも', '止められず'];
}
export function subhead(r) {
    const top = r.kinds.mascot ? 'マスコット' : r.kinds.gk ? 'キーパー' : r.kinds.boss ? '監督' : '';
    const mv = moveText(r); return [mv ? `10番、${mv}` : r.flung ? `10番、延べ${r.flung}人を振り払う` : '10番、誰も振り払えず', r.end === 'whistle' ? '試合再開まで走り、警告を受ける' : `最後は${top ? top + 'ら' : '仲間'}${r.pile}人の下敷き`];
}
export function article(r) {
    let s = `後半の追加タイムに決勝点を挙げた10番が、祝福に駆け寄った味方から${r.t.toFixed(1)}秒間逃げ続けた。`;
    if (moves(r).length) s += `その間に${moveText(r)}を披露。`;
    if (r.maxJoin) s += `ゆりかごには味方${r.maxJoin}人が並んだ。`;
    if (r.flung) s += `振り払った仲間は延べ${r.flung}人。`;
    if (r.maxCling >= 3 && !r.maxJoin) s += `一時は${r.maxCling}人をしがみつかせたまま走った。`;
    const w = r.hugs * 2 + r.wrong; if (w && moves(r).length < 2) s += `抱きつく相手を間違えた選手も${w}人いた。`;
    s += r.end === 'whistle' ? '試合の再開が遅れ、主審が警告を出した。' : `${r.pile}人が乗ったところで止まった。`;
    return s + '逃げた理由を聞かれると「うれしかったので」と話した。';
}
// 縦書き。はみ出したら次の列（左）へ
function tate(x, text, x0, y0, h, size, gap, font, minX = 0) {
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    let cx = x0, y = y0; const n = Math.floor(h / size); let i = 0;
    const units = text.replace(/\d+(\.\d+)?/g, d => '\u0001' + d + '\u0002').match(/\u0001[^\u0002]+\u0002|[\s\S]/g);
    for (const u of units) {
        const num = u[0] === '\u0001', c = num ? u.slice(1, -1) : u;
        if (i >= n && !'、。」'.includes(c)) { cx -= size + gap; i = 0; if (cx < minX) return; }
        y = y0 + (i + 0.5) * size;
        if (num) { const w = x.measureText(c).width, k = Math.min(1, size * 1.12 / w); x.save(); x.translate(cx, y); x.scale(k, 1); x.fillText(c, 0, 0); x.restore(); }
        else if ('、。'.includes(c)) x.fillText(c, cx + size * 0.6, y - size * 0.6);
        else if ('ー「」（）〜'.includes(c)) { x.save(); x.translate(cx, y); x.rotate(Math.PI / 2); if (c === 'ー') x.scale(1, -1); x.fillText(c, 0, 0); x.restore(); }
        else if ('ッャュョァィゥェォっゃゅょ'.includes(c)) x.fillText(c, cx + size * 0.1, y - size * 0.1);
        else x.fillText(c, cx, y);
        i++;
    }
}
function cover(x, img, a, b, w, h) { const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s; x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, a, b, w, h); }

export function drawPaper(cv, r, big, small) {
    cv.width = PW; cv.height = PH; const x = cv.getContext('2d');
    x.fillStyle = '#f4f0e4'; x.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(120,100,60,.05)' : 'rgba(255,255,255,.3)'; x.fillRect(Math.random() * PW, Math.random() * PH, 3, 2); }
    // 題字
    x.fillStyle = '#d7141a'; x.fillRect(0, 0, 372, 104); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.font = `900 57px ${F}`; x.fillText('翌朝スポーツ', 186, 56, 340);
    const d = new Date(Date.now() + 864e5); x.fillStyle = '#1b1b1b'; x.textAlign = 'left'; x.font = `700 25px ${F}`; x.fillText(`${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）`, 396, 34); x.textAlign = 'right'; x.font = `600 21px ${F}`; x.fillText('web100tsukuru.com/nigero', 980, 34); x.textAlign = 'left';
    x.font = `900 36px ${F}`; x.fillText('追加タイムの決勝点で 1-0', 394, 76, 590);
    x.fillRect(0, 104, PW, 5);
    // 大きな写真
    const Y = 109, HH = 680; x.save(); x.beginPath(); x.rect(0, Y, PW, HH); x.clip(); x.filter = 'contrast(1.12) saturate(1.1)'; cover(x, big, 0, Y, PW, HH); x.filter = 'none';
    let g = x.createLinearGradient(0, Y + HH - 260, 0, Y + HH); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g; x.fillRect(0, Y, PW, HH);
    x.restore();
    // 縦の大見出し（右から）
    const [a, b] = headline(r); const outline = (fn, w1, w2) => { x.lineJoin = 'round'; x.strokeStyle = '#111'; x.lineWidth = w1; fn(true); x.strokeStyle = '#fff'; x.lineWidth = w2; fn(true); fn(false); };
    const col = (t, cx, size, fill) => { const f = s => { x.font = `900 ${size}px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; [...t].forEach((c, i) => { const y = Y + 24 + (i + 0.5) * size * 1.02; if (s) x.strokeText(c, cx, y); else { x.fillStyle = fill; x.fillText(c, cx, y); } }); }; outline(f, size * 0.24, size * 0.13); };
    const sz = Math.min(172, (HH - 40) / b.length / 1.02), sa = Math.min(118, (HH - 40) / a.length / 1.02);
    col(b, PW - 38 - sa - 18 - sz / 2, sz, '#e0101a'); col(a, PW - 30 - sa / 2, sa, '#e0101a');
    // 秒数
    const t = r.score.toLocaleString('ja-JP'); x.font = `900 212px "Arial Black", Impact, ${F}`; const fit = Math.min(1, 590 / (x.measureText(t).width + 118)); x.fillStyle = '#111'; x.fillRect(26, Y + HH - 34 - 212 * fit * 0.76 - 66, 132, 50); x.fillStyle = '#fff'; x.font = `900 36px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('採点', 92, Y + HH - 34 - 212 * fit * 0.76 - 40); const num = s => { x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = `900 ${212 * fit}px "Arial Black", Impact, ${F}`; const y = Y + HH - 34; const w = x.measureText(t).width; if (s) x.strokeText(t, 26, y); else { x.fillStyle = '#ffe31a'; x.fillText(t, 26, y); } x.font = `900 ${108 * Math.max(fit, 0.8)}px ${F}`; if (s) x.strokeText('点', 34 + w, y); else x.fillText('点', 34 + w, y); };
    x.lineJoin = 'round'; x.strokeStyle = '#111'; x.lineWidth = 30; num(true); num(false);
    // 小見出し
    const S = subhead(r); x.fillStyle = '#111'; x.fillRect(0, Y + HH, PW, 92); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 58px ${F}`; x.fillText(S[0], PW / 2, Y + HH + 48, PW - 40);
    x.fillStyle = '#d7141a'; x.font = `900 50px ${F}`; x.fillText(S[1], PW / 2, Y + HH + 134, PW - 40);
    x.fillStyle = '#1b1b1b'; x.fillRect(24, Y + HH + 172, PW - 48, 3);
    // 記事と小さい写真
    const y0 = Y + HH + 192, h = PH - y0 - 24; let left = 34;
    if (small) { const w = 420, ph = h - 40; cover(x, small.img, 28, y0, w, ph); x.strokeStyle = '#111'; x.lineWidth = 3; x.strokeRect(28, y0, w, ph); x.fillStyle = '#1b1b1b'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `700 24px ${F}`; x.fillText(small.text, 28, y0 + ph + 22, w); left = 28 + w + 24; }
    x.fillStyle = '#1b1b1b'; const text = '　' + article(r), fits = (z, gp) => Math.floor((PW - 48 - left) / (z + gp) + 1) * Math.floor(h / z) >= text.length - 6; let size = small ? 27 : 31; while (size > 19 && !fits(size, size * 0.38)) size--; tate(x, text, PW - 48, y0, h, size, size * 0.38, `600 ${size}px ${MF}`, left);
    // 折り目
    g = x.createLinearGradient(0, PH / 2 - 26, 0, PH / 2 + 26); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,.13)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, PH / 2 - 26, PW, 52);
}
// シェアの URL に入れる結果の数。web100 のサーバー（NigeroResult.java）が、この数から同じ見出しの画像を描く。並びと決まりは両方でそろえる
export const shareCode = r => { const n = (v, m) => Math.max(0, Math.min(m, Math.floor(v || 0))), k = r.kinds; return [n(r.score, 99999), n(r.t * 10 + 1e-6, 999), r.end === 'whistle' ? 1 : 0, n(r.pile, 99), n(r.slide, 99), n(r.suu, 99), n(r.cradle, 99), n(r.maxJoin, 99), n(r.flung, 999), k.mascot ? 3 : k.gk ? 2 : k.boss ? 1 : 0].join('-'); };
export const shareText = r => { const mv = moveText(r); return `ゴールを決めたあと、抱きつきにくる味方から${r.t.toFixed(1)}秒${mv ? '逃げながら' + mv + '。' : '逃げた。'}${r.score.toLocaleString('ja-JP')}点。${r.end === 'whistle' ? '最後まで逃げ切った。' : `最後は${r.pile}人に乗られた。`}`; };
