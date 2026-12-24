package com.example.web100tsukuru.repository;

import com.example.web100tsukuru.entity.PlayCount;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

public interface PlayCountRepository extends JpaRepository<PlayCount, Long> {

    List<PlayCount> findByOnDayGreaterThanEqualOrderByOnDayDesc(LocalDate from);

    /** 足せた行の数（その日の行がまだ無ければ 0） */
    @Transactional
    @Modifying
    @Query("update PlayCount c set c.total = c.total + :n where c.onDay = :day and c.site = :site and c.event = :event")
    int add(@Param("day") LocalDate day, @Param("site") String site, @Param("event") String event, @Param("n") long n);
}
