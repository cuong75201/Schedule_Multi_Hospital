package com.carepath.service;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.contracts.IHospitalStaffService;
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
    private final HospitalStaffRepository staffRepository;
    private final HospitalRepository hospitalRepository;
    private final UserAccountRepository userAccountRepository;

    @Override
    @Transactional
    public HospitalStaff addStaff(String hospitalId, String fullName, String role, String userAccountId) {
        UUID parsedHospitalId = parseUuid(hospitalId);
        if (fullName == null || fullName.isBlank()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        StaffRole parsedRole = parseRole(role);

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
                .role(parsedRole)
                .status(EntityStatus.ACTIVE)
                .build();

        return toDto(staffRepository.save(entity));
    }

    @Override
    @Transactional
    public void deactivateStaff(String staffId) {
        deactivateStaff(null, staffId);
    }

    @Transactional
    public void deactivateStaff(UUID expectedHospitalId, String staffId) {
        UUID parsedStaffId = parseUuid(staffId);
        HospitalStaffEntity staff = staffRepository.findById(parsedStaffId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        if (expectedHospitalId != null && !staff.getHospital().getId().equals(expectedHospitalId)) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        staff.setStatus(EntityStatus.INACTIVE);
        staffRepository.save(staff);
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
