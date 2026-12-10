package com.carepath.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.HospitalEntity;

import jakarta.persistence.LockModeType;

public interface HospitalRepository extends JpaRepository<HospitalEntity, UUID>, JpaSpecificationExecutor<HospitalEntity> {
    long countByStatus(com.carepath.entities.enums.HospitalStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select h from HospitalEntity h where h.id = :id")
    Optional<HospitalEntity> findByIdForQueueUpdate(@Param("id") UUID id);
}
