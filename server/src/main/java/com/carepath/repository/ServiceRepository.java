package com.carepath.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import com.carepath.entities.ServiceEntity;

public interface ServiceRepository extends JpaRepository<ServiceEntity, UUID>, JpaSpecificationExecutor<ServiceEntity> {
    @Override
    @EntityGraph(attributePaths = "hospital")
    Page<ServiceEntity> findAll(Pageable pageable);

    @Override
    @EntityGraph(attributePaths = "hospital")
    Page<ServiceEntity> findAll(Specification<ServiceEntity> spec, Pageable pageable);

    @EntityGraph(attributePaths = "hospital")
    Page<ServiceEntity> findAllByHospital_Id(UUID hospitalId, Pageable pageable);

    @EntityGraph(attributePaths = "hospital")
    Page<ServiceEntity> findAllByDepartment_Code(String departmentCode, Pageable pageable);

    @EntityGraph(attributePaths = "hospital")
    Page<ServiceEntity> findAllByHospital_IdAndDepartment_Code(UUID hospitalId, String departmentCode, Pageable pageable);

    List<ServiceEntity> findAllByIdInAndHospital_Id(List<UUID> serviceUUIDs, UUID hospitalId);

    Optional<ServiceEntity> findByIdAndHospital_Id(UUID id, UUID hospitalId);
}
