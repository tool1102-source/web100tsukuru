package com.example.web100tsukuru.controller;

import com.example.web100tsukuru.service.nigero.NigeroCard;
import com.example.web100tsukuru.service.nigero.NigeroResult;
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
 * No.009「ゴールを決めたら逃げろ」。
 * ゴールを決めたあと、抱きつきにくる仲間を振り払って走りながら、ヒザスラ・スー・ゆりかごを決めて点を集めるゲーム。
 * 遊ぶのはすべてブラウザの中（static/js/nigero/）。サーバーに来るのは、遊ばれた回数（CountController）と、シェアの URL に入った結果の数だけ。
 */
@Controller
public class NigeroController {

    private final NigeroCard card;

    public NigeroController(NigeroCard card) {
        this.card = card;
    }

    @GetMapping("/nigero")
    public String nigero(Model model) {
        model.addAttribute("title", "ゴールを決めたら逃げろ");
        model.addAttribute("description", "ゴールを決めたあと、抱きつきにくる仲間を振り払って走り回るゲーム。逃げながらヒザスラ、スー、ゆりかごを決めると高得点。");
        return "nigero/index";
    }

    /** シェアされた結果のページ。その人の点を見せて、同じゲームがすぐ始まる (GET /nigero/r/7317-194-0-16-2-2-2-4-8-1) */
    @GetMapping("/nigero/r/{code:[\\d-]+}")
    public String result(@PathVariable String code, Model model) {
        NigeroResult r = NigeroResult.parse(code).orElse(null);
        if (r == null) {
            return "redirect:/nigero";
        }
        model.addAttribute("title", r.scoreText() + "点「" + String.join("", r.headline()) + "」｜ゴールを決めたら逃げろ");
        model.addAttribute("description", r.deeds() + "。" + r.ending() + "。ブラウザですぐ遊べます。");
        model.addAttribute("rival", r.score());
        model.addAttribute("ogImage", "/nigero/r/" + code + ".jpg");
        return "nigero/index";
    }

    /** シェアしたときの画像：その回の新聞 */
    @GetMapping("/nigero/r/{code:[\\d-]+}.jpg")
    public ResponseEntity<byte[]> image(@PathVariable String code) {
        NigeroResult r = NigeroResult.parse(code).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic())
                .header("X-Content-Type-Options", "nosniff")
                .body(card.render(r));
    }
}
