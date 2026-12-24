package com.example.web100tsukuru.service.card;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 「ツキまくり麻雀」の結果：/mahjong/r/連荘-最高打点-名前の番号-翻-符。名前の番号は static/js/mahjong.js の SHARE_LABELS と同じ並び（0 は満貫より下で、翻と符を書く） */
public record MahjongResult(int streak, int best, int label, int han, int fu) implements GameResult {

    private static final String[] LABELS = {"", "満貫", "跳満", "倍満", "三倍満", "数え役満", "役満", "ダブル役満", "トリプル役満", "四倍役満", "五倍役満", "六倍役満"};
    private static final Pattern CODE = Pattern.compile("(0|[1-9]\\d{0,3})-(0|[1-9]\\d{0,6})-(\\d|1[01])-(0|[1-9]\\d?)-(0|[1-9]\\d{0,2})");

    static Optional<GameResult> parse(String code) {
        Matcher m = CODE.matcher(code);
        if (!m.matches()) {
            return Optional.empty();
        }
        return Optional.of(new MahjongResult(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)), Integer.parseInt(m.group(4)), Integer.parseInt(m.group(5))));
    }

    private String hand() {
        return label > 0 ? LABELS[label] : han + "翻" + fu + "符";
    }

    @Override
    public String title() {
        return record() + (best > 0 ? "・最高打点 " + GameResult.comma(best) + "点（" + hand() + "）" : "") + "｜ツキまくり麻雀";
    }

    @Override
    public String description() {
        return "配牌がいつも最高で、ずっと親のまま。流局するまで何連荘できるかに挑む麻雀。ブラウザですぐ遊べます。";
    }

    @Override
    public String record() {
        return GameResult.comma(streak) + "連荘";
    }

    @Override
    public long rival() {
        return streak;
    }

    @Override
    public void draw(CardPainter p) {
        p.base("base.jpg");
        p.left("big", record(), 62, 292, 580);
        if (best > 0) {
            p.left("mid", "最高打点 " + GameResult.comma(best) + "点", 66, 430, 600);
            p.left("low", hand(), 66, 502, 600);
        } else {
            p.left("mid", "上がりなし", 66, 430, 600);
        }
    }
}
