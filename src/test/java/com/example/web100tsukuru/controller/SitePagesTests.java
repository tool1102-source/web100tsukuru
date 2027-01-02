package com.example.web100tsukuru.controller;

import com.example.web100tsukuru.Web100tsukuruApplication;
import com.example.web100tsukuru.entity.Fiction;
import com.example.web100tsukuru.repository.FictionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Duration;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class SitePagesTests {

    @Autowired
    MockMvc mvc;

    @Autowired
    FictionRepository repository;

    @BeforeEach
    void clean() {
        repository.deleteAll();
    }

    @Test
    void トップページに作ったサイトと進み具合が出る() throws Exception {
        String html = mvc.perform(get("/"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("ConverterTools")))
                .andExpect(content().string(containsString("href=\"/tools/\"")))
                .andExpect(content().string(not(containsString("convertertools.jp"))))
                .andExpect(content().string(containsString("href=\"/fiction\"")))
                .andExpect(content().string(containsString("<strong>011</strong><span>/ 100</span>")))
                .andExpect(content().string(containsString("のこり <b>89</b> 個")))
                .andExpect(content().string(containsString("<meta name=\"viewport\"")))
                .andExpect(content().string(containsString("<link rel=\"canonical\" href=\"https://web100tsukuru.com/\">")))
                .andExpect(content().string(containsString("og:title")))
                .andExpect(content().string(containsString("adsbygoogle")))
                .andReturn().getResponse().getContentAsString();

        // 100マス：作った11個はリンク、次の 012 に印、残りは空
        assertThat(html.split("class=\"tile\\s*tile-done\"", -1).length - 1).isEqualTo(11);
        assertThat(html.split("class=\"tile\\s*tile-next\"", -1).length - 1).isEqualTo(1);
        assertThat(html.split("class=\"tile\\s*tile-empty\"", -1).length - 1).isEqualTo(88);
        assertThat(html).containsPattern("tile-next\">\\s*<span title=\"次に作るサイト\">012</span>");
        assertThat(html).contains("href=\"/vote\"", "href=\"/auction\"", "href=\"/clacker\"", "/img/sites/005.jpg", "href=\"/ageha\"", "/img/sites/006.jpg", "href=\"/mahjong\"", "/img/sites/007.jpg", "href=\"/haipai\"", "/img/sites/008.jpg", "href=\"/nigero\"", "/img/sites/009.jpg", "href=\"/tako\"", "/img/sites/010.jpg", "href=\"/osechi\"", "/img/sites/011.jpg");
    }

    @Test
    void 投稿すると詳細ページに移り_IMGの目印は表示されない() throws Exception {
        MvcResult result = mvc.perform(post("/fiction")
                        .param("title", "電車で一輪車をこいでみた話")
                        .param("authorName", "テスト")
                        .param("body", "一行目[IMG]\n二行目"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrlPattern("/fiction/*"))
                .andReturn();

        mvc.perform(get(result.getResponse().getRedirectedUrl()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("電車で一輪車をこいでみた話")))
                .andExpect(content().string(containsString("一行目\n二行目")))
                .andExpect(content().string(not(containsString("[IMG]"))))
                .andExpect(content().string(not(containsString("準備中"))));

        Fiction saved = repository.findAll().get(0);
        assertThat(saved.getPlaceholderCount()).isEqualTo(1);
        // 投稿日時は日本時間で記録される
        assertThat(Duration.between(saved.getCreatedAt(), LocalDateTime.now(Web100tsukuruApplication.ZONE)).abs())
                .isLessThan(Duration.ofMinutes(1));
    }

    @Test
    void 未入力だとエラーを出して保存しない() throws Exception {
        mvc.perform(post("/fiction").param("title", " ").param("authorName", "").param("body", ""))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("タイトルを入力してください。")))
                .andExpect(content().string(containsString("本文を入力してください。")));
        assertThat(repository.count()).isZero();
    }

    @Test
    void おとり欄に入力があるボット投稿は保存しない() throws Exception {
        mvc.perform(post("/fiction")
                        .param("title", "spam").param("authorName", "bot").param("body", "buy now")
                        .param("website", "http://spam.example"))
                .andExpect(redirectedUrl("/fiction"));
        assertThat(repository.count()).isZero();
    }

    @Test
    void 一覧に投稿が新しい順で出る() throws Exception {
        for (String title : new String[]{"古い話", "新しい話"}) {
            mvc.perform(post("/fiction").param("title", title).param("authorName", "a").param("body", "本文"));
        }
        String html = mvc.perform(get("/fiction")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(html.indexOf("新しい話")).isLessThan(html.indexOf("古い話"));
        // いちばん新しい1本は大きく出し、残りはカードで並べる
        assertThat(html).contains("いちばん新しい話", "新着の体験談");
        assertThat(html.split("class=\"story-card\"", -1).length - 1).isEqualTo(1);
        // 記事の下には、ほかの投稿が出る（自分自身は出ない）
        Long oldId = repository.findAll().stream().filter(f -> f.getTitle().equals("古い話")).findFirst().orElseThrow().getId();
        String article = mvc.perform(get("/fiction/" + oldId)).andReturn().getResponse().getContentAsString();
        assertThat(article).contains("ほかの体験談", "新しい話");
        assertThat(article.split("class=\"story-card\"", -1).length - 1).isEqualTo(1);
    }

    @Test
    void 投稿がないときは書き方の例を出す() throws Exception {
        mvc.perform(get("/fiction"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("まだ投稿がありません。")))
                .andExpect(content().string(containsString("100円玉だけで1か月暮らしてみた")));
    }

    @Test
    void 存在しないページは日本語の404画面になる() throws Exception {
        mvc.perform(get("/fiction/99999"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/fiction?page=5"))
                .andExpect(status().isNotFound());
    }

    @Test
    void サイトマップに投稿のURLが入る() throws Exception {
        mvc.perform(post("/fiction").param("title", "t").param("authorName", "a").param("body", "b"));
        Long id = repository.findAll().get(0).getId();
        mvc.perform(get("/sitemap.xml"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<loc>https://web100tsukuru.com/</loc>")))
                .andExpect(content().string(containsString("<loc>https://web100tsukuru.com/fiction/" + id + "</loc>")))
                .andExpect(content().string(containsString("<loc>https://web100tsukuru.com/auction</loc>")));
    }

    @Test
    void robotsとadsのファイルが出る() throws Exception {
        mvc.perform(get("/robots.txt"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Sitemap: https://web100tsukuru.com/sitemap.xml")))
                .andExpect(content().string(containsString("Sitemap: https://web100tsukuru.com/tools/sitemap.xml")));
        mvc.perform(get("/ads.txt"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("pub-4550031417169253")));
    }

    @Test
    void 投稿フォームは検索結果に出さない() throws Exception {
        mvc.perform(get("/fiction/new"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<meta name=\"robots\" content=\"noindex\">")))
                .andExpect(content().string(containsString("name=\"website\"")))
                .andExpect(content().string(not(containsString("adsbygoogle"))));
    }

    @Test
    void プライバシーポリシーと投票所の利用規約がどのページからも行ける() throws Exception {
        mvc.perform(get("/privacy"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Google AdSense")))
                .andExpect(content().string(containsString("Google の名前・メールアドレス・写真は保存しません")));
        mvc.perform(get("/vote/terms"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("お金やほかの物と交換できません")));
        mvc.perform(get("/fiction"))
                .andExpect(content().string(containsString("href=\"/privacy\"")))
                .andExpect(content().string(containsString("href=\"/vote/terms\"")));
    }

    @Test
    void ログインと登録の画面にGoogleでログインのボタンが出る() throws Exception {
        for (String page : new String[]{"/vote/login", "/vote/signup"}) {
            mvc.perform(get(page))
                    .andExpect(content().string(containsString("data-client_id=\"24928343678-rbgpibc53cefv1fkesoajk3resf5g2r1.apps.googleusercontent.com\"")))
                    .andExpect(content().string(containsString("https://accounts.google.com/gsi/client")));
        }
    }

    @Test
    void サイトごとに見出しと書体が分かれ_中のサイトからはトップへ戻れる() throws Exception {
        mvc.perform(get("/"))
                .andExpect(content().string(containsString("class=\"site-hub\"")))
                .andExpect(content().string(containsString("class=\"site-header\"")))
                .andExpect(content().string(containsString("family=Space+Grotesk")))
                .andExpect(content().string(not(containsString("class=\"hub-strip\""))));
        mvc.perform(get("/fiction"))
                .andExpect(content().string(containsString("class=\"site-fiction\"")))
                .andExpect(content().string(containsString("class=\"fiction-bar\"")))
                .andExpect(content().string(containsString("family=Dela+Gothic+One")))
                .andExpect(content().string(containsString("No.002 / 100")))
                .andExpect(content().string(not(containsString("class=\"site-header\""))));
        mvc.perform(get("/vote"))
                .andExpect(content().string(containsString("class=\"site-vote\"")))
                .andExpect(content().string(containsString("class=\"vote-bar\"")))
                .andExpect(content().string(not(containsString("fonts.googleapis.com"))))
                .andExpect(content().string(containsString("No.003 / 100")));
        // X などで共有したときの画像は、サイトごとに分かれ、大きいカードで出す
        for (String[] page : new String[][]{{"/", "hub"}, {"/fiction", "fiction"}, {"/vote", "vote"}, {"/vote/terms", "vote"}, {"/auction", "auction"}, {"/clacker", "clacker"}, {"/ageha", "ageha"}, {"/mahjong", "mahjong"}, {"/haipai", "haipai"}, {"/nigero", "nigero"}, {"/tako", "tako"}, {"/osechi", "osechi"}}) {
            mvc.perform(get(page[0]))
                    .andExpect(content().string(containsString(
                            "<meta property=\"og:image\" content=\"https://web100tsukuru.com/img/og/" + page[1] + ".jpg\">")))
                    .andExpect(content().string(containsString("<meta name=\"twitter:card\" content=\"summary_large_image\">")));
        }
        mvc.perform(get("/img/og/vote.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/og/auction.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/og/clacker.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/og/ageha.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/og/mahjong.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/og/haipai.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/og/nigero.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/sites/009.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/og/tako.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/sites/010.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/og/osechi.jpg")).andExpect(status().isOk());
        mvc.perform(get("/img/sites/011.jpg")).andExpect(status().isOk());
        // エラー画面は、もともと開こうとしたページのサイトに合わせる（MockMvc はエラー画面を描かないので、判定だけ確かめる）
        assertThat(GlobalModelAttributes.siteOf("/fiction/99999")).isEqualTo("fiction");
        assertThat(GlobalModelAttributes.siteOf("/vote/1/report")).isEqualTo("vote");
        assertThat(GlobalModelAttributes.siteOf("/fictionx")).isEqualTo("hub");
        assertThat(GlobalModelAttributes.siteOf("/admin/vote")).isEqualTo("hub");
        assertThat(GlobalModelAttributes.siteOf("/auction/lots/1")).isEqualTo("auction");
        assertThat(GlobalModelAttributes.siteOf("/clacker")).isEqualTo("clacker");
        assertThat(GlobalModelAttributes.siteOf("/clackers")).isEqualTo("hub");
    }

    @Test
    void クラッカーのゲームは画面いっぱいで_トップへ戻る帯があり_広告は載せない() throws Exception {
        mvc.perform(get("/clacker"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("class=\"site-clacker\"")))
                .andExpect(content().string(containsString("No.005 / 100")))
                .andExpect(content().string(containsString("<title>カチカチ！アメリカンクラッカー</title>")))
                .andExpect(content().string(containsString("<canvas id=\"game\"")))
                .andExpect(content().string(containsString("/css/clacker")))
                .andExpect(content().string(containsString("/js/clacker-physics")))
                .andExpect(content().string(containsString("/js/clacker")))
                .andExpect(content().string(containsString("<link rel=\"canonical\" href=\"https://web100tsukuru.com/clacker\">")))
                .andExpect(content().string(not(containsString("adsbygoogle"))))
                .andExpect(content().string(not(containsString("fonts.googleapis.com"))))
                .andExpect(content().string(not(containsString("class=\"site-header\""))));
        mvc.perform(get("/js/clacker.js")).andExpect(status().isOk());
        mvc.perform(get("/js/clacker-physics.js")).andExpect(status().isOk());
        mvc.perform(get("/sitemap.xml")).andExpect(content().string(containsString("https://web100tsukuru.com/clacker</loc>")));
    }

    @Test
    void アゲハ蝶のゲームは画面いっぱいで_トップへ戻る帯があり_広告は載せない() throws Exception {
        mvc.perform(get("/ageha"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("class=\"site-ageha\"")))
                .andExpect(content().string(containsString("No.006 / 100")))
                .andExpect(content().string(containsString("<title>アゲハ蝶と火の粉</title>")))
                .andExpect(content().string(containsString("<canvas id=\"game\"")))
                .andExpect(content().string(containsString("/css/ageha")))
                .andExpect(content().string(containsString("/js/ageha")))
                .andExpect(content().string(containsString("<link rel=\"canonical\" href=\"https://web100tsukuru.com/ageha\">")))
                .andExpect(content().string(not(containsString("adsbygoogle"))))
                .andExpect(content().string(not(containsString("fonts.googleapis.com"))))
                .andExpect(content().string(not(containsString("class=\"site-header\""))));
        mvc.perform(get("/js/ageha.js")).andExpect(status().isOk());
        mvc.perform(get("/sitemap.xml")).andExpect(content().string(containsString("https://web100tsukuru.com/ageha</loc>")));
        assertThat(GlobalModelAttributes.siteOf("/ageha")).isEqualTo("ageha");
        assertThat(GlobalModelAttributes.siteOf("/agehax")).isEqualTo("hub");
    }

    @Test
    void 麻雀のゲームは画面いっぱいで_トップへ戻る帯があり_広告は載せない() throws Exception {
        mvc.perform(get("/mahjong"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("class=\"site-mahjong\"")))
                .andExpect(content().string(containsString("No.007 / 100")))
                .andExpect(content().string(containsString("<title>ツキまくり麻雀</title>")))
                .andExpect(content().string(containsString("<canvas id=\"game\"")))
                .andExpect(content().string(containsString("/css/mahjong")))
                .andExpect(content().string(containsString("/js/mahjong-engine")))
                .andExpect(content().string(matchesPattern("(?s).*/js/mahjong-[0-9a-f]{32}\\.js.*")))
                .andExpect(content().string(containsString("<link rel=\"canonical\" href=\"https://web100tsukuru.com/mahjong\">")))
                .andExpect(content().string(not(containsString("adsbygoogle"))))
                .andExpect(content().string(not(containsString("fonts.googleapis.com"))))
                .andExpect(content().string(not(containsString("class=\"site-header\""))));
        mvc.perform(get("/js/mahjong.js")).andExpect(status().isOk());
        mvc.perform(get("/js/mahjong-engine.js")).andExpect(status().isOk());
        mvc.perform(get("/sitemap.xml")).andExpect(content().string(containsString("https://web100tsukuru.com/mahjong</loc>")));
        assertThat(GlobalModelAttributes.siteOf("/mahjong")).isEqualTo("mahjong");
        assertThat(GlobalModelAttributes.siteOf("/mahjongx")).isEqualTo("hub");
    }

    @Test
    void 配牌ガチャは画面いっぱいで_トップへ戻る帯があり_広告は載せない() throws Exception {
        mvc.perform(get("/haipai"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("class=\"site-haipai\"")))
                .andExpect(content().string(containsString("No.008 / 100")))
                .andExpect(content().string(containsString("<title>配牌ガチャ</title>")))
                .andExpect(content().string(containsString("<canvas id=\"g3d\"")))
                .andExpect(content().string(containsString("<main class=\"haipai-stage\">")))
                .andExpect(content().string(containsString("/css/haipai")))
                .andExpect(content().string(matchesPattern("(?s).*/js/haipai/engine-[0-9a-f]{32}\\.js.*")))
                .andExpect(content().string(matchesPattern("(?s).*<script type=\"module\" src=\"/js/haipai/game-[0-9a-f]{32}\\.js\" onerror=\"own3d\\(\\)\">.*")))
                .andExpect(content().string(containsString("<link rel=\"canonical\" href=\"https://web100tsukuru.com/haipai\">")))
                .andExpect(content().string(not(containsString("adsbygoogle"))))
                .andExpect(content().string(not(containsString("fonts.googleapis.com"))))
                .andExpect(content().string(not(containsString("class=\"site-header\""))));
        mvc.perform(get("/js/haipai/engine.js")).andExpect(status().isOk());
        部品の読み方("haipai", java.util.Map.of("three", "three.module.js", "cannon-es", "cannon-es.js"), java.util.List.of("three.core.js", "cannon-es.js"), java.util.List.of("game"));
        mvc.perform(get("/sitemap.xml")).andExpect(content().string(containsString("https://web100tsukuru.com/haipai</loc>")));
        assertThat(GlobalModelAttributes.siteOf("/haipai")).isEqualTo("haipai");
        assertThat(GlobalModelAttributes.siteOf("/haipaix")).isEqualTo("hub");
    }

    @Test
    void ゴールを決めたら逃げろは画面いっぱいで_トップへ戻る帯があり_広告は載せない() throws Exception {
        String html = mvc.perform(get("/nigero"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("class=\"site-nigero\"")))
                .andExpect(content().string(containsString("No.009 / 100")))
                .andExpect(content().string(containsString("<title>ゴールを決めたら逃げろ</title>")))
                .andExpect(content().string(containsString("<canvas id=\"g3d\"")))
                .andExpect(content().string(containsString("<main class=\"nigero-stage\">")))
                .andExpect(content().string(containsString("/css/nigero")))
                .andExpect(content().string(matchesPattern("(?s).*<script type=\"module\" src=\"/js/nigero/game-[0-9a-f]{32}\\.js\" onerror=\"own3d\\(\\)\">.*")))
                .andExpect(content().string(containsString("<link rel=\"canonical\" href=\"https://web100tsukuru.com/nigero\">")))
                .andExpect(content().string(not(containsString("adsbygoogle"))))
                .andExpect(content().string(not(containsString("fonts.googleapis.com"))))
                .andExpect(content().string(not(containsString("class=\"site-header\""))))
                .andReturn().getResponse().getContentAsString();
        // ページが先に読むと書いたファイルと、ゲームの js が読むファイルは、名前（?v= の印まで）が同じで、どれも開ける
        java.util.TreeSet<String> preload = new java.util.TreeSet<>(), imported = new java.util.TreeSet<>();
        var m = java.util.regex.Pattern.compile("modulepreload\" href=\"(/js/nigero/[^\"]+)\"").matcher(html);
        while (m.find()) preload.add(m.group(1));
        for (String f : new java.util.ArrayList<>(preload)) {
            mvc.perform(get(f)).andExpect(status().isOk());
        }
        var files = java.util.List.of("game", "view", "people", "poses", "stadium", "paper", "sound", "stick", "core");
        for (String f : files) {
            String js = mvc.perform(get("/js/nigero/" + f + ".js")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            var i = java.util.regex.Pattern.compile("(?m)^import .*from '\\./([^']+)';").matcher(js);
            while (i.find()) imported.add("/js/nigero/" + i.group(1));
        }
        assertThat(preload).isEqualTo(imported);
        部品の読み方("nigero", java.util.Map.of("three", "three.module.js"), java.util.List.of("three.core.js"), files);
        mvc.perform(get("/sitemap.xml")).andExpect(content().string(containsString("https://web100tsukuru.com/nigero</loc>")));
        assertThat(GlobalModelAttributes.siteOf("/nigero")).isEqualTo("nigero");
        assertThat(GlobalModelAttributes.siteOf("/nigerox")).isEqualTo("hub");
    }

    @Test
    void 無限凧揚げは画面いっぱいで_トップへ戻る帯があり_広告は載せない() throws Exception {
        String html = mvc.perform(get("/tako"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("class=\"site-tako\"")))
                .andExpect(content().string(containsString("No.010 / 100")))
                .andExpect(content().string(containsString("<title>無限凧揚げ</title>")))
                .andExpect(content().string(containsString("<canvas id=\"g3d\"")))
                .andExpect(content().string(containsString("<main class=\"tako-stage\">")))
                .andExpect(content().string(containsString("/css/tako")))
                .andExpect(content().string(matchesPattern("(?s).*<script type=\"module\" src=\"/js/tako/game-[0-9a-f]{32}\\.js\" onerror=\"[^\"]*own3d\\(\\)\">.*")))
                .andExpect(content().string(containsString("<link rel=\"canonical\" href=\"https://web100tsukuru.com/tako\">")))
                .andExpect(content().string(not(containsString("adsbygoogle"))))
                .andExpect(content().string(not(containsString("fonts.googleapis.com"))))
                .andExpect(content().string(not(containsString("class=\"site-header\""))))
                .andReturn().getResponse().getContentAsString();
        // ページが先に読むと書いたファイルと、ゲームの js が読むファイルは、名前（?v= の印まで）が同じで、どれも開ける
        java.util.TreeSet<String> preload = new java.util.TreeSet<>(), imported = new java.util.TreeSet<>();
        var m = java.util.regex.Pattern.compile("modulepreload\" href=\"(/js/tako/[^\"]+)\"").matcher(html);
        while (m.find()) preload.add(m.group(1));
        for (String f : new java.util.ArrayList<>(preload)) {
            mvc.perform(get(f)).andExpect(status().isOk());
        }
        var files = java.util.List.of("game", "view", "mono", "sky", "shape", "sound", "core");
        for (String f : files) {
            String js = mvc.perform(get("/js/tako/" + f + ".js")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            var i = java.util.regex.Pattern.compile("(?m)^import .*from '\\./([^']+)';").matcher(js);
            while (i.find()) imported.add("/js/tako/" + i.group(1));
        }
        assertThat(preload).isEqualTo(imported);
        部品の読み方("tako", java.util.Map.of("three", "three.module.js"), java.util.List.of("three.core.js"), files);
        mvc.perform(get("/sitemap.xml")).andExpect(content().string(containsString("https://web100tsukuru.com/tako</loc>")));
        assertThat(GlobalModelAttributes.siteOf("/tako")).isEqualTo("tako");
        assertThat(GlobalModelAttributes.siteOf("/takox")).isEqualTo("hub");
    }

    @Test
    void 縁起がききすぎるおせちは画面いっぱいで_トップへ戻る帯があり_広告は載せない() throws Exception {
        String html = mvc.perform(get("/osechi"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("class=\"site-osechi\"")))
                .andExpect(content().string(containsString("No.011 / 100")))
                .andExpect(content().string(containsString("<title>縁起がききすぎるおせち</title>")))
                .andExpect(content().string(containsString("<canvas id=\"g3d\"")))
                .andExpect(content().string(containsString("<main class=\"osechi-stage\">")))
                .andExpect(content().string(containsString("/css/osechi")))
                .andExpect(content().string(matchesPattern("(?s).*<script type=\"module\" src=\"/js/osechi/game-[0-9a-f]{32}\\.js\" onerror=\"[^\"]*own3d\\(\\)\">.*")))
                .andExpect(content().string(containsString("<link rel=\"canonical\" href=\"https://web100tsukuru.com/osechi\">")))
                .andExpect(content().string(not(containsString("adsbygoogle"))))
                .andExpect(content().string(not(containsString("fonts.googleapis.com"))))
                .andExpect(content().string(not(containsString("class=\"site-header\""))))
                .andReturn().getResponse().getContentAsString();
        // ページが先に読むと書いたファイルと、ゲームの js が読むファイルは、名前（?v= の印まで）が同じで、どれも開ける
        java.util.TreeSet<String> preload = new java.util.TreeSet<>(), imported = new java.util.TreeSet<>();
        var m = java.util.regex.Pattern.compile("modulepreload\" href=\"(/js/osechi/[^\"]+)\"").matcher(html);
        while (m.find()) preload.add(m.group(1));
        for (String f : new java.util.ArrayList<>(preload)) {
            mvc.perform(get(f)).andExpect(status().isOk());
        }
        var files = java.util.List.of("game", "view", "food", "sound", "words", "core");
        for (String f : files) {
            String js = mvc.perform(get("/js/osechi/" + f + ".js")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            var i = java.util.regex.Pattern.compile("(?m)^import .*from '\\./([^']+)';").matcher(js);
            while (i.find()) imported.add("/js/osechi/" + i.group(1));
        }
        assertThat(preload).isEqualTo(imported);
        部品の読み方("osechi", java.util.Map.of("three", "three.module.js"), java.util.List.of("three.core.js"), files);
        mvc.perform(get("/sitemap.xml")).andExpect(content().string(containsString("https://web100tsukuru.com/osechi</loc>")));
        assertThat(GlobalModelAttributes.siteOf("/osechi")).isEqualTo("osechi");
        assertThat(GlobalModelAttributes.siteOf("/osechix")).isEqualTo("hub");
    }

    /**
     * 3Dの部品（three.js など）の読み方。ふだんは無料の配布元から、中身の印（integrity）を付けて読む。?own=1 なら自分の所の vendor/ から読む。
     * @param own  js が使う名前 → 自分の所のファイル
     * @param same 配布元の物と自分の所の物が、1文字も違わないはずのファイル
     */
    private void 部品の読み方(String site, java.util.Map<String, String> own, java.util.List<String> same, java.util.List<String> js) throws Exception {
        String mapTag = "<script type=\"importmap\">", dir = "/js/" + site + "/vendor/";
        String far = mvc.perform(get("/" + site)).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        String near = mvc.perform(get("/" + site).param("own", "1")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        for (String html : java.util.List.of(far, near)) {
            // 地図は1つだけで、どのモジュールの読み込みよりも前（後だと無視するブラウザがある）
            int at = html.indexOf(mapTag);
            assertThat(at).isPositive();
            assertThat(html.indexOf(mapTag, at + 1)).isNegative();
            for (String k : java.util.List.of("rel=\"modulepreload\"", "<script type=\"module\"")) {
                int i = html.indexOf(k);
                if (i >= 0) assertThat(at).isLessThan(i);
            }
            assertThat(html).contains("function own3d()");
        }
        String farMap = far.substring(far.indexOf(mapTag), far.indexOf("</script>", far.indexOf(mapTag)));
        String nearMap = near.substring(near.indexOf(mapTag), near.indexOf("</script>", near.indexOf(mapTag)));
        assertThat(near).doesNotContain("cdn.jsdelivr.net");
        for (var e : own.entrySet()) {
            assertThat(farMap).contains("\"" + e.getKey() + "\":\"https://cdn.jsdelivr.net/npm/");
            assertThat(nearMap).contains("\"" + e.getKey() + "\":\"" + dir + e.getValue() + "\"");
            mvc.perform(get(dir + e.getValue())).andExpect(status().isOk());
        }
        // 配布元の住所は、版を決め打ちにして、地図にも先読みにも同じ中身の印を付ける
        var urls = new java.util.TreeSet<String>();
        var m = java.util.regex.Pattern.compile("https://cdn\\.jsdelivr\\.net/npm/[^\"]+").matcher(far);
        while (m.find()) urls.add(m.group());
        assertThat(urls).isNotEmpty();
        for (String u : urls) {
            assertThat(u).matches("https://cdn\\.jsdelivr\\.net/npm/[a-z-]+@\\d+\\.\\d+\\.\\d+/.+\\.js");
            var i = java.util.regex.Pattern.compile("\"" + java.util.regex.Pattern.quote(u) + "\":\"(sha384-[^\"]+)\"").matcher(farMap);
            assertThat(i.find()).as(u + " に中身の印がある").isTrue();
            assertThat(far).contains("href=\"" + u + "\" crossorigin=\"anonymous\" integrity=\"" + i.group(1) + "\"");
            for (String f : same) {
                if (!u.endsWith("/" + f)) continue;
                String body = mvc.perform(get(dir + f)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8).replace("\r\n", "\n");
                byte[] sum = java.security.MessageDigest.getInstance("SHA-384").digest(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                assertThat(i.group(1)).as(f + " は自分の所の写しと同じ中身").isEqualTo("sha384-" + java.util.Base64.getEncoder().encodeToString(sum));
            }
        }
        for (String f : same) assertThat(urls).anyMatch(u -> u.endsWith("/" + f));
        // js が名前で読む部品は、どれも地図に載っている。vendor/ を直に読む所は残っていない
        for (String f : js) {
            String src = mvc.perform(get("/js/" + site + "/" + f + ".js")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            assertThat(src).doesNotContain("/vendor/");
            var i = java.util.regex.Pattern.compile("(?m)^import .*from '([^./'][^']*)';").matcher(src);
            while (i.find()) assertThat(own).containsKey(i.group(1));
        }
    }

    @Test
    void 合言葉が未設定なら管理画面は無い() throws Exception {
        mvc.perform(get("/admin")).andExpect(status().isNotFound());
        mvc.perform(post("/admin/login").param("password", "")).andExpect(status().isNotFound());
        mvc.perform(post("/admin/delete").param("ids", "1")).andExpect(status().isNotFound());
    }
}
