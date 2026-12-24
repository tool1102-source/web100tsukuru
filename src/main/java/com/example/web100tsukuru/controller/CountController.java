package com.example.web100tsukuru.controller;

import com.example.web100tsukuru.service.PlayCounter;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** ゲームの画面から「遊んだ」「シェアを押した」などの知らせを受けて数える。だれからかは見ない */
@RestController
public class CountController {

    private final PlayCounter counter;

    public CountController(PlayCounter counter) {
        this.counter = counter;
    }

    @PostMapping("/count")
    public ResponseEntity<Void> count(@RequestParam(defaultValue = "") String site, @RequestParam(defaultValue = "") String event) {
        return counter.count(site, event) ? ResponseEntity.noContent().build() : ResponseEntity.badRequest().build();
    }
}
