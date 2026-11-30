package com.example.web100tsukuru.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * No.006「アゲハ蝶と火の粉」。
 * 指で光の盾を動かして、降ってくる火の粉からアゲハ蝶を守るミニゲーム。
 * 遊ぶのはすべてブラウザの中（static/js/ageha.js）で、サーバーには何も送らない。
 */
@Controller
public class AgehaController {

    @GetMapping("/ageha")
    public String ageha() {
        return "ageha/index";
    }
}
