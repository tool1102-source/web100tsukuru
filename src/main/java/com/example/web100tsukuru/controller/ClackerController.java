package com.example.web100tsukuru.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * No.005「カチカチ！アメリカンクラッカー」。
 * 指で手を持って上下にふり、アメリカンクラッカーを鳴らすミニゲーム。
 * 遊ぶのはすべてブラウザの中（static/js/clacker.js・clacker-physics.js）で、サーバーには何も送らない。
 */
@Controller
public class ClackerController {

    @GetMapping("/clacker")
    public String clacker() {
        return "clacker/index";
    }
}
