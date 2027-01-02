package com.example.web100tsukuru.service.card;

import org.springframework.core.io.ClassPathResource;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * 結果の画像を1枚描く筆。土台の絵の上に、字と牌を並べる。
 * 本番のサーバーには日本語の書体が無いので、字は前もって絵にした部品（resources/card/〇〇/parts.png と parts.txt）を1字ずつ置く。
 * 部品を作る道具：C:\Claude\web100-cards（逃げろは C:\Claude\goal-nige の tools/card-parts.mjs、凧揚げ・おせちは それぞれの tools/cards.mjs）。
 */
public final class CardPainter {

    public static final int WIDTH = 1200;
    public static final int HEIGHT = 630;

    private record Glyph(int x, int y, int w, int h, int pad, double advance) {
    }

    private record Letters(BufferedImage image, Map<String, Glyph> glyphs) {
    }

    // 字の部品は小さいので、読んだら覚えておく。大きい土台の絵は毎回読む（小さいサーバーのメモリを使い切らないように）
    private static final Map<String, Letters> LETTERS = new HashMap<>();

    private final String site;
    private final Letters letters;
    private final BufferedImage out = new BufferedImage(WIDTH, HEIGHT, BufferedImage.TYPE_INT_RGB);
    private final Graphics2D g = out.createGraphics();

    private CardPainter(String site) {
        this.site = site;
        synchronized (LETTERS) {
            this.letters = LETTERS.computeIfAbsent(site, CardPainter::load);
        }
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
    }

    public static byte[] render(String site, GameResult result) {
        CardPainter p = new CardPainter(site);
        try {
            result.draw(p);
            return p.jpeg();
        } finally {
            p.g.dispose();
        }
    }

    /** 土台の絵を敷く */
    void base(String file) {
        g.drawImage(read(site, file), 0, 0, null);
    }

    /** 部品の絵の一部（左から sx、上から sy、幅 w・高さ h）を、(x, y) に同じ大きさで置く */
    void part(BufferedImage image, int sx, int sy, int w, int h, int x, int y) {
        g.drawImage(image, x, y, x + w, y + h, sx, sy, sx + w, sy + h, null);
    }

    /** 部品の絵の一部を、まん中が (cx, cy) に来るように、回して（ラジアン）大きさ k 倍で置く */
    void turned(BufferedImage image, int sx, int sy, int w, int h, double cx, double cy, double angle, double k) {
        AffineTransform t = AffineTransform.getTranslateInstance(cx, cy);
        t.rotate(angle);
        t.scale(k, k);
        t.translate(-w / 2.0, -h / 2.0);
        g.drawImage(image.getSubimage(sx, sy, w, h), t, null);
    }

    BufferedImage image(String file) {
        return read(site, file);
    }

    /** 部品の並びを書いた文（# で始まる行は飛ばす） */
    java.util.List<String> lines(String file) {
        try (InputStream in = open(site, file)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8).lines().map(String::strip).filter(l -> !l.isEmpty() && !l.startsWith("#")).toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    double width(String kind, String text) {
        return text.codePoints().mapToDouble(c -> glyph(kind, c).advance).sum();
    }

    /** 1行を、左の端が x、上下のまん中が cy になるように描く。max より長ければ縮める */
    void left(String kind, String text, double x, double cy, double max) {
        double k = Math.min(1, max / width(kind, text));
        for (int c : text.codePoints().toArray()) {
            Glyph p = glyph(kind, c);
            int left = (int) Math.round(x - p.pad * k), top = (int) Math.round(cy - p.h * k / 2);
            g.drawImage(letters.image, left, top, left + (int) Math.round(p.w * k), top + (int) Math.round(p.h * k), p.x, p.y, p.x + p.w, p.y + p.h, null);
            x += p.advance * k;
        }
    }

    /** 1行を、まん中が (cx, cy) に来るように描く */
    void center(String kind, String text, double cx, double cy, double max) {
        left(kind, text, cx - Math.min(max, width(kind, text)) / 2, cy, max);
    }

    /** 1行を、右の端が x に来るように描く */
    void right(String kind, String text, double x, double cy, double max) {
        left(kind, text, x - Math.min(max, width(kind, text)), cy, max);
    }

    private Glyph glyph(String kind, int codePoint) {
        Glyph p = letters.glyphs.get(kind + codePoint);
        if (p == null) {
            throw new IllegalStateException("画像の部品に無い字です: " + site + " " + kind + " " + Character.toString(codePoint));
        }
        return p;
    }

    private static Letters load(String site) {
        Map<String, Glyph> glyphs = new HashMap<>();
        try (InputStream in = open(site, "parts.txt")) {
            for (String l : new String(in.readAllBytes(), StandardCharsets.UTF_8).split("\n")) {
                if (l.isBlank() || l.startsWith("#")) {
                    continue;
                }
                String[] v = l.strip().split(" ");
                glyphs.put(v[0] + v[1], new Glyph(Integer.parseInt(v[2]), Integer.parseInt(v[3]), Integer.parseInt(v[4]), Integer.parseInt(v[5]), Integer.parseInt(v[6]), Double.parseDouble(v[7])));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return new Letters(read(site, "parts.png"), glyphs);
    }

    private static InputStream open(String site, String file) throws IOException {
        return new ClassPathResource("card/" + site + "/" + file).getInputStream();
    }

    private static BufferedImage read(String site, String file) {
        try (InputStream in = open(site, file)) {
            BufferedImage image = ImageIO.read(in);
            if (image == null) {
                throw new IOException(site + "/" + file + " を読めませんでした");
            }
            return image;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private byte[] jpeg() {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpg").next();
        ImageWriteParam param = writer.getDefaultWriteParam();
        param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        param.setCompressionQuality(0.88f);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ImageOutputStream stream = ImageIO.createImageOutputStream(bytes)) {
            writer.setOutput(stream);
            writer.write(null, new IIOImage(out, null, null), param);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }
}
