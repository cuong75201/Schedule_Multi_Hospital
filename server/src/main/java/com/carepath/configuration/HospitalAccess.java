package com.carepath.configuration;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.StaffRole;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.HospitalStaffRepository;

import lombok.RequiredArgsConstructor;

@Component ("hospitalAccess")
@RequiredArgsConstructor 
public class HospitalAccess {
    private final HospitalStaffRepository staffRepository;

    public HospitalStaffEntity requireAppointmentStaff(UUID hospitalId) {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken token) || !token.isAuthenticated()) {
            throw new AppException(ErrorCode.UNAUTHENTICATE);
        }
        return requireAppointmentStaff(hospitalId, CurrentUser.requireUserAccountId(token.getToken()));
    }

    public HospitalStaffEntity requireAppointmentStaff(UUID hospitalId, UUID accountId) {
        if (accountId == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATE);
        }
        return staffRepository
                .findFirstByHospital_IdAndUserAccount_IdAndRoleInAndStatusAndUserAccount_StatusOrderByIdAsc(
                        hospitalId, accountId, List.of(StaffRole.STAFF, StaffRole.ADMIN),
                        EntityStatus.ACTIVE, EntityStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHORIZED));
    }

    public boolean hasAnyRole(UUID hospitalId, Authentication authentication,
                              String... roleNames) {
        if (hospitalId == null
                || !(authentication instanceof JwtAuthenticationToken token)
                || !token.isAuthenticated()) {
            return false;
        }

        var jwt = token.getToken();
        String username = jwt.getClaimAsString("username");

        if (!"USER".equals(jwt.getClaimAsString("accountType"))
                || username == null || username.isBlank() || roleNames.length == 0) {
            return false;
        }


        var roles = Arrays.stream(roleNames).map(StaffRole::valueOf).toList();

        return staffRepository
                .existsByHospital_IdAndUserAccount_UsernameAndRoleInAndStatusAndUserAccount_Status(
                        hospitalId, username, roles, EntityStatus.ACTIVE, EntityStatus.ACTIVE);
    }

    public boolean hasAnyRole(Authentication authentication, String... roleNames) {
        if (!(authentication instanceof JwtAuthenticationToken token)
                || !token.isAuthenticated()
                || roleNames.length == 0) {
            return false;
        }

        var jwt = token.getToken();
        String accountType = jwt.getClaimAsString("accountType");

        if ("SUPERADMIN".equals(accountType)) {
            return true;
        }

        String username = jwt.getClaimAsString("username");
        if (!"USER".equals(accountType) || username == null || username.isBlank()) {
            return false;
        }

        var roles = Arrays.stream(roleNames).map(StaffRole::valueOf).toList();

        return staffRepository
                .existsStaffAssignmentForUserWithAnyRole(
                        username, roles, EntityStatus.ACTIVE, EntityStatus.ACTIVE);
    }
}
