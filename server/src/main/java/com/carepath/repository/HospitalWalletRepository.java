package com.carepath.repository;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.HospitalWalletEntity;

import jakarta.persistence.LockModeType;

public interface HospitalWalletRepository extends JpaRepository<HospitalWalletEntity, UUID> {
    Optional<HospitalWalletEntity> findByHospital_Id(UUID hospitalId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from HospitalWalletEntity w where w.hospital.id = :hospitalId")
    Optional<HospitalWalletEntity> findByHospitalIdForUpdate(@Param("hospitalId") UUID hospitalId);

    @Query("select coalesce(sum(w.balance), 0) from HospitalWalletEntity w")
    BigDecimal sumBalance();

    /** Tạo ví nếu chưa có mà không lỗi khi hai giao dịch đầu tiên chạy đồng thời (ON CONFLICT DO NOTHING). */
    @org.springframework.data.jpa.repository.Modifying
    @Query(value = """
            insert into hospital_wallet (id, hospital_id, balance, currency, status, version, created_at, updated_at)
            values (gen_random_uuid(), :hospitalId, 0, 'VND', cast('ACTIVE' as walletstatus), 0, now(), now())
            on conflict (hospital_id) do nothing
            """, nativeQuery = true)
    void insertIfAbsent(@Param("hospitalId") UUID hospitalId);
}
