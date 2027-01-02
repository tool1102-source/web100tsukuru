package com.example.web100tsukuru.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * No.011「縁起がききすぎるおせち」。
 * 押している間だけ重箱のふたが開き、落ちてくる具を受けるゲーム。具の縁起が本当に起きて、年が明けたときに残っていた物がおせちになる。
 * 遊ぶのはすべてブラウザの中（static/js/osechi/）。シェアされた結果のページは GameShareController、遊ばれた数は CountController。
 */
@Controller
public class OsechiController {

    @GetMapping("/osechi")
    public String osechi() {
        return "osechi/index";
    }
}
