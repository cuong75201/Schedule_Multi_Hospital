package com.carepath.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.StaffRole;

public interface HospitalStaffRepository extends JpaRepository<HospitalStaffEntity, UUID> {

    boolean existsByHospital_IdAndUserAccount_UsernameAndRoleInAndStatusAndUserAccount_Status(
            UUID hospitalId,
            String username,
            Collection<StaffRole> roles,
            EntityStatus staffStatus,
            EntityStatus accountStatus);

    // boolean existsByUserAccount_UsernameAndRoleInAndStatusAndUserAccount_Status(
    //         String username,
    //         Collection<StaffRole> roles,
    //         EntityStatus staffStatus,
    //         EntityStatus accountStatus);

    /**
     * Kiểm tra user có được phân công ở bất kỳ bệnh viện nào không,
     * với vai trò nằm trong danh sách cho phép và cả phân công lẫn tài khoản
     * đang ở trạng thái tương ứng (thường là ACTIVE).
     * Không lọc theo hospitalId nên chỉ cần tồn tại ở một bệnh viện là đủ.
     */
    @Query("""
            select (count(hs) > 0)
            from HospitalStaffEntity hs
            where hs.userAccount.username = :username
              and hs.role in :roles
              and hs.status = :staffStatus
              and hs.userAccount.status = :accountStatus
            """)
    boolean existsStaffAssignmentForUserWithAnyRole(
            @Param("username") String username,
            @Param("roles") Collection<StaffRole> roles,
            @Param("staffStatus") EntityStatus staffStatus,
            @Param("accountStatus") EntityStatus accountStatus);

    @EntityGraph(attributePaths = "hospital")
    List<HospitalStaffEntity> findAllByUserAccount_IdAndStatus(
            UUID accountId, EntityStatus status);

    Optional<HospitalStaffEntity> findFirstByHospital_IdAndUserAccount_IdAndRoleInAndStatusAndUserAccount_StatusOrderByIdAsc(
            UUID hospitalId, UUID accountId, Collection<StaffRole> roles, EntityStatus staffStatus,
            EntityStatus accountStatus);

    boolean existsByHospital_IdAndUserAccount_IdAndStatus(
            UUID hospitalId, UUID accountId, EntityStatus status);

    @Query("""
            select count(hs)
            from HospitalStaffEntity hs
            where hs.hospital.id = :hospitalId
              and hs.role = :role
              and hs.status = :staffStatus
              and hs.userAccount is not null
              and hs.userAccount.status = :accountStatus
            """)
    long countActiveAccountsByHospitalAndRole(
            @Param("hospitalId") UUID hospitalId,
            @Param("role") StaffRole role,
            @Param("staffStatus") EntityStatus staffStatus,
            @Param("accountStatus") EntityStatus accountStatus);

    List<HospitalStaffEntity> findAllByHospital_IdAndRole(UUID hospitalId, StaffRole role);

    List<HospitalStaffEntity> findAllByHospital_IdAndUserAccount_IdIn(UUID hospitalId,
            java.util.Collection<UUID> userAccountIds);
}
