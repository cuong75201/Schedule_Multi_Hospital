package com.carepath.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.StaffRole;

public interface HospitalStaffRepository extends JpaRepository<HospitalStaffEntity, UUID> {

    boolean existsByHospital_IdAndUserAccount_IdAndRoleInAndStatusAndUserAccount_Status(
            UUID hospitalId,
            UUID accountId,
            Collection<StaffRole> roles,
            EntityStatus staffStatus,
            EntityStatus accountStatus);

    @EntityGraph(attributePaths = "hospital")
    List<HospitalStaffEntity> findAllByUserAccount_IdAndStatus(
            UUID accountId, EntityStatus status);

    Optional<HospitalStaffEntity> findFirstByHospital_IdAndUserAccount_IdAndRoleInAndStatusAndUserAccount_StatusOrderByIdAsc(
            UUID hospitalId, UUID accountId, Collection<StaffRole> roles, EntityStatus staffStatus,
            EntityStatus accountStatus);

    boolean existsByHospital_IdAndUserAccount_IdAndStatus(
            UUID hospitalId, UUID accountId, EntityStatus status);

    List<HospitalStaffEntity> findAllByHospital_IdAndRole(UUID hospitalId, StaffRole role);
}
