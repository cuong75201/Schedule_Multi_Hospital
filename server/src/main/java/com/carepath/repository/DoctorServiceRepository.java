package com.carepath.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.DoctorServiceEntity;
import com.carepath.entities.DoctorServiceId;

public interface DoctorServiceRepository extends JpaRepository<DoctorServiceEntity, DoctorServiceId> {
    List<DoctorServiceEntity> findAllByDoctor_IdAndHospital_Id(UUID doctorId, UUID hospitalId);
    boolean existsByDoctor_IdAndHospital_IdAndService_Id(UUID doctorId, UUID hospitalId, UUID serviceId);
}
