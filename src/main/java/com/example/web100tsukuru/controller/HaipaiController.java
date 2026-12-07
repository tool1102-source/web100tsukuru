package com.example.web100tsukuru.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * No.008「配牌ガチャ」。
 * 引くたびに本物と同じ配り方で親の配牌が配られ、手の形がそのままレア度になるガチャ。
 * 遊ぶのはすべてブラウザの中（static/js/haipai/）で、サーバーには何も送らない。
 */
@Controller
public class HaipaiController {

    @GetMapping("/haipai")
    public String haipai() {
        return "haipai/index";
    }
}
