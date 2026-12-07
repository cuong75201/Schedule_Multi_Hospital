package com.carepath.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.ReceptionWindowEntity;

public interface ReceptionWindowRepository extends JpaRepository<ReceptionWindowEntity, UUID> {
    List<ReceptionWindowEntity> findAllByHospital_IdAndService_IdAndWindowDate(
            UUID hospitalId, UUID serviceId, LocalDate date);
}
