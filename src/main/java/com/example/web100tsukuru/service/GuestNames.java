package com.example.web100tsukuru.service;

import java.util.List;
import java.util.Random;

/** 登録せずに遊ぶ人に付ける名前（例：はらぺこの絵描き42） */
final class GuestNames {

    private static final List<String> HOW = List.of(
            "はらぺこの", "ねぼけた", "はだしの", "うでまくりの", "夜ふかしの", "雨の日の", "左ききの", "くいしんぼうの",
            "せっかちな", "のんびり", "てれやの", "うっかり", "ひるねの", "まじめな", "気まぐれな", "旅の");
    private static final List<String> WHO = List.of(
            "絵描き", "画家", "巨匠", "弟子", "画伯", "画商", "芸術家", "額縁屋");

    private GuestNames() {
    }

    static String pick(Random random) {
        return HOW.get(random.nextInt(HOW.size())) + WHO.get(random.nextInt(WHO.size())) + (10 + random.nextInt(990));
    }
}
