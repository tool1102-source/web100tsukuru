package com.example.web100tsukuru.service.card;

import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

/** 結果の画像を配る係。同じ画像は何度も取りに来られるので、近いものだけ覚えておく（1枚 100〜200KB） */
@Service
public class GameCards {

    private final Map<GameResult, byte[]> recent = new LinkedHashMap<>(32, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<GameResult, byte[]> eldest) {
            return size() > 24;
        }
    };

    /** 1枚ずつ描く（小さいサーバーなので、同時に何枚も広げない） */
    public synchronized byte[] image(String site, GameResult result) {
        byte[] jpg = recent.get(result);
        if (jpg == null) {
            jpg = CardPainter.render(site, result);
            recent.put(result, jpg);
        }
        return jpg;
    }
}
