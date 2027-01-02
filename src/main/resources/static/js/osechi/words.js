// No.011「縁起がききすぎるおせち」。試作 C:\Claude\osechi-action の words.js を tools/to-web100.js で写したもの
// できあがりの言葉：中身の数から、いちばん目立つことを1つだけ言う。シェアの URL には、言葉の番号（VERDICT の字）と数だけを入れる
import {KIND, RISE, FETE} from './core.js?v=2b24e08acc';
const kan = n => n.toLocaleString('ja-JP');
// 番号と言葉。web100 の OsechiResult.java と同じ並びにしておく（% の所に数が入る）
export const VERDICT = {a: '縁起に、ほとんど逃げられました。', b: '縁起が、ひとつも残りませんでした。', c: '縁起は、ほとんど机の上です。', d: 'ほとんど、金になりました。', e: '半分くらい、金になりました。', f: '子孫が、%本に増えました。', g: '出世して、金になりました。', h: 'ぶりが、場所をとりすぎです。', i: 'ワカシが、ブリまで出世しました。', j: '鯛が、金になりました。', k: 'どれも、固く結ばれています。', l: '縁起を、%個かつぎました。', m: 'めでたすぎて、ふたが閉まりません。', n: '海老が、%を迎えました。', o: '芽が、出すぎました。', p: 'めでたさが、二重になりました。', q: 'めでたい、としか言えません。', r: '見通しが、よすぎます。', s: '豆が、よく働きました。', t: 'よろこびすぎて、落ち着きません。', u: '初日が、%回のぼりました。', v: '学問が、広がりすぎました。', w: 'だいたい、めでたく収まりました。'};
const out = (v, n = 0) => ({v, n, text: VERDICT[v].replace('%', v === 'n' ? FETE[n][1] : n)});
export function verdict(r) {
    const q = k => r.list.find(x => x.k === k) || {n: 0, best: 0, gold: 0}, c = [], say = (w, v, n) => { if (w > 0) c.push([w, v, n]); }, age = q('ebi').best, fete = FETE.findLastIndex(f => f[0] <= age && f[0] > 70), g = r.gold / Math.max(1, r.n), last = q('buri').best === 3;
    if (r.n < 10) return out(r.n ? 'a' : 'b');
    say(r.lost > r.n * 1.15 ? 1.1 + r.lost / r.n * 0.4 : 0, 'c'); say(g > 0.42 && r.gold > 20 ? 0.9 + g : 0, g > 0.75 ? 'd' : 'e'); say(q('kazunoko').n > 40 ? q('kazunoko').n / 52 : 0, 'f', q('kazunoko').n);
    say(q('buri').gold && q('buri').n === 1 && last ? 1.2 : 0, 'g'); say(last ? 0.95 + (q('buri').n > 1 ? 0.25 : 0) : 0, q('buri').n > 1 ? 'h' : 'i'); say(q('tai').gold ? 1.2 : 0, 'j'); say(r.tied > 13 ? 0.5 + r.tied / 24 : 0, 'k'); say(r.list.length > 11 ? r.list.length / 10.2 : 0, 'l', r.list.length); say(r.gap > 0.16 ? 1.1 + r.gap : 0, 'm'); say(fete >= 0 ? 0.75 + (age - 70) / 75 + q('ebi').n * 0.06 : 0, 'n', fete); say(q('kuwai').best > 1.1 ? q('kuwai').best * 0.95 : 0, 'o');
    say(q('tai').n > 1 ? 1.35 : q('tai').n ? 0.72 : 0, q('tai').n > 1 ? 'p' : 'q'); say(q('renkon').n > 2 ? 0.5 + q('renkon').n * 0.24 : 0, 'r'); say(q('mame').n > 15 ? q('mame').n / 20 : 0, 's'); say(q('konbu').n > 4 ? q('konbu').n / 5 : 0, 't'); say(r.suns > 5 ? r.suns / 6 : 0, 'u', r.suns); say(q('datemaki').n > 2 ? 1.15 : 0, 'v');
    if (!c.length) return out('w'); c.sort((a, b) => b[0] - a[0]); const top = c.filter(x => x[0] > c[0][0] * 0.84), t = top[r.score % top.length]; return out(t[1], t[2]); // 同じくらい目立つことが並んだら、点の端数で選ぶ
}
const size = q => q.k === 'kuwai' ? Math.round(q.best * 9) : q.best; // 海老＝歳、ぶり＝出世の段、くわい＝芽のセンチ
export function rows(r, n = 4) { return r.list.slice(0, n).map(q => ({name: KIND[q.k].name, n: q.n, note: q.k === 'ebi' ? `最高齢 ${q.best}歳` : q.k === 'buri' ? `${RISE[q.best].name}まで出世` : q.k === 'kuwai' ? `芽が ${size(q)}センチ` : q.gold > q.n / 2 && q.k !== 'kinton' ? '金になった' : q.gold > 1 && q.k !== 'kinton' ? `うち金 ${q.gold}` : KIND[q.k].luck})); }
// シェアの URL に入れる中身：点-言葉と数-具（KIND の順に A〜M、個数、金なら X と数、育った具は Y と大きさ。数は36進）
export const code = (r, v) => `${r.score}-${v.v}${v.n || (v.v === 'n' ? 0 : '')}-${r.list.map(q => 'ABCDEFGHIJKLM'[Object.keys(KIND).indexOf(q.k)] + q.n.toString(36) + (q.gold && q.k !== 'kinton' ? 'X' + q.gold.toString(36) : '') + (size(q) ? 'Y' + size(q).toString(36) : '')).join('') || '0'}`;
export {kan};
