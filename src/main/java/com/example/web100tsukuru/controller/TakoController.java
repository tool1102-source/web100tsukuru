package com.example.web100tsukuru.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * No.010「無限凧揚げ」。
 * 押すと糸を引き、はなすと凧が首をふる凧揚げのゲーム。高さは町から宇宙の果ての先まで、上限なし。
 * 遊ぶのはすべてブラウザの中（static/js/tako/）。シェアされた結果のページは GameShareController、遊ばれた数は CountController。
 */
@Controller
public class TakoController {

    @GetMapping("/tako")
    public String tako() {
        return "tako/index";
    }
}
