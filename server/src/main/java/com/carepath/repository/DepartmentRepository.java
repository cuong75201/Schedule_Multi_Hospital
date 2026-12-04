package com.carepath.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.DepartmentEntity;

public interface DepartmentRepository extends JpaRepository<DepartmentEntity, UUID> {
    List<DepartmentEntity> findAllByHospitalId(UUID hospitalId);
    Optional<DepartmentEntity> findByIdAndHospital_Id(UUID departmentID, UUID hospitalId);

}
