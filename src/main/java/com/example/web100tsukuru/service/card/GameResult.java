package com.example.web100tsukuru.service.card;

import java.util.Optional;

/**
 * シェアの URL（/〇〇/r/…）に入っている、ゲーム1回分の結果。
 * 受け取るのは決まった形の数と記号だけで、題も説明も画像もここから組み立てる（よその人が好きな文や画像を載せられないように）。保存もしない。
 */
public interface GameResult {

    /** 共有したときの題 */
    String title();

    /** 共有したときの説明 */
    String description();

    /** その人の記録の短い言い方。ゲームの題の画面に「相手の記録 〇〇」と出す */
    String record();

    /** 比べるための数（大きいほど上）。比べないゲームは 0 */
    long rival();

    /** 共有したときの画像（1200×630）を描く */
    void draw(CardPainter p);

    /** URL の中身を読む。形がおかしければ空 */
    static Optional<GameResult> parse(String site, String code) {
        if (code == null || code.length() > 120) {
            return Optional.empty();
        }
        return switch (site) {
            case "clacker" -> ClackerResult.parse(code);
            case "ageha" -> AgehaResult.parse(code);
            case "mahjong" -> MahjongResult.parse(code);
            case "haipai" -> HaipaiResult.parse(code);
            case "nigero" -> NigeroResult.parse(code);
            case "tako" -> TakoResult.parse(code);
            case "osechi" -> OsechiResult.parse(code);
            default -> Optional.empty();
        };
    }

    /** 4112 → 4,112 */
    static String comma(long n) {
        return String.format(java.util.Locale.JAPAN, "%,d", n);
    }
}
