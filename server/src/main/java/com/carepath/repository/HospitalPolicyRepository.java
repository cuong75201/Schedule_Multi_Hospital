package com.carepath.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.HospitalPolicyEntity;

public interface HospitalPolicyRepository extends JpaRepository<HospitalPolicyEntity, UUID> {
    @Query("""
            select p from HospitalPolicyEntity p
            where p.hospital.id = :hospitalId and p.service.id = :serviceId
            """)
    Optional<HospitalPolicyEntity> findServicePolicy(@Param("hospitalId") UUID hospitalId,
            @Param("serviceId") UUID serviceId);

    @Query("""
            select p from HospitalPolicyEntity p
            where p.hospital.id = :hospitalId and p.service is null
            order by p.createdAt desc, p.id desc
            limit 1
            """)
    Optional<HospitalPolicyEntity> findDefaultPolicy(@Param("hospitalId") UUID hospitalId);

    Optional<HospitalPolicyEntity> findByHospital_IdAndService_Id(UUID hospitalId, UUID serviceId);

    Optional<HospitalPolicyEntity> findFirstByHospital_IdAndServiceIsNull(UUID hospitalId);

    List<HospitalPolicyEntity> findAllByHospital_Id(UUID hospitalId);
}
