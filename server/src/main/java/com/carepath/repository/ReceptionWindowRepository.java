package com.carepath.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.ReceptionWindowEntity;

public interface ReceptionWindowRepository extends JpaRepository<ReceptionWindowEntity, UUID> {
    List<ReceptionWindowEntity> findAllByHospital_IdAndService_IdAndWindowDate(
            UUID hospitalId, UUID serviceId, LocalDate date);

    List<ReceptionWindowEntity> findAllByHospital_IdAndWindowDateOrderByStartTimeAsc(
            UUID hospitalId, LocalDate date);

    Optional<ReceptionWindowEntity> findByIdAndHospital_Id(UUID id, UUID hospitalId);
}
