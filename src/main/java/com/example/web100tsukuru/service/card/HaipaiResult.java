package com.example.web100tsukuru.service.card;

import java.awt.image.BufferedImage;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 「配牌ガチャ」で引いた手：/haipai/r/形-通算の局数-14枚の牌、その年の初めての1局なら最後に -2027。
 * 牌は1枚1文字（TILES の並び：萬子1〜9、筒子1〜9、索子1〜9、東南西北白發中、赤い5の萬・筒・索）。前の13枚は理牌した順、最後が14枚目。
 * 形は引いた端末が決めたものをそのまま受け取る（同じ種類が5枚あるなど、ありえない手だけを断る）。
 */
public record HaipaiResult(int kind, int no, String tiles, int year) implements GameResult {

    static final String TILES = "0123456789abcdefghijklmnopqrstuvwxyzA";
    private static final String KINDS = "0123456789ab";
    private static final String[] NAMES = {"聴牌", "一向聴", "二向聴", "三向聴", "四向聴", "五向聴", "六向聴", "天和", "十三不塔", "十四不塔", "七星無靠", "九種九牌"};
    private static final String[] ODDS = {"約1,450局に1回。", "約43局に1回。", "約5局に1回。", "", "", "", "約660局に1回のひどい配牌。", "約33万局に1回。", "約1万800局に1回。", "約20万局に1回。", "約7,330万局に1回。", "約310局に1回。"};
    private static final Pattern CODE = Pattern.compile("([0-9ab])-([1-9]\\d{0,7})-([0-9a-zA]{14})(?:-(20\\d\\d))?");

    static Optional<GameResult> parse(String code) {
        Matcher m = CODE.matcher(code);
        if (!m.matches()) {
            return Optional.empty();
        }
        int[] used = new int[37];
        for (char c : m.group(3).toCharArray()) {
            used[TILES.indexOf(c)]++;
        }
        for (int i = 0; i < 37; i++) {
            int red = i == 4 ? used[34] : i == 13 ? used[35] : i == 22 ? used[36] : 0;
            if (used[i] + red > (i < 34 ? 4 : 1)) {
                return Optional.empty();
            }
        }
        return Optional.of(new HaipaiResult(KINDS.indexOf(m.group(1)), Integer.parseInt(m.group(2)), m.group(3), m.group(4) == null ? 0 : Integer.parseInt(m.group(4))));
    }

    @Override
    public String title() {
        return (year > 0 ? year + "年の初配牌は" : "通算" + GameResult.comma(no) + "局目の配牌は") + "「" + NAMES[kind] + "」｜配牌ガチャ";
    }

    @Override
    public String description() {
        return ODDS[kind] + "配り方は本物の麻雀と同じ。ブラウザですぐ引けます。";
    }

    @Override
    public String record() {
        return NAMES[kind];
    }

    @Override
    public long rival() {
        return 0;
    }

    @Override
    public void draw(CardPainter p) {
        p.base("base-" + KINDS.charAt(kind) + ".jpg");
        if (year > 0) {
            p.center("big", year + "年の初配牌", 548, 56, 500);
        } else {
            p.center("mid", "通算" + GameResult.comma(no) + "局目", 548, 52, 460);
        }
        BufferedImage sheet = p.image("tiles.png");
        for (int i = 0; i < 14; i++) {
            p.part(sheet, 78 * TILES.indexOf(tiles.charAt(i)), 0, 78, 116, 59 + 76 * i + (i == 13 ? 18 : 0), 424);
        }
    }
}
