package com.example.web100tsukuru.service.card;

import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Random;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 「縁起がききすぎるおせち」の1回分の結果：/osechi/r/点-言葉の番号と数-重箱の中身。
 * 中身は、点の大きい順に「具の字（KINDS の順に A〜M）＋個数」、金になった物があれば X と数、育つ具（海老・ぶり・くわい）は Y と大きさ。数は36進。
 * 言葉と具の並びは、ゲーム（static/js/osechi/words.js の VERDICT・code、core.js の KIND・RISE・FETE）と同じにしておく。
 * 画像は、その中身のとおりに具の切り抜き（sprites.png）を重箱に並べて描く。同じ URL なら、いつも同じ並びになる。
 */
public record OsechiResult(int score, char say, int n, List<Food> foods) implements GameResult {

    /** 具1種類：KINDS の番号、個数、金の数、大きさ（海老は歳、ぶりは出世の段、くわいは芽のセンチ） */
    record Food(int kind, int count, int gold, int best) {
    }

    private record Kind(String name, String luck) {
    }

    private static final List<Kind> KINDS = List.of(new Kind("数の子", "子孫繁栄"), new Kind("海老", "不老長寿"), new Kind("栗きんとん", "金運上昇"), new Kind("黒豆", "まめに働く"), new Kind("ぶり", "立身出世"), new Kind("紅白なます", "水引で結ぶ"), new Kind("れんこん", "見通し良好"),
            new Kind("昆布巻", "よろこぶ"), new Kind("紅白かまぼこ", "初日の出"), new Kind("くわい", "芽が出る"), new Kind("たたきごぼう", "地に根を張る"), new Kind("伊達巻", "学問成就"), new Kind("鯛", "めでたい"));
    private static final int EBI = 1, KINTON = 2, BURI = 4, KUWAI = 9, DATEMAKI = 11, TAI = 12;
    private static final String[] RISE = {"ワカシ", "イナダ", "ワラサ", "ブリ"};
    private static final double[] RISE_SIZE = {1, 1.55, 2.25, 3.1};
    private static final String[] FETE = {"還暦", "古希", "喜寿", "傘寿", "米寿", "卒寿", "白寿", "百寿", "茶寿", "皇寿"};
    /** 言葉。a から順に並ぶ。% の所に数（n だけは祝いの名前）が入る */
    private static final List<String> SAY = List.of("縁起に、ほとんど逃げられました。", "縁起が、ひとつも残りませんでした。", "縁起は、ほとんど机の上です。", "ほとんど、金になりました。", "半分くらい、金になりました。", "子孫が、%本に増えました。", "出世して、金になりました。", "ぶりが、場所をとりすぎです。",
            "ワカシが、ブリまで出世しました。", "鯛が、金になりました。", "どれも、固く結ばれています。", "縁起を、%個かつぎました。", "めでたすぎて、ふたが閉まりません。", "海老が、%を迎えました。", "芽が、出すぎました。", "めでたさが、二重になりました。", "めでたい、としか言えません。", "見通しが、よすぎます。", "豆が、よく働きました。",
            "よろこびすぎて、落ち着きません。", "初日が、%回のぼりました。", "学問が、広がりすぎました。", "だいたい、めでたく収まりました。");

    private static final Pattern CODE = Pattern.compile("(0|[1-9]\\d{0,5})-([a-w])(0|[1-9]\\d{0,2})?-(0|(?:[A-M][0-9a-z]{1,2}(?:X[0-9a-z]{1,2})?(?:Y[0-9a-z]{1,2})?){1,13})");
    private static final Pattern FOOD = Pattern.compile("([A-M])([0-9a-z]{1,2})(?:X([0-9a-z]{1,2}))?(?:Y([0-9a-z]{1,2}))?");

    static Optional<GameResult> parse(String code) {
        Matcher m = CODE.matcher(code);
        if (!m.matches()) {
            return Optional.empty();
        }
        char say = m.group(2).charAt(0);
        int n = m.group(3) == null ? 0 : Integer.parseInt(m.group(3));
        if (SAY.get(say - 'a').contains("%") != (m.group(3) != null) || say == 'n' && n >= FETE.length) {
            return Optional.empty();
        }
        List<Food> foods = new ArrayList<>();
        boolean[] seen = new boolean[KINDS.size()];
        Matcher f = FOOD.matcher(m.group(4));
        while (f.find()) {
            int kind = f.group(1).charAt(0) - 'A', count = number(f.group(2)), gold = number(f.group(3)), best = number(f.group(4));
            boolean grows = kind == EBI || kind == BURI || kind == KUWAI;
            if (seen[kind] || count < 1 || count > 400 || gold > count || !grows && best > 0 || kind == EBI && (best < 60 || best > 300) || kind == BURI && best > 3 || kind == KUWAI && best > 60) {
                return Optional.empty();
            }
            seen[kind] = true;
            foods.add(new Food(kind, count, gold, best));
        }
        return Optional.of(new OsechiResult(Integer.parseInt(m.group(1)), say, n, List.copyOf(foods)));
    }

    private static int number(String base36) {
        return base36 == null ? 0 : Integer.parseInt(base36, 36);
    }

    String text() {
        return SAY.get(say - 'a').replace("%", say == 'n' ? FETE[n] : String.valueOf(n));
    }

    private static String note(Food f) {
        return f.kind() == EBI ? "最高齢 " + f.best() + "歳" : f.kind() == BURI ? RISE[f.best()] + "まで出世" : f.kind() == KUWAI ? "芽が " + f.best() + "センチ"
                : f.gold() * 2 > f.count() ? "金になった" : f.gold() > 1 ? "うち金 " + f.gold() : KINDS.get(f.kind()).luck();
    }

    @Override
    public String title() {
        return "縁起 " + record() + "「" + text() + "」｜縁起がききすぎるおせち";
    }

    @Override
    public String description() {
        return "重箱のふたを開け閉めして、おせちを詰めるゲーム。数の子は増え、海老は年をとり、ぶりは出世します。ブラウザですぐ遊べます。";
    }

    @Override
    public String record() {
        return GameResult.comma(score);
    }

    @Override
    public long rival() {
        return score;
    }

    // ---------------- 画像。重箱のまん中（CX, CY）と、内のりの半分（IN）は土台の絵（tools/cards.mjs の base）と同じ
    private static final int CX = 872, CY = 315, IN = 255, EDGE = 12;

    private record Sprite(int kind, boolean gold, int best, int x, int y, int w, int h) {
    }

    private record Piece(Sprite sprite, double scale, double order) {
    }

    private static List<Sprite> sprites;

    private static synchronized List<Sprite> sprites(CardPainter p) {
        if (sprites == null) {
            List<Sprite> all = new ArrayList<>();
            for (String l : p.lines("sprites.txt")) {
                String[] v = l.split(" ");
                all.add(new Sprite(v[0].charAt(0) - 'A', v[1].equals("1"), Integer.parseInt(v[2]), Integer.parseInt(v[3]), Integer.parseInt(v[4]), Integer.parseInt(v[5]), Integer.parseInt(v[6])));
            }
            sprites = all;
        }
        return sprites;
    }

    /** その具の切り抜きを1枚選ぶ。育つ具は、大きさがいちばん近い物を */
    private static Piece piece(List<Sprite> all, int kind, boolean gold, int size, Random r) {
        List<Sprite> c = all.stream().filter(s -> s.kind() == kind && s.gold() == gold).toList();
        if (c.isEmpty()) {
            c = all.stream().filter(s -> s.kind() == kind).toList();
        }
        Sprite s = c.get(r.nextInt(c.size()));
        double scale = 1, big = kind == TAI || kind == DATEMAKI ? 0.45 : 0;
        if (kind == BURI || kind == KUWAI) {
            int near = c.stream().mapToInt(q -> Math.abs(q.best() - size)).min().orElse(0);
            s = c.stream().filter(q -> Math.abs(q.best() - size) == near).findFirst().orElse(s);
            scale = kind == BURI ? RISE_SIZE[size] / RISE_SIZE[s.best()] : 1;
            big = kind == BURI ? size * 0.17 : 0.3;
        } else if (kind == EBI) {
            big = 0.3;
        }
        return new Piece(s, scale, r.nextDouble() + big); // 大きい物ほど上に来やすい
    }

    private void fill(CardPainter p) {
        Random r = new Random(hashCode());
        List<Sprite> all = sprites(p);
        List<Piece> pieces = new ArrayList<>();
        for (Food f : foods) {
            for (int i = 0; i < f.count(); i++) {
                int size = i == 0 ? f.best() : f.kind() == BURI || f.kind() == KUWAI ? (int) (f.best() * r.nextDouble()) : f.best();
                pieces.add(piece(all, f.kind(), i < f.gold(), size, r));
            }
        }
        pieces.sort(java.util.Comparator.comparingDouble(Piece::order));
        BufferedImage sheet = p.image("sprites.png");
        List<double[]> put = new ArrayList<>();
        for (Piece q : pieces) {
            Sprite s = q.sprite();
            double w = s.w() * q.scale() / 2 - EDGE, h = s.h() * q.scale() / 2 - EDGE, best = -1, bx = 0, by = 0, ba = 0;
            for (int i = 0; i < 14; i++) { // 空いている所を探す。箱からはみ出す向きは選ばない
                double a = r.nextDouble() * Math.PI * 2, ex = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)), ey = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
                double over = Math.max(0, Math.max(ex, ey) - IN), x = (r.nextDouble() * 2 - 1) * Math.max(0, IN - ex), y = (r.nextDouble() * 2 - 1) * Math.max(0, IN - ey), room = 400;
                for (double[] o : put) {
                    room = Math.min(room, Math.hypot(o[0] - x, o[1] - y) * (o[2] == s.kind() ? 0.6 : 1));
                }
                if (room + 1 - over * 9 > best || i == 0) {
                    best = room + 1 - over * 9;
                    bx = x;
                    by = y;
                    ba = a;
                }
            }
            put.add(new double[]{bx, by, s.kind()});
            p.turned(sheet, s.x(), s.y(), s.w(), s.h(), CX + bx, CY + by, ba, q.scale());
        }
    }

    @Override
    public void draw(CardPainter p) {
        p.base("base.jpg");
        fill(p);
        String[] line = text().split("(?<=、)", 2);
        p.left("s", line[0], 54, 176, 505);
        p.left("s", line[1], 54, 242, 505);
        p.left("k", "縁起", 56, 352, 100);
        p.left("n", record(), 132, 340, 420);
        int y = 436;
        for (Food f : foods.subList(0, Math.min(3, foods.size()))) {
            p.left("r", KINDS.get(f.kind()).name(), 56, y, 190);
            p.right("r", String.valueOf(f.count()), 312, y, 60);
            p.left("l", note(f), 338, y + 1, 220);
            y += 56;
        }
    }
}
