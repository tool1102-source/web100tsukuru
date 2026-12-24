package com.example.web100tsukuru.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * No.009「ゴールを決めたら逃げろ」。
 * ゴールを決めたあと、抱きつきにくる仲間を振り払って走りながら、ヒザスラ・スー・ゆりかごを決めて点を集めるゲーム。
 * 遊ぶのはすべてブラウザの中（static/js/nigero/）。シェアされた結果のページは GameShareController、遊ばれた数は CountController。
 */
@Controller
public class NigeroController {

    @GetMapping("/nigero")
    public String nigero() {
        return "nigero/index";
    }
}
