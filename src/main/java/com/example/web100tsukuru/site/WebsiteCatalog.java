package com.example.web100tsukuru.site;

import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * トップページに並べる「作ったwebサイト一覧」。
 * 新しいサイトを作ったら、ここに1件足すだけでトップページ・100マス・進み具合に反映される。
 * サムネイルは static/img/sites/ に 1200×750 くらいの画像を置く。
 */
@Component
public class WebsiteCatalog {

    /** 目標の数 */
    public static final int GOAL = 100;

    private static final List<Website> WEBSITES = List.of(
            new Website(1, "ConverterTools",
                    "JSON・CSV・Excel・日付・PDF・文字列の変換が、ブラウザだけで済むツール集。データはサーバーに送りません。",
                    "/tools/", "2025年11月",
                    List.of("変換ツール", "ブラウザで完結"), "/img/sites/001.jpg"),
            new Website(2, "フィクションブログ",
                    "「やってみた」風の架空の体験談を、だれでも投稿して読めるブログ。",
                    "/fiction", "2025年11月",
                    List.of("投稿型ブログ", "読みもの"), "/img/sites/002.jpg"),
            new Website(3, "ちいさな投票所",
                    "だれかの小さな選択を、みんなの投票で決める投票所。投票券は何枚でも使えて、1位にならなかった候補への投票券はすべて返却。主催者は1位の結果どおりに実行して報告する。",
                    "/vote", "2026年11月",
                    List.of("投票", "アカウント制"), "/img/sites/003.jpg"),
            new Website(4, "らくがきオークション",
                    "描いた絵を競りに出し、ゲームの中のコインで競り落とすゲーム。毎日入れ替わる8人の収集家と流行の色を読んで、描いて、買って、また売る。",
                    "/auction", "2026年11月",
                    List.of("ゲーム", "お絵かき"), "/img/sites/004.jpg"),
            new Website(5, "カチカチ！アメリカンクラッカー",
                    "指で手を持って上下にふり、アメリカンクラッカーを鳴らすミニゲーム。手の上と下で交互に鳴らすほど点が大きくなる。玉が手に3回当たったらおしまい。",
                    "/clacker", "2026年11月",
                    List.of("ゲーム", "ミニゲーム"), "/img/sites/005.jpg"),
            new Website(6, "アゲハ蝶と火の粉",
                    "指で光の盾を動かして、降ってくる火の粉からアゲハ蝶を守るミニゲーム。盾は受けるたびに焦げて欠けていく。40秒守りきると、残った想いがハートの隅に収まってクリア。",
                    "/ageha", "2026年11月",
                    List.of("ゲーム", "ミニゲーム"), "/img/sites/006.jpg"),
            new Website(7, "ツキまくり麻雀",
                    "配牌がいつも最高の、ものすごく運のいい麻雀。ずっと親のまま、流局するまで何連荘できるかに挑む。役満でゾーンに入り、八連荘や六倍役満まで出る。",
                    "/mahjong", "2026年12月",
                    List.of("ゲーム", "麻雀"), "/img/sites/007.jpg"),
            new Website(8, "配牌ガチャ",
                    "麻雀の配牌を、ひたすら引くだけのガチャ。配り方は本物と同じなので、天和は33万局に1回くらいしか出ない。天井なし。",
                    "/haipai", "2026年12月",
                    List.of("ゲーム", "麻雀"), "/img/sites/008.jpg"),
            new Website(9, "ゴールを決めたら逃げろ",
                    "ゴールを決めたあと、抱きつきにくる仲間を振り払って走り回るゲーム。逃げながらヒザスラ、スー、ゆりかごを決めると高得点。最後は全員に乗られて、翌朝の新聞に載る。",
                    "/nigero", "2026年12月",
                    List.of("ゲーム", "サッカー"), "/img/sites/009.jpg"),
            new Website(10, "無限凧揚げ",
                    "押すと糸を引き、はなすと凧が首をふる凧揚げのゲーム。カラスや旅客機をよけながら、富士山も月もこえて、宇宙の果ての先まで上がる。上限はなし。",
                    "/tako", "2027年1月",
                    List.of("ゲーム", "お正月"), "/img/sites/010.jpg"),
            new Website(11, "縁起がききすぎるおせち",
                    "重箱のふたを開け閉めして、おせちを詰めるゲーム。数の子は増え、海老は年をとり、ぶりは出世して、箱の中で暴れる。年が明けたとき、残っていた物がおせちになる。",
                    "/osechi", "2027年1月",
                    List.of("ゲーム", "お正月"), "/img/sites/011.jpg")
    );

    /** 100マスの1マス分 */
    public record Tile(int number, Website site, boolean next) {
        public String label() {
            return String.format("%03d", number);
        }
    }

    /** 新しい順 */
    public List<Website> newestFirst() {
        return WEBSITES.stream().sorted(Comparator.comparingInt(Website::number).reversed()).toList();
    }

    /** 1〜100 のマス。作ったサイトはリンク付き、次に作る番号には印を付ける */
    public List<Tile> tiles() {
        Map<Integer, Website> byNumber = WEBSITES.stream().collect(Collectors.toMap(Website::number, Function.identity()));
        int next = IntStream.rangeClosed(1, GOAL).filter(n -> !byNumber.containsKey(n)).findFirst().orElse(-1);
        return IntStream.rangeClosed(1, GOAL).mapToObj(n -> new Tile(n, byNumber.get(n), n == next)).toList();
    }

    public int count() {
        return WEBSITES.size();
    }

    public int goal() {
        return GOAL;
    }

    public int remaining() {
        return Math.max(0, GOAL - count());
    }

    /** 画面に出す数（例: "002"） */
    public String countLabel() {
        return String.format("%03d", count());
    }

    /** 進み具合（0〜100 の %） */
    public int progressPercent() {
        return Math.min(100, count() * 100 / GOAL);
    }
}
