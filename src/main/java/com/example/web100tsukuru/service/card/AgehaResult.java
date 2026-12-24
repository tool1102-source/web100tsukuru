package com.example.web100tsukuru.service.card;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 「アゲハ蝶と火の粉」の結果：/ageha/r/点-1-残った想い（クリア）、/ageha/r/点-0-もちこたえた秒数（とちゅうで終わり） */
public record AgehaResult(int score, boolean clear, int n) implements GameResult {

    private static final int HEARTS = 20;
    private static final Pattern CODE = Pattern.compile("(0|[1-9]\\d{0,4})-([01])-(0|[1-9]\\d?)");

    static Optional<GameResult> parse(String code) {
        Matcher m = CODE.matcher(code);
        if (!m.matches()) {
            return Optional.empty();
        }
        boolean clear = m.group(2).equals("1");
        int n = Integer.parseInt(m.group(3));
        return n > (clear ? HEARTS : 40) ? Optional.empty() : Optional.of(new AgehaResult(Integer.parseInt(m.group(1)), clear, n));
    }

    private String result() {
        return clear ? "クリア" : n + "秒もちこたえた";
    }

    @Override
    public String title() {
        return record() + "「" + result() + "」｜アゲハ蝶と火の粉";
    }

    @Override
    public String description() {
        return (clear ? "残った想い " + n + " / " + HEARTS + "。" : "") + "指で光の盾を動かして、降ってくる火の粉からアゲハ蝶を守るゲーム。ブラウザですぐ遊べます。";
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
        p.left("mid", result(), 66, 424, 660);
        if (clear) {
            p.left("low", "残った想い " + n + " / " + HEARTS, 66, 496, 660);
        }
    }
}
