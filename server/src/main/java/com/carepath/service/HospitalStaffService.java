package com.carepath.service;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.configuration.CurrentUser;
import com.carepath.contracts.IHospitalStaffService;
import com.carepath.dto.request.RegisterRequest;
import com.carepath.dto.response.RegisterResponse;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.UserAccountEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.StaffRole;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.HospitalStaffRepository;
import com.carepath.repository.UserAccountRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class HospitalStaffService implements IHospitalStaffService {
    private final AccountService accountService;
    private final HospitalStaffRepository staffRepository;
    private final HospitalRepository hospitalRepository;
    private final UserAccountRepository userAccountRepository;
    private final AdminAuditLogger adminAuditLogger;

    @Override
    @Transactional
    public HospitalStaff addStaff(String hospitalId, String fullName, String userAccountId) {
        UUID parsedHospitalId = parseUuid(hospitalId);
        if (fullName == null || fullName.isBlank()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        HospitalEntity hospital = hospitalRepository.findById(parsedHospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));

        UserAccountEntity userAccount = null;
        if (userAccountId != null && !userAccountId.isBlank()) {
            UUID parsedAccountId = parseUuid(userAccountId);
            userAccount = userAccountRepository.findById(parsedAccountId)
                    .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
            if (staffRepository.existsByHospital_IdAndUserAccount_IdAndStatus(
                    parsedHospitalId, parsedAccountId, EntityStatus.ACTIVE)) {
                throw new AppException(ErrorCode.CONFLICT);
            }
        }

        HospitalStaffEntity entity = HospitalStaffEntity.builder()
                .hospital(hospital)
                .userAccount(userAccount)
                .fullName(fullName.strip())
                .role(StaffRole.STAFF)
                .status(EntityStatus.ACTIVE)
                .build();

        HospitalStaffEntity saved = staffRepository.save(entity);
        adminAuditLogger.log(parsedHospitalId, "CREATE", "HospitalStaff", saved.getId().toString(), null,
                Map.of("fullName", saved.getFullName(), "role", StaffRole.STAFF.name()));
        return toDto(saved);
    }

    @Override
    @Transactional
    public HospitalStaff updateStaff(String hospitalId, String staffId, String fullName) {
        UUID parsedHospitalId = parseUuid(hospitalId);
        if (fullName == null || fullName.isBlank()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        HospitalStaffEntity staff = staffRepository.findById(parseUuid(staffId))
                .filter(item -> item.getHospital().getId().equals(parsedHospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        Map<String, Object> oldValue = Map.of("fullName", staff.getFullName());
        staff.setFullName(fullName.strip());
        HospitalStaffEntity updated = staffRepository.save(staff);
        adminAuditLogger.log(parsedHospitalId, "UPDATE", "HospitalStaff", updated.getId().toString(), oldValue,
                Map.of("fullName", updated.getFullName()));
        return toDto(updated);
    }

    @Override
    @Transactional
    public HospitalStaff createStaffAccount(String hospitalId, RegisterRequest request) {
        UUID parsedHospitalId = parseUuid(hospitalId);
        if (!hospitalRepository.existsById(parsedHospitalId)) {
            throw new AppException(ErrorCode.HOSPITAL_NOT_FOUND);
        }
        RegisterResponse registered = accountService.createUser(request);
        return addStaff(parsedHospitalId.toString(), request.getFullName(), registered.accountId().toString());
    }

    @Override
    @Transactional
    public void deactivateStaff(String staffId) {
        deactivateStaff(null, staffId);
    }

    @Override
    @Transactional
    public void deactivateStaff(UUID expectedHospitalId, String staffId) {
        UUID parsedStaffId = parseUuid(staffId);
        HospitalStaffEntity staff = staffRepository.findById(parsedStaffId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        if (expectedHospitalId != null && !staff.getHospital().getId().equals(expectedHospitalId)) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        if (staff.getStatus() != EntityStatus.ACTIVE) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        preventSelfDeactivation(staff);
        if (staff.getRole() == StaffRole.ADMIN
                && staff.getUserAccount() != null
                && staff.getUserAccount().getStatus() == EntityStatus.ACTIVE
                && staffRepository.countActiveAccountsByHospitalAndRole(
                        staff.getHospital().getId(), StaffRole.ADMIN, EntityStatus.ACTIVE,
                        EntityStatus.ACTIVE) <= 1) {
            throw new AppException(ErrorCode.LAST_HOSPITAL_ADMIN_NOT_ALLOWED);
        }
        String oldStatus = staff.getStatus().name();
        staff.setStatus(EntityStatus.INACTIVE);
        staffRepository.save(staff);
        adminAuditLogger.log(staff.getHospital().getId(), "DEACTIVATE", "HospitalStaff", staff.getId().toString(),
                Map.of("status", oldStatus), Map.of("status", staff.getStatus().name()));
    }

    @Override
    @Transactional
    public void activateStaff(UUID hospitalId, String staffId) {
        UUID parsedStaffId = parseUuid(staffId);
        HospitalStaffEntity staff = staffRepository.findById(parsedStaffId)
                .filter(item -> item.getHospital().getId().equals(hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        if (staff.getStatus() != EntityStatus.INACTIVE) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        String oldStatus = staff.getStatus().name();
        staff.setStatus(EntityStatus.ACTIVE);
        staffRepository.save(staff);
        adminAuditLogger.log(hospitalId, "ACTIVATE", "HospitalStaff", staff.getId().toString(),
                Map.of("status", oldStatus), Map.of("status", staff.getStatus().name()));
    }

    @Override
    @Transactional(readOnly = true)
    public List<HospitalStaff> listStaffByRole(String hospitalId, String role) {
        UUID parsedHospitalId = parseUuid(hospitalId);
        StaffRole parsedRole = parseRole(role);
        return staffRepository.findAllByHospital_IdAndRole(parsedHospitalId, parsedRole)
                .stream()
                .map(this::toDto)
                .toList();
    }

    private UUID parseUuid(String value) {
        if (value == null || value.isBlank()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        try {
            return UUID.fromString(value.strip());
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
    }

    private StaffRole parseRole(String role) {
        if (role == null || role.isBlank()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        try {
            return StaffRole.valueOf(role.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
    }

    private void preventSelfDeactivation(HospitalStaffEntity staff) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken token)
                || !"USER".equals(token.getToken().getClaimAsString("accountType"))
                || staff.getUserAccount() == null) {
            return;
        }
        UUID currentAccountId = CurrentUser.requireUserAccountId(token.getToken());
        if (currentAccountId.equals(staff.getUserAccount().getId())) {
            throw new AppException(ErrorCode.SELF_STAFF_DEACTIVATION_NOT_ALLOWED);
        }
    }

    private HospitalStaff toDto(HospitalStaffEntity entity) {
        return new HospitalStaff(
                entity.getId().toString(),
                entity.getHospital().getId().toString(),
                entity.getUserAccount() == null ? null : entity.getUserAccount().getId().toString(),
                entity.getFullName(),
                entity.getRole().name(),
                entity.getStatus().name());
    }
}
