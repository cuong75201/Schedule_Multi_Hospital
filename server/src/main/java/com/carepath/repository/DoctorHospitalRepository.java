package com.carepath.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.DoctorHospitalEntity;
import com.carepath.entities.DoctorHospitalId;
import com.carepath.entities.enums.EntityStatus;

public interface DoctorHospitalRepository extends JpaRepository<DoctorHospitalEntity, DoctorHospitalId> {
    @EntityGraph(attributePaths = "doctor")
    List<DoctorHospitalEntity> findAllByHospital_Id(UUID hospitalId);

    @EntityGraph(attributePaths = "doctor")
    List<DoctorHospitalEntity> findAllByHospital_IdAndStatus(UUID hospitalId, EntityStatus status);
}
