/**
 * ゲーム（No.005〜008）に共通の、シェアと「遊ばれた数」の部品。ゲームの js より先に読む：<script src="/js/play.js" data-site="mahjong"></script>
 * 試作（C:\Claude\〇〇）には無いので、ゲームの側は window.WEB100 が無くても動くように書く。
 * サーバーに知らせるのは「開いた」「遊んだ」などの合図だけ。だれが、何点だったかは送らない。
 */
(() => {
    'use strict';
    const site = document.currentScript.dataset.site, q = new URLSearchParams(location.search);
    const quiet = ['test', 'tier', 'seed', 'fresh', 'date'].some(k => q.has(k)); // 確かめ用に開いたときは数えない
    const main = document.querySelector('main[data-rival]'), rival = main ? Number(main.dataset.rival) || 0 : 0, key = 'web100-played-' + site;
    const n = v => v.toLocaleString('ja-JP');
    const tell = event => {
        if (quiet) return;
        try { navigator.sendBeacon('/count', new URLSearchParams({site, event})); } catch (e) { /* 数えられなくても遊べる */ }
        if (event !== 'start') return;
        try { if (!localStorage.getItem(key)) { localStorage.setItem(key, '1'); tell('first'); } } catch (e) { /* なにもしない */ }
    };
    window.WEB100 = {
        /** シェアから来たとき：相手の数（比べないゲームは 0）と、その言い方 */
        rival, record: main ? main.dataset.record : '',
        tell,
        /** 結果の画像が出る URL */
        url: code => location.origin + '/' + site + '/r/' + code,
        /** 終わったときの、相手との勝ち負け。シェアから来ていなければ空 */
        versus: (mine, unit = '点') => !rival ? '' : mine > rival ? `相手の ${n(rival)}${unit}に勝ちました` : mine === rival ? `相手と同じ ${n(rival)}${unit}です` : `相手の ${n(rival)}${unit}まで あと ${n(rival - mine)}${unit}`
    };
    tell('open');
    if (main) tell('card');
})();
