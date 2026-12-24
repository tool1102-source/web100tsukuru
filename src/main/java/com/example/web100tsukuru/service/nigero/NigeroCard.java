package com.example.web100tsukuru.service.nigero;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 「ゴールを決めたら逃げろ」を X などでシェアしたときの画像（1200×630）。その回の点・見出し・技の数が載った翌朝の新聞。
 * 本番のサーバーには日本語の書体が無いので、文字は前もって絵にした部品（resources/nigero-card/）を並べて描く。
 * 部品は試作の tools/card-parts.mjs で作る。
 */
@Service
public class NigeroCard {

    public static final int WIDTH = 1200;
    public static final int HEIGHT = 630;

    /** heads.png の上からの並び */
    static final List<List<String>> HEADS = List.of(
            List.of("味方から", "逃げ切る"), List.of("味方と並び", "ゆりかご"), List.of("逃げながら", "ヒザスラ"), List.of("逃げながら", "跳んで回る"), List.of("逃げながら", "ゆりかご"),
            List.of("味方に", "即捕獲"), List.of("味方から", "逃走"), List.of("味方を", "振り払う"), List.of("味方から", "大逃走"), List.of("誰にも", "止められず"));
    private static final int HEAD_HEIGHT = 250;

    private record Glyph(int x, int y, int w, int h, int pad, double advance) {
    }

    private record Parts(BufferedImage crush, BufferedImage whistle, BufferedImage heads, BufferedImage letters, Map<String, Glyph> glyphs) {
    }

    private Parts parts;
    // 同じ記録の画像は何度も取りに来られるので、近いものだけ覚えておく（1枚 150KB ほど）
    private final Map<NigeroResult, byte[]> recent = new LinkedHashMap<>(32, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<NigeroResult, byte[]> eldest) {
            return size() > 24;
        }
    };

    /** 1枚ずつ描く（小さいサーバーなので、同時に何枚も広げない） */
    public synchronized byte[] render(NigeroResult r) {
        return recent.computeIfAbsent(r, this::draw);
    }

    private byte[] draw(NigeroResult r) {
        if (parts == null) {
            parts = load();
        }
        BufferedImage out = new BufferedImage(WIDTH, HEIGHT, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.drawImage(r.whistle() ? parts.whistle : parts.crush, 0, 0, null);
        int row = HEADS.indexOf(r.headline());
        g.drawImage(parts.heads, 572, 92, 572 + 600, 92 + HEAD_HEIGHT, 0, row * HEAD_HEIGHT, 600, (row + 1) * HEAD_HEIGHT, null);
        line(g, "score", r.scoreText() + "点", 872, 422, 590);
        line(g, "white", r.deeds(), WIDTH / 2, 537, 1140);
        // X は画像の左下に題を重ねるので、下の帯は右に寄せる
        String end = r.ending();
        line(g, "red", end, WIDTH - 30 - Math.min(900, width("red", end)) / 2, 599, 900);
        g.dispose();
        return jpeg(out);
    }

    private double width(String kind, String text) {
        return text.codePoints().mapToDouble(c -> glyph(kind, c).advance).sum();
    }

    /** 1行を、まん中が (cx, cy) に来るように描く。max より長ければ縮める */
    private void line(Graphics2D g, String kind, String text, double cx, double cy, double max) {
        double w = width(kind, text), k = Math.min(1, max / w), x = cx - w * k / 2;
        for (int c : text.codePoints().toArray()) {
            Glyph p = glyph(kind, c);
            int left = (int) Math.round(x - p.pad * k), top = (int) Math.round(cy - p.h * k / 2);
            g.drawImage(parts.letters, left, top, left + (int) Math.round(p.w * k), top + (int) Math.round(p.h * k), p.x, p.y, p.x + p.w, p.y + p.h, null);
            x += p.advance * k;
        }
    }

    private Glyph glyph(String kind, int codePoint) {
        Glyph p = parts.glyphs.get(kind + codePoint);
        if (p == null) {
            throw new IllegalStateException("画像の部品に無い字です: " + kind + " " + Character.toString(codePoint));
        }
        return p;
    }

    private static Parts load() {
        try {
            Map<String, Glyph> glyphs = new HashMap<>();
            try (InputStream in = open("parts.txt")) {
                for (String l : new String(in.readAllBytes(), StandardCharsets.UTF_8).split("\n")) {
                    if (l.isBlank() || l.startsWith("#")) {
                        continue;
                    }
                    String[] v = l.strip().split(" ");
                    glyphs.put(v[0] + v[1], new Glyph(Integer.parseInt(v[2]), Integer.parseInt(v[3]), Integer.parseInt(v[4]), Integer.parseInt(v[5]), Integer.parseInt(v[6]), Double.parseDouble(v[7])));
                }
            }
            return new Parts(image("crush.jpg"), image("whistle.jpg"), image("heads.png"), image("parts.png"), glyphs);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static InputStream open(String name) throws IOException {
        return new ClassPathResource("nigero-card/" + name).getInputStream();
    }

    private static BufferedImage image(String name) throws IOException {
        try (InputStream in = open(name)) {
            BufferedImage image = ImageIO.read(in);
            if (image == null) {
                throw new IOException(name + " を読めませんでした");
            }
            return image;
        }
    }

    private static byte[] jpeg(BufferedImage image) {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpg").next();
        ImageWriteParam param = writer.getDefaultWriteParam();
        param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        param.setCompressionQuality(0.88f);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ImageOutputStream stream = ImageIO.createImageOutputStream(bytes)) {
            writer.setOutput(stream);
            writer.write(null, new IIOImage(image, null, null), param);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }
}
