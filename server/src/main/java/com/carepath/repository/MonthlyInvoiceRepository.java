package com.carepath.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.MonthlyInvoiceEntity;

import jakarta.persistence.LockModeType;

public interface MonthlyInvoiceRepository extends JpaRepository<MonthlyInvoiceEntity, UUID> {
    boolean existsByHospital_IdAndPeriodYearAndPeriodMonth(UUID hospitalId, int year, int month);

    List<MonthlyInvoiceEntity> findAllByOrderByPeriodYearDescPeriodMonthDescCreatedAtDesc();

    List<MonthlyInvoiceEntity> findAllByHospital_IdOrderByPeriodYearDescPeriodMonthDesc(UUID hospitalId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from MonthlyInvoiceEntity i where i.id = :id")
    Optional<MonthlyInvoiceEntity> findByIdForUpdate(@Param("id") UUID id);
}
