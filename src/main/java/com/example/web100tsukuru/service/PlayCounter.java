package com.example.web100tsukuru.service;

import com.example.web100tsukuru.entity.PlayCount;
import com.example.web100tsukuru.repository.PlayCountRepository;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * ゲームが開かれた数・遊ばれた数・シェアされた数を数える。
 *
 * 数えるのは合計だけで、だれが遊んだかは受け取らない。
 * 1回ごとに DB へ書くと、Neon の DB が休めず無料枠を使い切るので、メモリにためて1時間に1度と、サーバーが止まるときにまとめて足す
 * （サーバーが急に落ちると、最大1時間分は消える。多い少ないを見るための数なので、それでよい）。
 */
@Service
public class PlayCounter {

    private static final Logger log = LoggerFactory.getLogger(PlayCounter.class);
    private static final ZoneId JAPAN = ZoneId.of("Asia/Tokyo");

    /** 数えるサイトと、管理画面に出す名前。ここに無いものは数えない */
    public static final Map<String, String> SITES = sites();
    /** 数えるできごとと、管理画面に出す名前（出す順） */
    public static final Map<String, String> EVENTS = events();

    private static Map<String, String> sites() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("osechi", "縁起がききすぎるおせち");
        m.put("tako", "無限凧揚げ");
        m.put("nigero", "ゴールを決めたら逃げろ");
        m.put("haipai", "配牌ガチャ");
        m.put("mahjong", "ツキまくり麻雀");
        m.put("ageha", "アゲハ蝶と火の粉");
        m.put("clacker", "カチカチ！アメリカンクラッカー");
        return m;
    }

    private static Map<String, String> events() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("open", "開いた");
        m.put("card", "うち、シェアから来た");
        m.put("first", "初めて遊んだ");
        m.put("start", "遊んだ回数");
        m.put("end", "最後まで遊んだ回数");
        m.put("share", "X でシェアを押した");
        m.put("save", "画像を保存を押した");
        return m;
    }

    private record Key(LocalDate day, String site, String event) {
    }

    /** 管理画面の1行：その日の、できごとごとの数（EVENTS の順） */
    public record Day(LocalDate day, List<Long> totals) {
    }

    private final PlayCountRepository repository;
    private final Map<Key, Long> waiting = new ConcurrentHashMap<>();

    public PlayCounter(PlayCountRepository repository) {
        this.repository = repository;
    }

    /** 1つ数える。知らない名前なら数えずに false */
    public boolean count(String site, String event) {
        if (site == null || event == null || !SITES.containsKey(site) || !EVENTS.containsKey(event)) {
            return false;
        }
        waiting.merge(new Key(LocalDate.now(JAPAN), site, event), 1L, Long::sum);
        return true;
    }

    /** ためた分を DB に足す。書けなかった分は、ためた所へ戻して次に回す */
    @Scheduled(initialDelay = 3_600_000, fixedDelay = 3_600_000)
    @PreDestroy
    public synchronized void flush() {
        for (Key k : Set.copyOf(waiting.keySet())) {
            Long n = waiting.remove(k);
            if (n == null) {
                continue;
            }
            try {
                save(k, n);
            } catch (RuntimeException e) {
                waiting.merge(k, n, Long::sum);
                log.warn("遊ばれた数を書けませんでした（次に回します）: {}", e.toString());
                return;
            }
        }
    }

    private void save(Key k, long n) {
        if (repository.add(k.day, k.site, k.event, n) > 0) {
            return;
        }
        try {
            repository.saveAndFlush(new PlayCount(k.day, k.site, k.event, n));
        } catch (DataIntegrityViolationException e) {
            // 入れ替え中のもう1台が、先に同じ日の行を作っていた
            repository.add(k.day, k.site, k.event, n);
        }
    }

    /** 新しい日から順に、days 日分（数えたものが無い日は出さない） */
    public List<Day> recent(String site, int days) {
        flush();
        List<String> names = List.copyOf(EVENTS.keySet());
        Map<LocalDate, long[]> table = new LinkedHashMap<>();
        for (PlayCount c : repository.findByOnDayGreaterThanEqualOrderByOnDayDesc(LocalDate.now(JAPAN).minusDays(days - 1L))) {
            int i = names.indexOf(c.getEvent());
            if (c.getSite().equals(site) && i >= 0) {
                table.computeIfAbsent(c.getOnDay(), d -> new long[names.size()])[i] += c.getTotal();
            }
        }
        List<Day> out = new ArrayList<>();
        table.forEach((d, n) -> out.add(new Day(d, java.util.Arrays.stream(n).boxed().toList())));
        return out;
    }
}
