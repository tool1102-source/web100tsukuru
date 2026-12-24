package com.example.web100tsukuru.service.nigero;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 「ゴールを決めたら逃げろ」の1回分の結果。シェアの URL（/nigero/r/7317-194-0-16-2-2-2-4-8-1）に入っている数から作る。
 * 受け取るのは数だけで、文も画像もここから組み立てる（よその人が好きな文や画像を載せられないように）。保存もしない。
 * 並び：点、秒数の10倍、終わり方（0 = つぶされた、1 = 逃げ切った）、乗った人数、ヒザスラ、スー、ゆりかご、並んだ人数、振り払った人数、乗った中の目玉（0〜3）
 * 見出しと小見出しの決め方は、ゲームの新聞（static/js/nigero/paper.js の headline・subhead・shareCode）と同じにしておく。
 */
public record NigeroResult(int score, int tenths, boolean whistle, int pile, int slide, int suu, int cradle, int maxJoin, int flung, int top) {

    // 数は、0 か、頭が 0 でないものだけ（同じ結果の URL を1つに決めるため）
    private static final String N = "(0|[1-9]\\d{0,1})";
    private static final Pattern CODE = Pattern.compile("(0|[1-9]\\d{0,4})-(0|[1-9]\\d{0,2})-([01])-" + N + "-" + N + "-" + N + "-" + N + "-" + N + "-(0|[1-9]\\d{0,2})-([0-3])");

    public static Optional<NigeroResult> parse(String code) {
        Matcher m = CODE.matcher(code == null ? "" : code);
        if (!m.matches()) {
            return Optional.empty();
        }
        int[] n = new int[10];
        for (int i = 0; i < n.length; i++) {
            n[i] = Integer.parseInt(m.group(i + 1));
        }
        return Optional.of(new NigeroResult(n[0], n[1], n[2] == 1, n[3], n[4], n[5], n[6], n[7], n[8], n[9]));
    }

    public String scoreText() {
        return String.format(Locale.JAPAN, "%,d", score);
    }

    /** 大見出しの2行（NigeroCard.HEADS のどれか） */
    public List<String> headline() {
        if (whistle) {
            return List.of("味方から", "逃げ切る");
        }
        if (maxJoin >= 3) {
            return List.of("味方と並び", "ゆりかご");
        }
        if (slide + suu + cradle >= 3) {
            // 同じ回数なら、ヒザスラ・スー・ゆりかごの順で先のもの（ゲームの並べ替えと同じ）
            Move most = moves().stream().max(Comparator.comparingInt(Move::count).thenComparing(Comparator.comparingInt(Move::order).reversed())).orElseThrow();
            return List.of("逃げながら", most.name().equals("スー") ? "跳んで回る" : most.name());
        }
        if (tenths < 100) {
            return List.of("味方に", "即捕獲");
        }
        if (tenths < 200) {
            return List.of("味方から", "逃走");
        }
        if (tenths < 350) {
            return List.of("味方を", "振り払う");
        }
        if (tenths < 600) {
            return List.of("味方から", "大逃走");
        }
        return List.of("誰にも", "止められず");
    }

    /** 1つ目の帯：何をしたか */
    public String deeds() {
        List<Move> moves = moves();
        if (!moves.isEmpty()) {
            return "10番、" + String.join("、", moves.stream().map(m -> m.name() + m.count() + "回").toList());
        }
        return flung > 0 ? "10番、延べ" + flung + "人を振り払う" : "10番、誰も振り払えず";
    }

    /** 2つ目の帯：どう終わったか */
    public String ending() {
        if (whistle) {
            return "試合再開まで走り、警告を受ける";
        }
        String who = switch (top) {
            case 1 -> "監督ら";
            case 2 -> "キーパーら";
            case 3 -> "マスコットら";
            default -> "仲間";
        };
        return "最後は" + who + pile + "人の下敷き";
    }

    private record Move(String name, int count, int order) {
    }

    private List<Move> moves() {
        List<Move> all = new ArrayList<>(List.of(new Move("ヒザスラ", slide, 0), new Move("スー", suu, 1), new Move("ゆりかご", cradle, 2)));
        all.removeIf(m -> m.count() == 0);
        return all;
    }
}
