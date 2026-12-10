package com.carepath.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.WithdrawalRequestEntity;
import com.carepath.entities.enums.WithdrawalStatus;

import jakarta.persistence.LockModeType;

public interface WithdrawalRequestRepository extends JpaRepository<WithdrawalRequestEntity, UUID> {
    List<WithdrawalRequestEntity> findAllByOrderByRequestedAtDesc();

    List<WithdrawalRequestEntity> findAllByStatusOrderByRequestedAtDesc(WithdrawalStatus status);

    List<WithdrawalRequestEntity> findAllByHospital_IdOrderByRequestedAtDesc(UUID hospitalId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from WithdrawalRequestEntity w where w.id = :id")
    Optional<WithdrawalRequestEntity> findByIdForUpdate(@Param("id") UUID id);
}
