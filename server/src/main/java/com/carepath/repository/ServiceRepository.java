package com.carepath.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.ServiceEntity;

public interface ServiceRepository extends JpaRepository<ServiceEntity, UUID> {
    @Override
    @EntityGraph(attributePaths = "hospital")
    Page<ServiceEntity> findAll(Pageable pageable);

    @EntityGraph(attributePaths = "hospital")
    Page<ServiceEntity> findAllByHospital_Id(UUID hospitalId, Pageable pageable);

    List<ServiceEntity> findAllByIdInAndHospital_Id(List<UUID> serviceUUIDs, UUID hospitalId);

}
