package com.example.web100tsukuru.service.card;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 「カチカチ！アメリカンクラッカー」の結果：/clacker/r/点-上下カンカンの最高。ランクと称号は static/js/clacker.js と同じ決まりで、点から決める */
public record ClackerResult(int score, int alt) implements GameResult {

    private static final Pattern CODE = Pattern.compile("(0|[1-9]\\d{0,6})-(0|[1-9]\\d{0,3})");
    private static final int[] FROM = {20000, 5000, 1500, 500, 100, 0};
    private static final String[] TITLES = {"伝説の名人", "町内チャンピオン", "クラッカー番長", "昭和の小学生", "カチカチ見習い", "ぶらぶら"};

    static Optional<GameResult> parse(String code) {
        Matcher m = CODE.matcher(code);
        return m.matches() ? Optional.of(new ClackerResult(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)))) : Optional.empty();
    }

    String rank() {
        return score >= 10000 ? "S" : score >= 5000 ? "A" : score >= 1500 ? "B" : score >= 500 ? "C" : "D";
    }

    String nickname() {
        int i = 0;
        while (score < FROM[i]) {
            i++;
        }
        return TITLES[i];
    }

    @Override
    public String title() {
        return record() + "・ランク" + rank() + "「" + nickname() + "」｜カチカチ！アメリカンクラッカー";
    }

    @Override
    public String description() {
        return "上下カンカン" + GameResult.comma(alt) + "連続。指で手を持って上下にふり、玉を鳴らすゲーム。ブラウザですぐ遊べます。";
    }

    @Override
    public String record() {
        return GameResult.comma(score) + "点";
    }

    @Override
    public long rival() {
        return score;
    }

    @Override
    public void draw(CardPainter p) {
        p.base("base.jpg");
        p.left("big", record(), 62, 292, 660);
        p.left("mid", "ランク" + rank() + "・" + nickname(), 66, 424, 660);
        p.left("low", "上下カンカン " + GameResult.comma(alt) + "連続", 66, 496, 660);
    }
}
