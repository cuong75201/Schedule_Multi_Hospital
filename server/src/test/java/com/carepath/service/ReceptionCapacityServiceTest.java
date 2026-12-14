package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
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

import com.carepath.contracts.IReceptionCapacityService.ReceptionWindow;
import com.carepath.entities.CapacityCounterEntity;
import com.carepath.entities.DepartmentEntity;
import com.carepath.entities.DoctorEntity;
import com.carepath.entities.DoctorScheduleEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.ScheduleStatus;
import com.carepath.entities.enums.Shift;
import com.carepath.entities.enums.WindowStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.CapacityCounterRepository;
import com.carepath.repository.DoctorScheduleRepository;
import com.carepath.repository.DoctorServiceRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.ReceptionWindowRepository;
import com.carepath.repository.ServiceRepository;

class ReceptionCapacityServiceTest {
    private final ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
    private final LocalDate date = LocalDate.of(2026, 12, 20);
    private final HospitalEntity hospital = HospitalEntity.builder().id(UUID.randomUUID()).timezone(zone.getId()).build();
    private final DepartmentEntity department = DepartmentEntity.builder().id(UUID.randomUUID()).hospital(hospital).code("NOI").name("Nội tổng quát").build();
    private final ServiceEntity offeredService = ServiceEntity.builder()
            .id(UUID.randomUUID()).hospital(hospital).department(department)
            .code("KHAM-NOI").name("Khám nội").durationMin(30).requiresDoctorSelection(true).status(EntityStatus.ACTIVE).build();
    private final ServiceEntity unassignedService = ServiceEntity.builder()
            .id(UUID.randomUUID()).hospital(hospital).department(department)
            .code("SIEU-AM").name("Siêu âm").durationMin(20).requiresDoctorSelection(false).status(EntityStatus.ACTIVE).build();
    private final DoctorEntity doctor = DoctorEntity.builder().id(UUID.randomUUID()).fullName("BS. Nguyễn An").build();
    private final DoctorScheduleEntity schedule = DoctorScheduleEntity.builder()
            .id(UUID.randomUUID()).hospital(hospital).department(department).doctor(doctor)
            .scheduleDate(date).shift(Shift.MORNING).startTime(LocalTime.of(8, 0)).endTime(LocalTime.of(11, 0))
            .status(ScheduleStatus.ACTIVE).build();

    private final ReceptionWindowRepository windows = mock(ReceptionWindowRepository.class);
    private final CapacityCounterRepository counters = mock(CapacityCounterRepository.class);
    private final HospitalPolicyRepository policies = mock(HospitalPolicyRepository.class);
    private final DoctorScheduleRepository schedules = mock(DoctorScheduleRepository.class);
    private final ServiceRepository services = mock(ServiceRepository.class);
    private final DoctorServiceRepository doctorServices = mock(DoctorServiceRepository.class);
    private final HospitalRepository hospitals = mock(HospitalRepository.class);
    private final AdminAuditLogger auditLogger = mock(AdminAuditLogger.class);

    private final ReceptionCapacityService service = new ReceptionCapacityService(
            windows, counters, policies, schedules, services, doctorServices, hospitals, auditLogger);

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
    void generatesDraftFromScheduleAndPolicy() {
        when(schedules.findByIdAndHospital_Id(schedule.getId(), hospital.getId())).thenReturn(Optional.of(schedule));
        when(services.findById(offeredService.getId())).thenReturn(Optional.of(offeredService));
        when(doctorServices.existsByDoctor_IdAndHospital_IdAndService_Id(
                doctor.getId(), hospital.getId(), offeredService.getId())).thenReturn(true);
        when(policies.findServicePolicy(hospital.getId(), offeredService.getId()))
                .thenReturn(Optional.of(HospitalPolicyEntity.builder()
                        .hospital(hospital).allowOverbooking(true).overbookingLimitPct(BigDecimal.valueOf(50)).build()));

        var draft = service.generateReceptionWindows(hospital.getId(), schedule.getId(), offeredService.getId());

        assertEquals(6, draft.suggestedCapacity());
        assertEquals(3, draft.suggestedOverbookingLimit());
        assertEquals(date.atTime(8, 0).atZone(zone), draft.startTime());
        assertEquals(date.atTime(11, 0).atZone(zone), draft.endTime());
        assertEquals(doctor.getId().toString(), draft.doctorId());
    }

    @Test
    void rejectsDraftWhenDoctorNotAssignedToDoctorRequiredService() {
        when(schedules.findByIdAndHospital_Id(schedule.getId(), hospital.getId())).thenReturn(Optional.of(schedule));
        when(services.findById(offeredService.getId())).thenReturn(Optional.of(offeredService));
        when(doctorServices.existsByDoctor_IdAndHospital_IdAndService_Id(
                doctor.getId(), hospital.getId(), offeredService.getId())).thenReturn(false);

        var exception = assertThrows(AppException.class,
                () -> service.generateReceptionWindows(hospital.getId(), schedule.getId(), offeredService.getId()));

        assertEquals(ErrorCode.CONFLICT, exception.getErrorCode());
    }

    @Test
    void opensWindowFromScheduleAndCreatesCapacityCounter() {
        when(schedules.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(services.findById(offeredService.getId())).thenReturn(Optional.of(offeredService));
        when(doctorServices.existsByDoctor_IdAndHospital_IdAndService_Id(
                doctor.getId(), hospital.getId(), offeredService.getId())).thenReturn(true);
        when(windows.findAllByHospital_IdAndService_IdAndWindowDate(hospital.getId(), offeredService.getId(), date))
                .thenReturn(List.of());
        when(policies.findServicePolicy(hospital.getId(), offeredService.getId())).thenReturn(Optional.empty());
        when(policies.findDefaultPolicy(hospital.getId()))
                .thenReturn(Optional.of(HospitalPolicyEntity.builder()
                        .hospital(hospital).allowOverbooking(true).overbookingLimitPct(BigDecimal.valueOf(20)).build()));
        when(windows.saveAndFlush(any(ReceptionWindowEntity.class))).thenAnswer(inv -> {
            ReceptionWindowEntity entity = inv.getArgument(0);
            entity.setId(UUID.randomUUID());
            return entity;
        });
        when(counters.saveAndFlush(any(CapacityCounterEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        var created = service.openReceptionWindow(schedule.getId().toString(), offeredService.getId().toString(), 10);

        assertEquals(WindowStatus.OPEN, created.status());
        assertEquals(10, created.capacity());
        assertEquals(2, created.overbookingLimit());
        assertEquals(doctor.getId().toString(), created.doctorId());
        verify(counters).saveAndFlush(any(CapacityCounterEntity.class));
        verify(auditLogger).log(eq(hospital.getId()), eq("CREATE"), eq("ReceptionWindow"), any(), eq(null), any());
    }

    @Test
    void createsUnassignedHospitalWindowWithoutSchedule() {
        when(hospitals.findById(hospital.getId())).thenReturn(Optional.of(hospital));
        when(services.findById(unassignedService.getId())).thenReturn(Optional.of(unassignedService));
        when(windows.findAllByHospital_IdAndService_IdAndWindowDate(hospital.getId(), unassignedService.getId(), date))
                .thenReturn(List.of());
        when(windows.saveAndFlush(any(ReceptionWindowEntity.class))).thenAnswer(inv -> {
            ReceptionWindowEntity entity = inv.getArgument(0);
            entity.setId(UUID.randomUUID());
            return entity;
        });
        when(counters.saveAndFlush(any(CapacityCounterEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        var created = service.createHospitalWindow(
                hospital.getId(), unassignedService.getId(), null,
                date, LocalTime.of(8, 30), LocalTime.of(9, 0), 8, 1);

        assertNull(created.doctorId());
        assertNull(created.scheduleId());
        assertEquals(8, created.capacity());
        assertEquals(1, created.overbookingLimit());
        assertEquals(0, created.bookedCount());
    }

    @Test
    void generatesBatchWindowsFromSchedule() {
        when(schedules.findByIdAndHospital_Id(schedule.getId(), hospital.getId())).thenReturn(Optional.of(schedule));
        when(services.findById(offeredService.getId())).thenReturn(Optional.of(offeredService));
        when(doctorServices.existsByDoctor_IdAndHospital_IdAndService_Id(
                doctor.getId(), hospital.getId(), offeredService.getId())).thenReturn(true);
        when(windows.findAllByHospital_IdAndService_IdAndWindowDate(hospital.getId(), offeredService.getId(), date))
                .thenReturn(List.of());
        when(windows.saveAndFlush(any(ReceptionWindowEntity.class))).thenAnswer(inv -> {
            ReceptionWindowEntity entity = inv.getArgument(0);
            entity.setId(UUID.randomUUID());
            return entity;
        });
        when(counters.saveAndFlush(any(CapacityCounterEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        var created = service.generateBatchWindowsFromSchedule(
                hospital.getId(), schedule.getId(), offeredService.getId(), 60, 5, 0);

        assertEquals(3, created.size());
        assertEquals(date.atTime(8, 0).atZone(zone), created.get(0).startTime());
        assertEquals(date.atTime(9, 0).atZone(zone), created.get(0).endTime());
        assertEquals(date.atTime(10, 0).atZone(zone), created.get(2).startTime());
        assertEquals(date.atTime(11, 0).atZone(zone), created.get(2).endTime());
        verify(counters, times(3)).saveAndFlush(any(CapacityCounterEntity.class));
    }

    @Test
    void updatesCapacityAndRejectsBelowBookedCount() {
        var target = window(9, WindowStatus.OPEN);
        var counter = CapacityCounterEntity.builder().windowId(target.getId()).window(target).bookedCount(6).build();
        when(windows.findByIdAndHospital_Id(target.getId(), hospital.getId())).thenReturn(Optional.of(target));
        when(counters.findById(target.getId())).thenReturn(Optional.of(counter));
        when(windows.saveAndFlush(any(ReceptionWindowEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        var rejected = assertThrows(AppException.class,
                () -> service.updateHospitalWindowCapacity(hospital.getId(), target.getId(), 5, 0));
        assertEquals(ErrorCode.CONFLICT, rejected.getErrorCode());

        var updatedFull = service.updateHospitalWindowCapacity(hospital.getId(), target.getId(), 6, 0);
        assertEquals(WindowStatus.FULL, updatedFull.status());

        var updatedOpen = service.updateHospitalWindowCapacity(hospital.getId(), target.getId(), 8, 1);
        assertEquals(WindowStatus.OPEN, updatedOpen.status());
    }

    @Test
    void closesAndReopensWindow() {
        var target = window(9, WindowStatus.OPEN);
        var counter = CapacityCounterEntity.builder().windowId(target.getId()).window(target).bookedCount(10).build();
        when(windows.findByIdAndHospital_Id(target.getId(), hospital.getId())).thenReturn(Optional.of(target));
        when(counters.findById(target.getId())).thenReturn(Optional.of(counter));
        when(windows.saveAndFlush(any(ReceptionWindowEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        var closed = service.closeHospitalWindow(hospital.getId(), target.getId(), "Bảo trì phòng khám");
        assertEquals(WindowStatus.CLOSED, closed.status());

        var reopened = service.reopenHospitalWindow(hospital.getId(), target.getId());
        assertEquals(WindowStatus.FULL, reopened.status());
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
