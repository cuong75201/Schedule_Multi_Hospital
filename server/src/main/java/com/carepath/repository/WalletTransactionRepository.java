package com.carepath.repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.WalletTransactionEntity;
import com.carepath.entities.enums.WalletTxType;

public interface WalletTransactionRepository extends JpaRepository<WalletTransactionEntity, UUID> {
    @Query("""
            select t from WalletTransactionEntity t
            where t.hospital.id = :hospitalId
              and t.type = :type
              and t.createdAt >= :from and t.createdAt < :to
            order by t.createdAt desc
            """)
    List<WalletTransactionEntity> search(@Param("hospitalId") UUID hospitalId, @Param("type") WalletTxType type,
            @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    // Hai query riêng vì Postgres không suy ra được kiểu enum cho tham số null.
    @Query("""
            select t from WalletTransactionEntity t
            where t.hospital.id = :hospitalId
              and t.createdAt >= :from and t.createdAt < :to
            order by t.createdAt desc
            """)
    List<WalletTransactionEntity> searchAllTypes(@Param("hospitalId") UUID hospitalId,
            @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("""
            select coalesce(sum(t.amount), 0) from WalletTransactionEntity t
            where t.hospital.id = :hospitalId and t.type = :type
              and t.createdAt >= :from and t.createdAt < :to
            """)
    java.math.BigDecimal sumByHospitalTypeBetween(@Param("hospitalId") UUID hospitalId, @Param("type") WalletTxType type,
            @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    boolean existsByRefTypeAndRefIdAndType(String refType, String refId, WalletTxType type);
}
