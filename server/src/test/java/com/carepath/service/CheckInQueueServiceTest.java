package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.AppointmentStatusHistoryEntity;
import com.carepath.entities.CheckInEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.PatientEntity;
import com.carepath.entities.QueueEntryEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.UserAccountEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.entities.enums.CheckInMethod;
import com.carepath.entities.enums.QueueStatus;
import com.carepath.entities.enums.StaffRole;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.AppointmentStatusHistoryRepository;
import com.carepath.repository.CapacityCounterRepository;
import com.carepath.repository.CheckInRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.HospitalStaffRepository;
import com.carepath.repository.QueueEntryRepository;
import com.carepath.repository.QueueEntryRepository.QueueEntryScope;
import com.carepath.repository.UserAccountRepository;

class CheckInQueueServiceTest {
    private final AppointmentRepository appointments = mock(AppointmentRepository.class);
    private final AppointmentStatusHistoryRepository history = mock(AppointmentStatusHistoryRepository.class);
    private final HospitalPolicyRepository policies = mock(HospitalPolicyRepository.class);
    private final HospitalStaffRepository staff = mock(HospitalStaffRepository.class);
    private final UserAccountRepository accounts = mock(UserAccountRepository.class);
    private final CheckInRepository checkIns = mock(CheckInRepository.class);
    private final QueueEntryRepository queue = mock(QueueEntryRepository.class);
    private final HospitalRepository hospitals = mock(HospitalRepository.class);
    private final HospitalAccess hospitalAccess = mock(HospitalAccess.class);
    private final IPaymentWalletService paymentWalletService = mock(IPaymentWalletService.class);
    private final CheckInQueueService service = new CheckInQueueService(
            appointments, history, policies, staff, accounts, checkIns, queue, hospitals, hospitalAccess,
            mock(CapacityCounterRepository.class), paymentWalletService);

    private final HospitalEntity hospital = HospitalEntity.builder().id(UUID.randomUUID()).build();
    private final ServiceEntity specialty = ServiceEntity.builder().id(UUID.randomUUID()).build();
    private final PatientEntity patient = PatientEntity.builder().id(UUID.randomUUID()).build();
    private final UserAccountEntity account = UserAccountEntity.builder().id(UUID.randomUUID()).patient(patient).build();
    private final ReceptionWindowEntity window = ReceptionWindowEntity.builder().build();
    private final AppointmentEntity appointment = AppointmentEntity.builder().id(UUID.randomUUID())
            .hospital(hospital).service(specialty).window(window).patient(patient).priorityFlag(true).build();

    @BeforeEach
    void setUp() {
        when(accounts.findById(account.getId())).thenReturn(Optional.of(account));
        when(appointments.findByIdForUpdate(appointment.getId()))
                .thenReturn(Optional.of(appointment));
        when(policies.findDefaultPolicy(hospital.getId())).thenReturn(Optional.of(HospitalPolicyEntity.builder().build()));
        when(checkIns.save(any(CheckInEntity.class))).thenAnswer(invocation -> {
            CheckInEntity checkIn = invocation.getArgument(0);
            checkIn.setId(UUID.randomUUID());
            return checkIn;
        });
    }

    @Test
    void lateStaffCheckInRecordsOneTimestampAndMovesAppointmentToWaiting() {
        setStartInMinutes(-5);
        var employee = HospitalStaffEntity.builder().id(UUID.randomUUID()).hospital(hospital)
                .role(StaffRole.STAFF).userAccount(account).build();
        when(staff.findById(employee.getId())).thenReturn(Optional.of(employee));
        when(appointments.findByIdAndHospitalIdForUpdate(appointment.getId(), hospital.getId()))
                .thenReturn(Optional.of(appointment));
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));
        when(queue.findLastPosition(hospital.getId(), window.getWindowDate())).thenReturn(3);

        var result = service.checkIn(appointment.getId().toString(), CheckInMethod.STAFF,
                employee.getId().toString(), "Đã tiếp nhận");

        var checkIn = ArgumentCaptor.forClass(CheckInEntity.class);
        var entry = ArgumentCaptor.forClass(QueueEntryEntity.class);
        var change = ArgumentCaptor.forClass(AppointmentStatusHistoryEntity.class);
        verify(checkIns).save(checkIn.capture());
        verify(queue).saveAndFlush(entry.capture());
        verify(history).save(change.capture());
        assertTrue(result.isLate());
        assertTrue(checkIn.getValue().isLate());
        assertEquals("Đã tiếp nhận", checkIn.getValue().getNote());
        assertEquals(employee.getId(), result.checkedInById());
        assertEquals(appointment.getCheckedInAt(), checkIn.getValue().getCheckedInAt());
        assertEquals(AppointmentStatus.WAITING, appointment.getStatus());
        assertEquals(QueueStatus.WAITING, entry.getValue().getStatus());
        assertEquals(window.getWindowDate(), entry.getValue().getQueueDate());
        assertEquals(4, entry.getValue().getQueuePosition());
        assertTrue(entry.getValue().isPriorityFlag());
        assertEquals(account.getId().toString(), change.getValue().getChangedBy());
        assertEquals(AppointmentStatus.BOOKED, change.getValue().getFromStatus());
        assertEquals(AppointmentStatus.WAITING, change.getValue().getToStatus());
    }

    @Test
    void rejectsCheckInTooEarly() {
        setStartInMinutes(60);
        assertRejectedWithoutChanges(ErrorCode.CHECK_IN_OUTSIDE_WINDOW);
    }

    @Test
    void rejectsCheckInAfterServiceSpecificLateLimit() {
        setStartInMinutes(-10);
        when(policies.findServicePolicy(hospital.getId(), specialty.getId()))
                .thenReturn(Optional.of(HospitalPolicyEntity.builder().checkinLateMin(5).build()));
        assertRejectedWithoutChanges(ErrorCode.CHECK_IN_OUTSIDE_WINDOW);
    }

    @Test
    void rejectsExistingCheckInBeforeWritingAnything() {
        when(checkIns.existsByAppointment_Id(appointment.getId())).thenReturn(true);
        assertRejectedWithoutChanges(ErrorCode.APPOINTMENT_ALREADY_CHECKED_IN);
    }

    @Test
    void rejectsStaffCheckInWithoutStaffId() {
        var error = assertThrows(AppException.class, () -> service.checkIn(
                appointment.getId().toString(), CheckInMethod.STAFF, null, null));
        assertEquals(ErrorCode.INVALID_KEY, error.getErrorCode());
        verifyNoInteractions(accounts, appointments, staff, checkIns, history, queue);
    }

    @Test
    void enqueueRejectsAppointmentThatIsNotWaiting() {
        when(appointments.findByIdForUpdate(appointment.getId())).thenReturn(Optional.of(appointment));

        AppException error = assertThrows(AppException.class, () -> service.enqueue(appointment.getId().toString()));

        assertEquals(ErrorCode.INVALID_APPOINTMENT_TRANSITION, error.getErrorCode());
        verifyNoInteractions(hospitals, queue);
    }

    @Test
    void enqueueReusesCheckInEntryAssignsPositionAndSyncsPriority() {
        setStartInMinutes(0);
        appointment.setStatus(AppointmentStatus.WAITING);
        LocalDateTime savedAt = window.getStartTime();
        QueueEntryEntity entry = QueueEntryEntity.builder().id(UUID.randomUUID()).appointment(appointment)
                .hospital(hospital).queueDate(window.getWindowDate()).createdAt(savedAt).updatedAt(savedAt).build();
        when(appointments.findByIdForUpdate(appointment.getId())).thenReturn(Optional.of(appointment));
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));
        when(queue.findByAppointment_Id(appointment.getId())).thenReturn(Optional.of(entry));
        when(queue.findLastPosition(hospital.getId(), window.getWindowDate())).thenReturn(3);
        when(queue.saveAndFlush(entry)).thenReturn(entry);

        var result = service.enqueue(appointment.getId().toString());
        var repeated = service.enqueue(appointment.getId().toString());

        assertEquals(entry.getId().toString(), result.id());
        assertEquals(4, result.queuePosition());
        assertEquals(QueueStatus.WAITING, result.status());
        assertTrue(result.priorityFlag());
        assertEquals(result, repeated);
        verify(queue).findLastPosition(hospital.getId(), window.getWindowDate());
    }

    @Test
    void reorderUpdatesOnlyWaitingEntriesInRequestedOrder() {
        setStartInMinutes(0);
        QueueEntryEntity first = queueEntry(1, QueueStatus.WAITING);
        QueueEntryEntity second = queueEntry(2, QueueStatus.WAITING);
        QueueEntryEntity third = queueEntry(3, QueueStatus.WAITING);
        QueueEntryEntity done = queueEntry(4, QueueStatus.DONE);
        QueueEntryEntity fifth = queueEntry(5, QueueStatus.WAITING);
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));
        when(queue.findAllByHospital_IdAndQueueDateAndStatus(hospital.getId(), window.getWindowDate(), QueueStatus.WAITING))
                .thenReturn(List.of(third, fifth, first, second));

        var result = service.reorderQueue(hospital.getId().toString(),
                window.getWindowDate().atStartOfDay(ZoneId.of(hospital.getTimezone())),
                List.of(fifth.getId().toString(), first.getId().toString(), second.getId().toString(),
                        third.getId().toString()));

        verify(hospitalAccess).requireAppointmentStaff(hospital.getId());
        assertEquals(fifth.getId().toString(), result.get(0).id());
        assertEquals(List.of(1, 2, 3, 5), result.stream().map(entry -> entry.queuePosition()).toList());
        assertEquals(2, first.getQueuePosition());
        assertEquals(4, done.getQueuePosition());
    }

    @Test
    void reorderRejectsAnIdOutsideWaitingWithoutChangingPositions() {
        setStartInMinutes(0);
        QueueEntryEntity first = queueEntry(1, QueueStatus.WAITING);
        QueueEntryEntity second = queueEntry(2, QueueStatus.WAITING);
        QueueEntryEntity called = queueEntry(3, QueueStatus.CALLED);
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));
        when(queue.findAllByHospital_IdAndQueueDateAndStatus(hospital.getId(), window.getWindowDate(), QueueStatus.WAITING))
                .thenReturn(List.of(first, second));

        AppException error = assertThrows(AppException.class, () -> service.reorderQueue(hospital.getId().toString(),
                window.getWindowDate().atStartOfDay(ZoneId.of(hospital.getTimezone())),
                List.of(second.getId().toString(), called.getId().toString())));

        assertEquals(ErrorCode.INVALID_QUEUE_ORDER, error.getErrorCode());
        assertEquals(1, first.getQueuePosition());
        assertEquals(2, second.getQueuePosition());
    }

    @Test
    void callNextMarksSelectedEntryCalledWithoutChangingAppointmentOrPosition() {
        setStartInMinutes(0);
        appointment.setStatus(AppointmentStatus.WAITING);
        QueueEntryEntity entry = queueEntry(5, QueueStatus.WAITING);
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));
        when(queue.findFirstByHospital_IdAndQueueDateAndStatusAndAppointment_StatusAndQueuePositionIsNotNullOrderByQueuePositionAscIdAsc(
                hospital.getId(), window.getWindowDate(), QueueStatus.WAITING, AppointmentStatus.WAITING))
                .thenReturn(Optional.of(entry));

        var result = service.callNext(hospital.getId().toString(),
                window.getWindowDate().atStartOfDay(ZoneId.of(hospital.getTimezone())));

        verify(hospitalAccess).requireAppointmentStaff(hospital.getId());
        verify(queue).flush();
        assertEquals(entry.getId().toString(), result.id());
        assertEquals(QueueStatus.CALLED, result.status());
        assertEquals(5, result.queuePosition());
        assertEquals(AppointmentStatus.WAITING, appointment.getStatus());
    }

    @Test
    void callNextReturnsConflictWhenNoEntryIsEligible() {
        setStartInMinutes(0);
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));

        AppException error = assertThrows(AppException.class, () -> service.callNext(hospital.getId().toString(),
                window.getWindowDate().atStartOfDay(ZoneId.of(hospital.getTimezone()))));

        assertEquals(ErrorCode.NO_WAITING_QUEUE_ENTRY, error.getErrorCode());
    }

    @Test
    void completeQueueEntryFinishesCalledEntryAndRecordsAccountId() {
        setStartInMinutes(0);
        QueueEntryEntity entry = queueEntry(5, QueueStatus.CALLED);
        HospitalStaffEntity employee = HospitalStaffEntity.builder().id(UUID.randomUUID()).userAccount(account).build();
        when(hospitalAccess.requireAppointmentStaff(hospital.getId())).thenReturn(employee);
        stubCompletionLookup(entry);
        appointment.setStatus(AppointmentStatus.IN_PROGRESS);

        var result = service.completeQueueEntry(entry.getId().toString());

        assertEquals(QueueStatus.DONE, result.status());
        assertEquals(5, result.queuePosition());
        assertEquals(AppointmentStatus.COMPLETED, appointment.getStatus());
        org.junit.jupiter.api.Assertions.assertNotNull(appointment.getCompletedAt());
        var change = ArgumentCaptor.forClass(AppointmentStatusHistoryEntity.class);
        verify(history).save(change.capture());
        assertEquals(account.getId().toString(), change.getValue().getChangedBy());
        assertEquals(AppointmentStatus.COMPLETED, change.getValue().getToStatus());
    }

    @Test
    void completeQueueEntryRejectsAppointmentThatHasNotStarted() {
        setStartInMinutes(0);
        QueueEntryEntity entry = queueEntry(5, QueueStatus.CALLED);
        stubCompletionLookup(entry);
        appointment.setStatus(AppointmentStatus.WAITING);

        AppException error = assertThrows(AppException.class,
                () -> service.completeQueueEntry(entry.getId().toString()));

        assertEquals(ErrorCode.QUEUE_ENTRY_NOT_COMPLETABLE, error.getErrorCode());
        assertEquals(QueueStatus.CALLED, entry.getStatus());
        assertEquals(AppointmentStatus.WAITING, appointment.getStatus());
        verifyNoInteractions(history);
    }

    @Test
    void completeQueueEntryRejectsEntryFromAnotherHospital() {
        UUID entryId = UUID.randomUUID();
        QueueEntryScope scope = mock(QueueEntryScope.class);
        when(scope.getHospitalId()).thenReturn(hospital.getId());
        when(queue.findScopeById(entryId)).thenReturn(Optional.of(scope));

        AppException error = assertThrows(AppException.class,
                () -> service.completeQueueEntry(UUID.randomUUID(), entryId.toString()));

        assertEquals(ErrorCode.QUEUE_ENTRY_NOT_FOUND, error.getErrorCode());
        verifyNoInteractions(hospitalAccess, appointments, history);
    }

    @Test
    void skipLeavesAppointmentWaiting() {
        setStartInMinutes(0);
        appointment.setStatus(AppointmentStatus.WAITING);
        QueueEntryEntity entry = queueEntry(5, QueueStatus.CALLED);
        stubCompletionLookup(entry);

        assertEquals(QueueStatus.SKIPPED, service.skipQueueEntry(hospital.getId(), entry.getId().toString()).status());
        assertEquals(AppointmentStatus.WAITING, appointment.getStatus());
        assertEquals(5, entry.getQueuePosition());
        verify(hospitalAccess).requireAppointmentStaff(hospital.getId());
    }

    @Test
    void callByPositionRejectsSkippedEntry() {
        setStartInMinutes(0);
        appointment.setStatus(AppointmentStatus.WAITING);
        QueueEntryEntity entry = queueEntry(5, QueueStatus.SKIPPED);
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));
        when(queue.findAllByHospital_IdAndQueueDateAndQueuePosition(hospital.getId(), window.getWindowDate(), 5))
                .thenReturn(List.of(entry));

        AppException error = assertThrows(AppException.class, () -> service.callByPosition(hospital.getId(),
                window.getWindowDate().atStartOfDay(ZoneId.of(hospital.getTimezone())), 5));
        assertEquals(ErrorCode.QUEUE_ENTRY_NOT_CALLABLE, error.getErrorCode());
        assertEquals(QueueStatus.SKIPPED, entry.getStatus());
    }

    @Test
    void restoreMovesSkippedEntryToEndWhenOthersExistAfterIt() {
        setStartInMinutes(0);
        appointment.setStatus(AppointmentStatus.WAITING);
        QueueEntryEntity entry = queueEntry(2, QueueStatus.SKIPPED);
        stubCompletionLookup(entry);
        when(queue.findLastPosition(hospital.getId(), entry.getQueueDate())).thenReturn(5);

        var restored = service.restoreQueueEntry(hospital.getId(), entry.getId().toString());
        assertEquals(QueueStatus.WAITING, restored.status());
        assertEquals(6, restored.queuePosition());
        assertEquals(6, entry.getQueuePosition());
        verify(hospitalAccess).requireAppointmentStaff(hospital.getId());
    }

    @Test
    void restoreKeepsPositionWhenAlreadyLastInQueue() {
        setStartInMinutes(0);
        appointment.setStatus(AppointmentStatus.WAITING);
        QueueEntryEntity entry = queueEntry(1, QueueStatus.SKIPPED);
        stubCompletionLookup(entry);
        when(queue.findLastPosition(hospital.getId(), entry.getQueueDate())).thenReturn(1);

        var restored = service.restoreQueueEntry(hospital.getId(), entry.getId().toString());
        assertEquals(QueueStatus.WAITING, restored.status());
        assertEquals(1, restored.queuePosition());
        assertEquals(1, entry.getQueuePosition());
    }

    @Test
    void restoreRejectsNonSkippedEntry() {
        setStartInMinutes(0);
        appointment.setStatus(AppointmentStatus.WAITING);
        QueueEntryEntity entry = queueEntry(2, QueueStatus.WAITING);
        stubCompletionLookup(entry);

        AppException error = assertThrows(AppException.class,
                () -> service.restoreQueueEntry(hospital.getId(), entry.getId().toString()));
        assertEquals(ErrorCode.QUEUE_ENTRY_NOT_RESTORABLE, error.getErrorCode());
    }

    private void stubCompletionLookup(QueueEntryEntity entry) {
        QueueEntryScope scope = mock(QueueEntryScope.class);
        when(scope.getHospitalId()).thenReturn(hospital.getId());
        when(scope.getAppointmentId()).thenReturn(appointment.getId());
        when(queue.findScopeById(entry.getId())).thenReturn(Optional.of(scope));
        when(appointments.findByIdAndHospitalIdForUpdate(appointment.getId(), hospital.getId()))
                .thenReturn(Optional.of(appointment));
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));
        when(queue.findById(entry.getId())).thenReturn(Optional.of(entry));
    }

    private QueueEntryEntity queueEntry(int position, QueueStatus status) {
        return QueueEntryEntity.builder().id(UUID.randomUUID()).hospital(hospital).appointment(appointment)
                .queueDate(window.getWindowDate()).queuePosition(position).status(status)
                .createdAt(window.getStartTime()).updatedAt(window.getStartTime()).build();
    }

    @Test
    void staffCanAcceptOverdueBookingAtEndOfQueue() {
        setStartInMinutes(-35);
        window.setWindowDate(LocalDateTime.now(ZoneId.of(hospital.getTimezone())).toLocalDate());
        HospitalStaffEntity employee = HospitalStaffEntity.builder().id(UUID.randomUUID()).userAccount(account).build();
        when(hospitalAccess.requireAppointmentStaff(hospital.getId())).thenReturn(employee);
        when(appointments.findByIdForUpdate(appointment.getId())).thenReturn(Optional.of(appointment));
        when(hospitals.findByIdForQueueUpdate(hospital.getId())).thenReturn(Optional.of(hospital));
        when(queue.findLastPosition(hospital.getId(), window.getWindowDate())).thenReturn(3);

        service.handleLateArrival(appointment.getId().toString(), "MOVE_TO_END");

        ArgumentCaptor<CheckInEntity> checkIn = ArgumentCaptor.forClass(CheckInEntity.class);
        ArgumentCaptor<QueueEntryEntity> entry = ArgumentCaptor.forClass(QueueEntryEntity.class);
        verify(checkIns).save(checkIn.capture());
        verify(queue).saveAndFlush(entry.capture());
        assertTrue(checkIn.getValue().isLate());
        assertEquals(employee, checkIn.getValue().getCheckedInBy());
        assertEquals(AppointmentStatus.WAITING, appointment.getStatus());
        assertEquals(4, entry.getValue().getQueuePosition());
    }

    private void setStartInMinutes(int minutes) {
        var start = LocalDateTime.now(ZoneId.of(hospital.getTimezone())).plusMinutes(minutes);
        window.setStartTime(start);
        window.setWindowDate(start.toLocalDate());
    }

    private void assertRejectedWithoutChanges(ErrorCode expected) {
        var error = assertThrows(AppException.class, () -> service.checkIn(
                appointment.getId().toString(), CheckInMethod.SELF, null, null));
        assertEquals(expected, error.getErrorCode());
        assertEquals(AppointmentStatus.BOOKED, appointment.getStatus());
        assertNull(appointment.getCheckedInAt());
        verifyNoInteractions(history, queue);
    }
}
