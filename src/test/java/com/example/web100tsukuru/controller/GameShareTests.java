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

/** No.005〜008 の「X でシェア」：結果のページと画像 */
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
                "haipai/r/1-123-0123456789abc", "haipai/r/1-0-0123456789abcd", "haipai/r/c-1-0123456789abcd", "haipai/r/1-1-00000123456789", "haipai/r/1-1-4444y123567890", "haipai/r/1-1-yy123567890123", "haipai/r/1-1-0123456789abcd-1999")) {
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
        for (String site : List.of("clacker", "ageha", "mahjong", "haipai", "nigero")) {
            mvc.perform(post("/count").param("site", site).param("event", "start")).andExpect(status().isNoContent());
        }
        mvc.perform(get("/privacy")).andExpect(content().string(containsString("日ごとの合計で数えています")));
    }
}
