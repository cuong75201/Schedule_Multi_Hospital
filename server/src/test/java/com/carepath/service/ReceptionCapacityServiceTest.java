package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.carepath.contracts.IReceptionCapacityService.ReceptionWindow;
import com.carepath.entities.CapacityCounterEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.WindowStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.CapacityCounterRepository;
import com.carepath.repository.DepartmentRepository;
import com.carepath.repository.DoctorHospitalRepository;
import com.carepath.repository.DoctorScheduleRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.ReceptionWindowRepository;
import com.carepath.repository.ServiceRepository;

class ReceptionCapacityServiceTest {
    private final ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
    private final LocalDate date = LocalDate.of(2026, 12, 10);
    private final HospitalEntity hospital = HospitalEntity.builder().id(UUID.randomUUID()).timezone(zone.getId()).build();
    private final ServiceEntity offeredService = ServiceEntity.builder()
            .id(UUID.randomUUID()).hospital(hospital).status(EntityStatus.ACTIVE).build();
    private final ReceptionWindowRepository windows = mock(ReceptionWindowRepository.class);
    private final CapacityCounterRepository capacities = mock(CapacityCounterRepository.class);
    private final HospitalPolicyRepository policies = mock(HospitalPolicyRepository.class);
    private final HospitalRepository hospitals = mock(HospitalRepository.class);
    private final ServiceRepository services = mock(ServiceRepository.class);
    private final DepartmentRepository departments = mock(DepartmentRepository.class);
    private final DoctorHospitalRepository doctorHospitals = mock(DoctorHospitalRepository.class);
    private final DoctorScheduleRepository schedules = mock(DoctorScheduleRepository.class);
    private final AdminAuditLogger auditLogger = mock(AdminAuditLogger.class);
    private final ReceptionCapacityService service = new ReceptionCapacityService(
            windows, capacities, policies, hospitals, services, departments, doctorHospitals, schedules, auditLogger);

    @Test
    void listsOnlyOpenWindowsInStartTimeOrder() {
        var early = window(8, WindowStatus.OPEN);
        var late = window(11, WindowStatus.OPEN);
        when(windows.findAllByHospital_IdAndService_IdAndWindowDate(hospital.getId(), offeredService.getId(), date))
                .thenReturn(List.of(late, window(9, WindowStatus.FULL), early, window(10, WindowStatus.CLOSED)));

        var result = listWindows();

        assertEquals(List.of(early.getId().toString(), late.getId().toString()),
                result.stream().map(ReceptionWindow::id).toList());
        assertEquals(date.atTime(8, 0).atZone(zone), result.getFirst().startTime());
        assertEquals(10, result.getFirst().capacity());
        assertNull(result.getFirst().doctorId());
    }

    @Test
    void returnsEmptyListIfNoWindowsMatch() {
        when(windows.findAllByHospital_IdAndService_IdAndWindowDate(hospital.getId(), offeredService.getId(), date))
                .thenReturn(List.of());

        assertTrue(listWindows().isEmpty());
    }

    @Test
    void rejectsInvalidIdsBeforeQuerying() {
        var exception = assertThrows(AppException.class,
                () -> service.listOpenWindows("invalid", offeredService.getId().toString(), date));

        assertEquals(ErrorCode.INVALID_KEY, exception.getErrorCode());
        verifyNoInteractions(windows);
    }

    @Test
    void createsWindowWithCounterAndPolicyOverbooking() {
        UUID savedId = UUID.randomUUID();
        when(hospitals.findById(hospital.getId())).thenReturn(Optional.of(hospital));
        when(services.findByIdAndHospital_Id(offeredService.getId(), hospital.getId()))
                .thenReturn(Optional.of(offeredService));
        when(policies.findServicePolicy(hospital.getId(), offeredService.getId())).thenReturn(Optional.empty());
        when(policies.findDefaultPolicy(hospital.getId())).thenReturn(Optional.of(
                HospitalPolicyEntity.builder().allowOverbooking(true).overbookingLimitPct(new BigDecimal("20")).build()));
        when(windows.saveAndFlush(any(ReceptionWindowEntity.class))).thenAnswer(inv -> {
            ReceptionWindowEntity entity = inv.getArgument(0);
            entity.setId(savedId);
            return entity;
        });

        ReceptionWindow created = service.createReceptionWindow(
                hospital.getId(),
                offeredService.getId(),
                null,
                null,
                null,
                date,
                LocalTime.of(8, 0),
                LocalTime.of(9, 0),
                10,
                null);

        assertEquals(savedId.toString(), created.id());
        assertEquals(10, created.capacity());
        assertEquals(2, created.overbookingLimit());
        assertEquals(WindowStatus.OPEN, created.status());

        ArgumentCaptor<CapacityCounterEntity> counterCaptor = ArgumentCaptor.forClass(CapacityCounterEntity.class);
        verify(capacities).save(counterCaptor.capture());
        assertEquals(0, counterCaptor.getValue().getBookedCount());
        verify(auditLogger).log(eq(hospital.getId()), eq("CREATE_RECEPTION_WINDOW"), eq("RECEPTION_WINDOW"),
                eq(savedId.toString()), eq(null), any());
    }

    @Test
    void rejectsCreateWindowWhenStartTimeNotBeforeEndTime() {
        var exception = assertThrows(AppException.class, () -> service.createReceptionWindow(
                hospital.getId(),
                offeredService.getId(),
                null,
                null,
                null,
                date,
                LocalTime.of(10, 0),
                LocalTime.of(9, 0),
                10,
                0));

        assertEquals(ErrorCode.INVALID_KEY, exception.getErrorCode());
        verifyNoInteractions(windows, capacities);
    }

    @Test
    void togglesWindowStatusAndReopensAsFullWhenCapacityReached() {
        var existing = window(8, WindowStatus.CLOSED);
        when(windows.findByIdAndHospital_Id(existing.getId(), hospital.getId())).thenReturn(Optional.of(existing));
        when(capacities.findById(existing.getId())).thenReturn(Optional.of(
                CapacityCounterEntity.builder().windowId(existing.getId()).window(existing).bookedCount(10).build()));
        when(windows.saveAndFlush(any(ReceptionWindowEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        ReceptionWindow updated = service.updateWindowStatus(hospital.getId(), existing.getId(), WindowStatus.OPEN);

        assertEquals(WindowStatus.FULL, updated.status());
    }

    private List<ReceptionWindow> listWindows() {
        return service.listOpenWindows(hospital.getId().toString(), offeredService.getId().toString(), date);
    }

    private ReceptionWindowEntity window(int hour, WindowStatus status) {
        return ReceptionWindowEntity.builder().id(UUID.randomUUID()).hospital(hospital).service(offeredService)
                .windowDate(date).startTime(date.atTime(hour, 0)).endTime(date.atTime(hour + 1, 0))
                .status(status).capacity(10).createdAt(date.atStartOfDay()).updatedAt(date.atStartOfDay()).build();
    }
}
