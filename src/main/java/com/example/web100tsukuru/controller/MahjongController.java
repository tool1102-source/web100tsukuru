package com.example.web100tsukuru.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * No.007「ツキまくり麻雀」。
 * ずっと親のまま、配牌がいつも聴牌か一向聴の麻雀で、流局するまで何連荘できるかに挑むゲーム。
 * 遊ぶのはすべてブラウザの中（static/js/mahjong-engine.js・mahjong.js）で、サーバーには何も送らない。
 */
@Controller
public class MahjongController {

    @GetMapping("/mahjong")
    public String mahjong() {
        return "mahjong/index";
    }
}
