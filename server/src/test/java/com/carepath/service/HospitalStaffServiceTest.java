package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.any;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.UserAccountEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.StaffRole;
import com.carepath.dto.request.RegisterRequest;
import com.carepath.dto.response.RegisterResponse;
import com.carepath.contracts.IHospitalStaffService;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.HospitalStaffRepository;
import com.carepath.repository.UserAccountRepository;

class HospitalStaffServiceTest {
    private final HospitalStaffRepository staffRepository = mock(HospitalStaffRepository.class);
    private final AdminAuditLogger adminAuditLogger = mock(AdminAuditLogger.class);
    private final HospitalStaffService service = new HospitalStaffService(
            mock(AccountService.class),
            staffRepository,
            mock(HospitalRepository.class),
            mock(UserAccountRepository.class),
            adminAuditLogger);

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void preventsAnAdminFromDeactivatingTheirOwnHospitalAssignment() {
        UUID accountId = UUID.randomUUID();
        UUID hospitalId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        HospitalStaffEntity self = staffEntity(staffId, hospitalId, accountId, StaffRole.ADMIN, EntityStatus.ACTIVE);
        when(staffRepository.findById(staffId)).thenReturn(Optional.of(self));
        Jwt jwt = Jwt.withTokenValue("token")
                .header("alg", "none")
                .subject(accountId.toString())
                .claim("accountType", "USER")
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));

        AppException error = assertThrows(
                AppException.class, () -> service.deactivateStaff(hospitalId, staffId.toString()));

        assertEquals(ErrorCode.SELF_STAFF_DEACTIVATION_NOT_ALLOWED, error.getErrorCode());
        verify(staffRepository, never()).save(self);
    }

    @Test
    void preventsDeactivatingTheLastActiveHospitalAdminAccount() {
        UUID accountId = UUID.randomUUID();
        UUID hospitalId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        HospitalStaffEntity admin = staffEntity(staffId, hospitalId, accountId, StaffRole.ADMIN, EntityStatus.ACTIVE);
        when(staffRepository.findById(staffId)).thenReturn(Optional.of(admin));
        when(staffRepository.countActiveAccountsByHospitalAndRole(
                hospitalId, StaffRole.ADMIN, EntityStatus.ACTIVE, EntityStatus.ACTIVE)).thenReturn(1L);

        AppException error = assertThrows(
                AppException.class, () -> service.deactivateStaff(hospitalId, staffId.toString()));

        assertEquals(ErrorCode.LAST_HOSPITAL_ADMIN_NOT_ALLOWED, error.getErrorCode());
        verify(staffRepository, never()).save(admin);
    }

    @Test
    void reactivatesAnInactiveStaffAssignment() {
        UUID hospitalId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        HospitalStaffEntity staff = staffEntity(
                staffId, hospitalId, null, StaffRole.STAFF, EntityStatus.INACTIVE);
        when(staffRepository.findById(staffId)).thenReturn(Optional.of(staff));

        service.activateStaff(hospitalId, staffId.toString());

        assertEquals(EntityStatus.ACTIVE, staff.getStatus());
        verify(staffRepository).save(staff);
        verify(adminAuditLogger).log(
                hospitalId,
                "ACTIVATE",
                "HospitalStaff",
                staffId.toString(),
                java.util.Map.of("status", "INACTIVE"),
                java.util.Map.of("status", "ACTIVE"));
    }

    @Test
    void createsAStaffAccountAndLinksItWithStaffRole() {
        UUID hospitalId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        AccountService accounts = mock(AccountService.class);
        HospitalStaffRepository staff = mock(HospitalStaffRepository.class);
        HospitalRepository hospitals = mock(HospitalRepository.class);
        UserAccountRepository users = mock(UserAccountRepository.class);
        AdminAuditLogger auditLogger = mock(AdminAuditLogger.class);
        HospitalStaffService staffService =
                new HospitalStaffService(accounts, staff, hospitals, users, auditLogger);
        RegisterRequest request = RegisterRequest.builder()
                .fullName("New Staff")
                .username("newstaff")
                .password("initial-password")
                .confirmPassword("initial-password")
                .build();
        UserAccountEntity account = UserAccountEntity.builder().id(accountId).status(EntityStatus.ACTIVE).build();
        when(hospitals.existsById(hospitalId)).thenReturn(true);
        when(hospitals.findById(hospitalId))
                .thenReturn(Optional.of(HospitalEntity.builder().id(hospitalId).build()));
        when(accounts.createUser(request)).thenReturn(new RegisterResponse(accountId, "newstaff", false));
        when(users.findById(accountId)).thenReturn(Optional.of(account));
        when(staff.save(any(HospitalStaffEntity.class))).thenAnswer(invocation -> {
            HospitalStaffEntity saved = invocation.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        IHospitalStaffService.HospitalStaff result =
                staffService.createStaffAccount(hospitalId.toString(), request);

        assertEquals(accountId.toString(), result.userAccountId());
        assertEquals("STAFF", result.role());
        verify(accounts).createUser(request);
    }

    private static HospitalStaffEntity staffEntity(
            UUID staffId,
            UUID hospitalId,
            UUID accountId,
            StaffRole role,
            EntityStatus status) {
        UserAccountEntity account = accountId == null
                ? null
                : UserAccountEntity.builder().id(accountId).status(EntityStatus.ACTIVE).build();
        return HospitalStaffEntity.builder()
                .id(staffId)
                .hospital(HospitalEntity.builder().id(hospitalId).build())
                .userAccount(account)
                .fullName("Test Staff")
                .role(role)
                .status(status)
                .build();
    }
}
