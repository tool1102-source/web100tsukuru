package com.example.web100tsukuru.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.util.HtmlUtils;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** No.005〜008・010 の「X でシェア」：結果のページと画像 */
@SpringBootTest
@AutoConfigureMockMvc
class GameShareTests {

    @Autowired
    MockMvc mvc;

    @Test
    void 結果のページは_題と説明と画像と相手の記録つきで_同じゲームが始まる() throws Exception {
        page("/clacker/r/4112-46", "4,112点・ランクB「クラッカー番長」｜カチカチ！アメリカンクラッカー", "上下カンカン46連続。", "4112", "4,112点");
        page("/ageha/r/2480-1-12", "2,480点「クリア」｜アゲハ蝶と火の粉", "残った想い 12 / 20。", "2480", "2,480点");
        page("/ageha/r/390-0-23", "390点「23秒もちこたえた」｜アゲハ蝶と火の粉", "指で光の盾を動かして", "390", "390点");
        page("/mahjong/r/12-48000-6-0-0", "12連荘・最高打点 48,000点（役満）｜ツキまくり麻雀", "ずっと親のまま。", "12", "12連荘");
        page("/mahjong/r/1-7700-0-3-60", "1連荘・最高打点 7,700点（3翻60符）｜ツキまくり麻雀", "ずっと親のまま。", "1", "1連荘");
        page("/mahjong/r/0-0-0-0-0", "0連荘｜ツキまくり麻雀", "ずっと親のまま。", "0", "0連荘");
        page("/haipai/r/1-123-0123456789abcd", "通算123局目の配牌は「一向聴」｜配牌ガチャ", "約43局に1回。配り方は本物の麻雀と同じ。", "0", "一向聴");
        page("/haipai/r/0-1-0123456789abcd-2027", "2027年の初配牌は「聴牌」｜配牌ガチャ", "約1,450局に1回。", "0", "聴牌");
        page("/tako/r/115146-5", "3,013m「東京スカイツリーをこえて、旅客機に、引っかかりました。」｜無限凧揚げ", "上限はありません。", "115146", "3,013m");
        page("/tako/r/20000-0", "38m「糸が、切れました。」｜無限凧揚げ", "上限はありません。", "20000", "38m");
        page("/tako/r/1318000-12", "3,632億光年「宇宙の、見える果てをこえて、UFOに、さらわれました。」｜無限凧揚げ", "上限はありません。", "1318000", "3,632億光年");
    }

    /** 高さの言い方と最後にこえた目印は、ゲーム（static/js/tako/core.js）と同じ。右の値は、ゲームの js で出したもの */
    @Test
    void 凧揚げの高さの言い方は_ゲームと同じ() {
        String[][] same = {
                {"0", "15m", ""},
                {"13", "15m", ""},
                {"24999", "47m", ""},
                {"67317", "333m", ""},
                {"67318", "333m", "東京タワー"},
                {"90001", "946m", "東京スカイツリー"},
                {"120049", "3,776m", "富士山"},
                {"120050", "3,777m", "富士山"},
                {"125612", "4,879m", "富士山"},
                {"138537", "8,848m", "凧の世界記録"},
                {"141190", "9,997m", "エベレスト"},
                {"141200", "10km", "エベレスト"},
                {"150000", "15km", "エベレスト"},
                {"175000", "47.4km", "エベレスト"},
                {"191195", "100km", "エベレスト"},
                {"191197", "100km", "宇宙の入口"},
                {"221297", "400km", "宇宙の入口"},
                {"250000", "1,500km", "国際宇宙ステーション"},
                {"300000", "1.5万km", "国際宇宙ステーション"},
                {"318891", "3.58万km", "気象衛星ひまわり"},
                {"318893", "3.58万km", "気象衛星ひまわり"},
                {"370435", "38.4万km", "月"},
                {"411700", "257万km", "月"},
                {"478100", "5,471万km", "火星"},
                {"499940", "1.5億km", "火星"},
                {"529700", "5.89億km", "木星"},
                {"545300", "12.1億km", "土星"},
                {"572970", "43.2億km", "海王星"},
                {"611900", "259億km", "海王星"},
                {"640000", "946億km", "ボイジャー1号"},
                {"700001", "0.16光年", "ボイジャー1号"},
                {"771195", "4.21光年", "いちばん近い、よその星"},
                {"771300", "4.23光年", "いちばん近い、よその星"},
                {"850000", "159光年", "いちばん近い、よその星"},
                {"989970", "9.99万光年", "いちばん近い、よその星"},
                {"989990", "10万光年", "いちばん近い、よその星"},
                {"1059880", "250万光年", "天の川の外"},
                {"1060000", "251万光年", "アンドロメダ銀河"},
                {"1100000", "1,586万光年", "アンドロメダ銀河"},
                {"1273415", "466億光年", "宇宙の、見える果て"},
                {"1273450", "467億光年", "宇宙の、見える果て"},
                {"1273500", "468億光年", "宇宙の、見える果て"},
                {"1400000", "15.9兆光年", "宇宙の、見える果て"},
                {"1700000", "1,586京光年", "宇宙の、見える果て"},
                {"2000000", "15.9秭光年", "宇宙の、見える果て"},
                {"2500000", "1,586溝光年", "宇宙の、見える果て"},
                {"3000000", "15.9載光年", "宇宙の、見える果て"},
                {"3500000", "1,586恒河沙光年", "宇宙の、見える果て"},
                {"4000000", "15.9不可思議光年", "宇宙の、見える果て"},
                {"4200000", "15.9無量大数光年", "宇宙の、見える果て"},
                {"9999999", "1,585,433,344,295,699,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000無量大数光年", "宇宙の、見える果て"},
        };
        for (String[] v : same) {
            com.example.web100tsukuru.service.card.GameResult r = com.example.web100tsukuru.service.card.GameResult.parse("tako", v[0] + "-1").orElseThrow();
            assertThat(r.record()).as(v[0]).isEqualTo(v[1]);
            assertThat(r.title()).as(v[0]).isEqualTo(v[1] + "「" + (v[2].isEmpty() ? "" : v[2] + "をこえて、") + "凧が、落ちました。」｜無限凧揚げ");
        }
    }

    private void page(String url, String title, String description, String rival, String record) throws Exception {
        String site = url.split("/")[1];
        String html = mvc.perform(get(url)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(HtmlUtils.htmlUnescape(html)).contains("<title>" + title + "</title>", description,
                "<meta name=\"twitter:image\" content=\"https://web100tsukuru.com" + url + ".jpg\">",
                "<main class=\"" + site + "-stage\" data-rival=\"" + rival + "\" data-record=\"" + record + "\">", "class=\"site-" + site + "\"", "noindex");
        assertThat(html).doesNotContain("adsbygoogle");
        // 数える部品は、ゲームの js より先に読む
        assertThat(html.indexOf("data-site=\"" + site + "\"")).isPositive().isLessThan(html.lastIndexOf("<script"));
        // ふつうに開いたときは、相手の記録は出さず、検索にも出る
        String plain = mvc.perform(get("/" + site)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(plain).contains("<main class=\"" + site + "-stage\">", "data-site=\"" + site + "\"", "<link rel=\"canonical\" href=\"https://web100tsukuru.com/" + site + "\">").doesNotContain("data-rival", "noindex");
    }

    @Test
    void ありえない結果のURLは_ふつうのページへ送り_画像は出さない() throws Exception {
        for (String bad : List.of("clacker/r/4112", "clacker/r/04112-46", "clacker/r/99999999-1", "ageha/r/100-1-21", "ageha/r/100-0-41", "ageha/r/100-2-1", "mahjong/r/12-48000-12-0-0", "mahjong/r/12-48000",
                "haipai/r/1-123-0123456789abc", "haipai/r/1-0-0123456789abcd", "haipai/r/c-1-0123456789abcd", "haipai/r/1-1-00000123456789", "haipai/r/1-1-4444y123567890", "haipai/r/1-1-yy123567890123", "haipai/r/1-1-0123456789abcd-1999", "tako/r/123", "tako/r/0123-1", "tako/r/123-13", "tako/r/12345678-1", "tako/r/-5-1")) {
            mvc.perform(get("/" + bad)).andExpect(redirectedUrl("/" + bad.split("/")[0]));
            mvc.perform(get("/" + bad + ".jpg")).andExpect(status().isNotFound());
        }
        mvc.perform(get("/vote/r/1-1")).andExpect(status().isNotFound());
    }

    @Test
    void 画像は_どの結果でも描ける() throws Exception {
        List<String> all = new java.util.ArrayList<>(List.of("ageha/r/2480-1-12", "ageha/r/0-0-0", "ageha/r/99999-1-20", "ageha/r/390-0-23",
                "mahjong/r/0-0-0-0-0", "mahjong/r/1-1500-0-1-30", "mahjong/r/3-11600-0-4-110", "mahjong/r/9999-9999999-11-0-0",
                "haipai/r/1-99999999-0123456789abcd-2027", "haipai/r/0-1-rrrsssttt0000y", "haipai/r/2-345-yzA08hqrstuvwx-2030"));
        for (String s : List.of("0-0", "99-1", "100-3", "500-12", "1500-20", "5000-46", "10000-100", "20000-9999", "9999999-0")) all.add("clacker/r/" + s);
        for (int i = 1; i <= 11; i++) all.add("mahjong/r/" + i * 7 + "-" + i * 12000 + "-" + i + "-0-0");
        for (char k : "0123456789ab".toCharArray()) all.add("haipai/r/" + k + "-" + (k * 37) + "-0123456789abcd");
        // 凧揚げ：13の終わり方と7つの背景の全部、いちばん長い数字と単位まで
        for (int why = 0; why <= 12; why++) for (int n : new int[]{0, 51234, 76543, 148888, 221300, 499999, 771200, 1060000, 1300000, 1399999, 9999999}) all.add("tako/r/" + n + "-" + why);
        for (int n = 1400000; n <= 4300000; n += 100000) all.add("tako/r/" + n + "-1");
        Path dir = Files.createDirectories(Path.of("target/game-cards"));
        for (String code : all) {
            byte[] jpg = mvc.perform(get("/" + code + ".jpg")).andExpect(status().isOk()).andExpect(content().contentType("image/jpeg")).andReturn().getResponse().getContentAsByteArray();
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(jpg));
            assertThat(image.getWidth()).isEqualTo(1200);
            assertThat(image.getHeight()).isEqualTo(630);
            assertThat(jpg.length).as(code).isLessThan(400_000);
            Files.write(dir.resolve(code.replace("/r/", "_") + ".jpg"), jpg); // 目で確かめる用
        }
    }

    @Test
    void どのゲームの遊ばれた数も受け取る() throws Exception {
        for (String site : List.of("clacker", "ageha", "mahjong", "haipai", "nigero", "tako")) {
            mvc.perform(post("/count").param("site", site).param("event", "start")).andExpect(status().isNoContent());
        }
        mvc.perform(get("/privacy")).andExpect(content().string(containsString("日ごとの合計で数えています")));
    }
}
