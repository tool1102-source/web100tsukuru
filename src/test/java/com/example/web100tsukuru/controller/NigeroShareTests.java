package com.example.web100tsukuru.controller;

import com.example.web100tsukuru.repository.PlayCountRepository;
import com.example.web100tsukuru.service.PlayCounter;
import com.example.web100tsukuru.service.card.GameResult;
import com.example.web100tsukuru.service.card.NigeroResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 「テスト用の合言葉」の SHA-256
@SpringBootTest(properties = "app.admin-password-hash=eb612e81bc1519b28a127b8112ca3d90dce0c1c13a99629655e38d707659ab37")
@AutoConfigureMockMvc
class NigeroShareTests {

    private static final String CODE = "7317-194-0-16-2-2-2-4-8-1";

    @Autowired
    MockMvc mvc;
    @Autowired
    PlayCounter counter;
    @Autowired
    PlayCountRepository counts;

    @BeforeEach
    void clean() {
        counter.flush();
        counts.deleteAll();
    }

    @Test
    void シェアされた結果のページは_その人の点と新聞の画像つきで_同じゲームが始まる() throws Exception {
        mvc.perform(get("/nigero/r/" + CODE))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<title>7,317点「味方と並びゆりかご」｜ゴールを決めたら逃げろ</title>")))
                .andExpect(content().string(containsString("content=\"10番、ヒザスラ2回、スー2回、ゆりかご2回。最後は監督ら16人の下敷き。ブラウザですぐ遊べます。\"")))
                .andExpect(content().string(containsString("<meta name=\"twitter:image\" content=\"https://web100tsukuru.com/nigero/r/" + CODE + ".jpg\">")))
                .andExpect(content().string(containsString("<main class=\"nigero-stage\" data-rival=\"7317\">")))
                .andExpect(content().string(containsString("class=\"site-nigero\"")))
                .andExpect(content().string(containsString("noindex")))
                .andExpect(content().string(not(containsString("adsbygoogle"))));
        // ふつうに開いたときは、相手の点は出ない
        mvc.perform(get("/nigero")).andExpect(content().string(not(containsString("data-rival")))).andExpect(content().string(not(containsString("noindex"))));
    }

    @Test
    void おかしな結果のURLは_ふつうのページへ送り_画像は出さない() throws Exception {
        for (String bad : List.of("1", "7317-194-0-16-2-2-2-4-8", CODE + "-1", "07317-194-0-16-2-2-2-4-8-1", "7317-194-2-16-2-2-2-4-8-1", "999999-194-0-16-2-2-2-4-8-1", "7317-194-0-16-2-2-2-4-8-4")) {
            mvc.perform(get("/nigero/r/" + bad)).andExpect(redirectedUrl("/nigero"));
            mvc.perform(get("/nigero/r/" + bad + ".jpg")).andExpect(status().isNotFound());
        }
    }

    @Test
    void 新聞の画像は_どの見出しでも描ける() throws Exception {
        // 終わり方・乗った人・技の数のちがう結果。見出し10種と、帯の文の全部の形を1度ずつ通す
        List<String> codes = List.of(CODE, "834-92-0-16-0-1-1-0-0-1", "323-105-0-9-0-0-0-0-2-0", "0-31-0-7-0-0-0-0-0-0", "2072-210-0-16-2-0-1-1-9-1", "4081-184-0-16-1-2-0-2-5-2",
                "3000-300-0-17-0-0-4-2-5-3", "3167-260-0-17-1-1-0-0-14-2", "5000-420-0-20-1-1-0-0-14-3", "9000-700-0-20-1-1-0-0-14-3", "99999-900-1-0-12-10-11-4-120-0");
        java.util.Set<List<String>> heads = new java.util.HashSet<>();
        Path dir = Files.createDirectories(Path.of("target/nigero-card"));
        for (String code : codes) {
            heads.add(((NigeroResult) GameResult.parse("nigero", code).orElseThrow()).headline());
            byte[] jpg = mvc.perform(get("/nigero/r/" + code + ".jpg"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType("image/jpeg"))
                    .andReturn().getResponse().getContentAsByteArray();
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(jpg));
            assertThat(image.getWidth()).isEqualTo(1200);
            assertThat(image.getHeight()).isEqualTo(630);
            assertThat(jpg.length).isLessThan(400_000);
            Files.write(dir.resolve(code + ".jpg"), jpg); // 目で確かめる用
        }
        assertThat(heads).hasSize(10);
    }

    @Test
    void 遊ばれた数を日ごとに足して_管理画面だけに出す() throws Exception {
        mvc.perform(post("/count").param("site", "nigero").param("event", "start")).andExpect(status().isNoContent());
        mvc.perform(post("/count").param("site", "nigero").param("event", "start")).andExpect(status().isNoContent());
        mvc.perform(post("/count").param("site", "nigero").param("event", "share")).andExpect(status().isNoContent());
        // 知らない名前と、よそのサイトからの知らせは数えない
        mvc.perform(post("/count").param("site", "nigero").param("event", "<b>")).andExpect(status().isBadRequest());
        mvc.perform(post("/count").param("site", "hub").param("event", "start")).andExpect(status().isBadRequest());
        mvc.perform(post("/count").header("Sec-Fetch-Site", "cross-site").param("site", "nigero").param("event", "start")).andExpect(status().isForbidden());
        // ためている間は DB に書かない。書いたあとに増えた分は、同じ行に足す
        assertThat(counts.count()).isZero();
        counter.flush();
        counter.count("nigero", "start");
        assertThat(counter.recent("nigero", 30)).singleElement().satisfies(d -> assertThat(d.totals()).containsExactly(0L, 0L, 0L, 3L, 0L, 1L, 0L));
        assertThat(counts.count()).isEqualTo(2);

        mvc.perform(get("/admin/counts")).andExpect(redirectedUrl("/admin"));
        MockHttpSession session = (MockHttpSession) mvc.perform(post("/admin/login").param("password", "テスト用の合言葉")
                .with(r -> { r.setRemoteAddr("10.77.7.7"); return r; })).andExpect(redirectedUrl("/admin")).andReturn().getRequest().getSession();
        mvc.perform(get("/admin/counts").session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("ゴールを決めたら逃げろ")))
                .andExpect(content().string(containsString("X でシェアを押した")))
                .andExpect(content().string(containsString("<td>3</td>")));
    }
}
