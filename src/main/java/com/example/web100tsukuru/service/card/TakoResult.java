package com.example.web100tsukuru.service.card;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 「無限凧揚げ」の1回分の結果：/tako/r/高さ-終わり方。
 * 高さは画面の目盛りの1万倍（目盛りが5進むと、高さは10倍）。終わり方は ENDS の番号。
 * 高さの言い方・目印・終わり方の並びは、ゲーム（static/js/tako/core.js の say・MARK・WHY・KIND）と同じにしておく。
 */
public record TakoResult(int n, int why) implements GameResult {

    private static final Pattern CODE = Pattern.compile("(0|[1-9]\\d{0,6})-(\\d|1[0-2])");
    private static final double LIGHT_YEAR = 9.4607e15;
    private static final String[] UNITS = {"", "万", "億", "兆", "京", "垓", "秭", "穣", "溝", "澗", "正", "載", "極", "恒河沙", "阿僧祇", "那由他", "不可思議", "無量大数"};

    /** 終わり方：画像の土台の名前（base-〇〇-〇.jpg）と、ひとことと、その物が出てくる辺りの背景（糸が切れた・落ちたは、どの背景でも土台がある） */
    private record End(String name, String text, int home) {
        End(String name, String text) {
            this(name, text, -1);
        }
    }

    private static final List<End> ENDS = List.of(new End("snap", "糸が、切れました。"), new End("fall", "凧が、落ちました。"), new End("karasu", "カラスに、つつかれました。", 0), new End("tako", "よその凧と、からまりました。", 0),
            new End("tonbi", "トンビに、持っていかれました。", 0), new End("jet", "旅客機に、引っかかりました。", 1), new End("ryusei", "流れ星に、当たりました。", 2), new End("eisei", "人工衛星に、引っかかりました。", 2), new End("hito", "宇宙飛行士に、つかまりました。", 2),
            new End("iwa", "小惑星に、ぶつかりました。", 3), new End("suisei", "ほうき星に、さらわれました。", 3), new End("ana", "ブラックホールに、吸いこまれました。", 4), new End("ufo", "UFOに、さらわれました。", 4));

    private record Mark(String name, double y) {
    }

    private static Mark mark(String name, double meters) {
        return new Mark(name, Math.log10(meters / 15) / 0.2);
    }

    private static final List<Mark> MARKS = List.of(mark("東京タワー", 333), mark("東京スカイツリー", 634), mark("富士山", 3776), mark("凧の世界記録", 4879.54), mark("エベレスト", 8849), mark("宇宙の入口", 1e5), mark("国際宇宙ステーション", 4e5),
            mark("気象衛星ひまわり", 3.58e7), mark("月", 3.844e8), mark("火星", 5.46e10), mark("太陽", 1.496e11), mark("木星", 5.885e11), mark("土星", 1.2055e12), mark("海王星", 4.319e12), mark("ボイジャー1号", 2.6e13),
            mark("いちばん近い、よその星", 4.2 * LIGHT_YEAR), mark("天の川の外", 1e5 * LIGHT_YEAR), mark("アンドロメダ銀河", 2.5e6 * LIGHT_YEAR), mark("宇宙の、見える果て", 4.65e10 * LIGHT_YEAR));
    private static final double EDGE = MARKS.get(MARKS.size() - 1).y();

    static Optional<GameResult> parse(String code) {
        Matcher m = CODE.matcher(code);
        return m.matches() ? Optional.of(new TakoResult(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)))) : Optional.empty();
    }

    private double y() {
        return n / 1e4;
    }

    private static String number(double v, int digits) {
        double k = Math.pow(10, digits);
        return new DecimalFormat("#,##0.##", DecimalFormatSymbols.getInstance(Locale.JAPAN)).format(Math.floor(v * k + 0.5) / k);
    }

    private static String short3(double v) {
        return number(v, v >= 100 ? 0 : v >= 10 ? 1 : 2);
    }

    /** 高さの言い方：[数字, 単位] */
    String[] height() {
        double h = 15 * Math.pow(10, 0.2 * y());
        if (h < 1e4) {
            return new String[]{number(h, 0), "m"};
        }
        if (h < 1e7) {
            return new String[]{short3(h / 1e3), "km"};
        }
        if (h < 1e11) {
            return new String[]{short3(h / 1e7), "万km"};
        }
        if (h < 0.1 * LIGHT_YEAR) {
            return new String[]{short3(h / 1e11), "億km"};
        }
        double l = h / LIGHT_YEAR;
        for (String u : UNITS) {
            if (l < 1e4) {
                return new String[]{short3(l), u + "光年"};
            }
            l /= 1e4;
        }
        return new String[]{short3(l * 1e4), UNITS[UNITS.length - 1] + "光年"};
    }

    /** 最後にこえた目印。まだ何もこえていなければ null */
    private String passed() {
        String name = null;
        for (Mark m : MARKS) {
            if (m.y() <= y()) {
                name = m.name();
            }
        }
        return name;
    }

    String text() {
        String p = passed();
        return (p == null ? "" : p + "をこえて、") + ENDS.get(why).text();
    }

    /** 背景：6 町のそば（東京タワーより下）、0 町の空、1 高い空、2 地球のそば、3 惑星のあたり、4 銀河、5 果ての先 */
    int zone() {
        double y = y();
        return y > EDGE + 0.6 ? 5 : y >= 84 ? 4 : y >= 36 ? 3 : y >= 18.5 ? 2 : y >= 11 ? 1 : y >= 6.7 ? 0 : 6;
    }

    @Override
    public String title() {
        return record() + "「" + text() + "」｜無限凧揚げ";
    }

    @Override
    public String description() {
        return "押すと糸を引き、はなすと凧が首をふるゲーム。上限はありません。ブラウザですぐ遊べます。";
    }

    @Override
    public String record() {
        return String.join("", height());
    }

    @Override
    public long rival() {
        return n;
    }

    @Override
    public void draw(CardPainter p) {
        String[] h = height();
        String c = zone() == 5 ? "k" : "w"; // 果ての先は白い紙なので、黒い字
        End end = ENDS.get(why);
        int z = zone();
        if (z != 5 && end.home() >= 0 && !(z == 6 && (why == 2 || why == 3))) {
            z = end.home(); // カラスとよその凧だけは、町のそばの土台もある
        }
        p.base("base-" + end.name() + "-" + z + ".jpg");
        double w = Math.min(560, p.width("n" + c, h[0]));
        p.left("n" + c, h[0], 56, 262, 560);
        p.left("u" + c, h[1], 56 + w + 14, 292, 690 - w - 14);
        String passed = passed();
        if (passed != null) {
            p.left("t" + c, passed + "をこえて、", 60, 400, 640);
        }
        p.left("t" + c, ENDS.get(why).text(), 60, passed == null ? 400 : 462, 640);
    }
}
