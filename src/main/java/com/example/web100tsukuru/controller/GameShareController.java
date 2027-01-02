package com.example.web100tsukuru.controller;

import com.example.web100tsukuru.service.card.GameCards;
import com.example.web100tsukuru.service.card.GameResult;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;

/**
 * ゲームの結果をシェアしたときのページと画像（/〇〇/r/結果の数、/〇〇/r/結果の数.jpg）。
 * 開くと同じゲームがすぐ始まり、題の画面にその人の記録が出る。題・説明・画像は、どれも URL の数から組み立てる（service/card/）。
 */
@Controller
public class GameShareController {

    private static final String GAMES = "{site:clacker|ageha|mahjong|haipai|nigero|tako|osechi}";
    private static final String CODE = "{code:[0-9a-zA-Z-]+}";

    private final GameCards cards;

    public GameShareController(GameCards cards) {
        this.cards = cards;
    }

    @GetMapping("/" + GAMES + "/r/" + CODE)
    public String page(@PathVariable String site, @PathVariable String code, Model model) {
        GameResult r = GameResult.parse(site, code).orElse(null);
        if (r == null) {
            return "redirect:/" + site;
        }
        model.addAttribute("shareTitle", r.title());
        model.addAttribute("shareDescription", r.description());
        model.addAttribute("rival", r.rival());
        model.addAttribute("rivalRecord", r.record());
        model.addAttribute("ogImage", "/" + site + "/r/" + code + ".jpg");
        return site + "/index";
    }

    @GetMapping("/" + GAMES + "/r/" + CODE + ".jpg")
    public ResponseEntity<byte[]> image(@PathVariable String site, @PathVariable String code) {
        GameResult r = GameResult.parse(site, code).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic())
                .header("X-Content-Type-Options", "nosniff")
                .body(cards.image(site, r));
    }
}
