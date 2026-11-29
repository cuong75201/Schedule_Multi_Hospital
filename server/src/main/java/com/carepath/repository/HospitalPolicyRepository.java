package com.carepath.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.HospitalPolicyEntity;

public interface HospitalPolicyRepository extends JpaRepository<HospitalPolicyEntity, UUID> {
    Optional<HospitalPolicyEntity> findByHospital_IdAndService_Id(UUID hospitalId, UUID serviceId);

    Optional<HospitalPolicyEntity> findFirstByHospital_IdAndServiceIsNull(UUID hospitalId);

    List<HospitalPolicyEntity> findAllByHospital_Id(UUID hospitalId);
}
