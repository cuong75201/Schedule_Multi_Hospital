package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;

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

class HospitalStaffServiceTest {
    private final HospitalStaffRepository staffRepository = mock(HospitalStaffRepository.class);
    private final HospitalRepository hospitalRepository = mock(HospitalRepository.class);
    private final UserAccountRepository userAccountRepository = mock(UserAccountRepository.class);
    private final HospitalStaffService service = new HospitalStaffService(
            staffRepository, hospitalRepository, userAccountRepository);

    @Test
    void addStaffAssignsAccountAndRole() {
        UUID hospitalId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).code("BV01").name("BV An Sinh").build();
        UserAccountEntity account = UserAccountEntity.builder().id(accountId).username("admin01").passwordHash("x").build();

        when(hospitalRepository.findById(hospitalId)).thenReturn(Optional.of(hospital));
        when(userAccountRepository.findById(accountId)).thenReturn(Optional.of(account));
        when(staffRepository.existsByHospital_IdAndUserAccount_IdAndStatus(hospitalId, accountId, EntityStatus.ACTIVE))
                .thenReturn(false);
        when(staffRepository.save(any(HospitalStaffEntity.class))).thenAnswer(inv -> {
            HospitalStaffEntity saved = inv.getArgument(0);
            saved.setId(staffId);
            return saved;
        });

        var result = service.addStaff(hospitalId.toString(), "  Nguyễn An  ", "admin", accountId.toString());

        assertEquals(staffId.toString(), result.id());
        assertEquals(hospitalId.toString(), result.hospitalId());
        assertEquals(accountId.toString(), result.userAccountId());
        assertEquals("Nguyễn An", result.fullName());
        assertEquals("ADMIN", result.role());
        assertEquals("ACTIVE", result.status());
    }

    @Test
    void addStaffAllowsNullAccount() {
        UUID hospitalId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).code("BV01").name("BV An Sinh").build();

        when(hospitalRepository.findById(hospitalId)).thenReturn(Optional.of(hospital));
        when(staffRepository.save(any(HospitalStaffEntity.class))).thenAnswer(inv -> {
            HospitalStaffEntity saved = inv.getArgument(0);
            saved.setId(staffId);
            return saved;
        });

        var result = service.addStaff(hospitalId.toString(), "Trần Bình", "STAFF", null);

        assertNull(result.userAccountId());
        assertEquals("STAFF", result.role());
    }

    @Test
    void addStaffRejectsDuplicateActiveAssignment() {
        UUID hospitalId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).code("BV01").name("BV An Sinh").build();
        UserAccountEntity account = UserAccountEntity.builder().id(accountId).username("admin01").passwordHash("x").build();

        when(hospitalRepository.findById(hospitalId)).thenReturn(Optional.of(hospital));
        when(userAccountRepository.findById(accountId)).thenReturn(Optional.of(account));
        when(staffRepository.existsByHospital_IdAndUserAccount_IdAndStatus(hospitalId, accountId, EntityStatus.ACTIVE))
                .thenReturn(true);

        var ex = assertThrows(AppException.class,
                () -> service.addStaff(hospitalId.toString(), "Nguyễn An", "ADMIN", accountId.toString()));
        assertEquals(ErrorCode.CONFLICT, ex.getErrorCode());
    }

    @Test
    void deactivateStaffSetsInactiveStatus() {
        UUID hospitalId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).code("BV01").name("BV An Sinh").build();
        HospitalStaffEntity staff = HospitalStaffEntity.builder()
                .id(staffId).hospital(hospital).fullName("Nguyễn An").role(StaffRole.STAFF)
                .status(EntityStatus.ACTIVE).build();

        when(staffRepository.findById(staffId)).thenReturn(Optional.of(staff));

        service.deactivateStaff(hospitalId, staffId.toString());

        assertEquals(EntityStatus.INACTIVE, staff.getStatus());
        verify(staffRepository).save(staff);
    }

    @Test
    void deactivateStaffRejectsMismatchedHospital() {
        UUID hospitalId = UUID.randomUUID();
        UUID otherHospitalId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).code("BV01").name("BV An Sinh").build();
        HospitalStaffEntity staff = HospitalStaffEntity.builder()
                .id(staffId).hospital(hospital).fullName("Nguyễn An").role(StaffRole.STAFF)
                .status(EntityStatus.ACTIVE).build();

        when(staffRepository.findById(staffId)).thenReturn(Optional.of(staff));

        var ex = assertThrows(AppException.class,
                () -> service.deactivateStaff(otherHospitalId, staffId.toString()));
        assertEquals(ErrorCode.NOT_FOUND, ex.getErrorCode());
    }
}
