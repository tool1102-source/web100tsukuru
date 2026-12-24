package com.example.web100tsukuru.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDate;

/** ゲームが遊ばれた数。日・サイト・できごとごとの合計だけを持つ（だれが遊んだかは持たない） */
@Entity
@Table(uniqueConstraints = @UniqueConstraint(name = "play_count_once", columnNames = {"onDay", "site", "event"}))
public class PlayCount {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private LocalDate onDay;

    @Column(nullable = false, length = 20)
    private String site;

    @Column(nullable = false, length = 20)
    private String event;

    @Column(nullable = false)
    private long total;

    public PlayCount() {
        // デフォルトコンストラクタ（JPAの要件）
    }

    public PlayCount(LocalDate onDay, String site, String event, long total) {
        this.onDay = onDay;
        this.site = site;
        this.event = event;
        this.total = total;
    }

    public LocalDate getOnDay() {
        return onDay;
    }

    public String getSite() {
        return site;
    }

    public String getEvent() {
        return event;
    }

    public long getTotal() {
        return total;
    }
}
