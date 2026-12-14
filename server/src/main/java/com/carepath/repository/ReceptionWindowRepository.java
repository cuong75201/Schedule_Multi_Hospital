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

    Optional<ReceptionWindowEntity> findByIdAndHospital_Id(UUID id, UUID hospitalId);

    List<ReceptionWindowEntity> findAllByHospital_IdAndWindowDateOrderByStartTimeAsc(
            UUID hospitalId, LocalDate windowDate);

    List<ReceptionWindowEntity> findAllByHospital_IdAndService_IdAndWindowDateOrderByStartTimeAsc(
            UUID hospitalId, UUID serviceId, LocalDate windowDate);
}
