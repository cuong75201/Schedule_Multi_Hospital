package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.AppointmentStatusHistoryEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.PatientEntity;
import com.carepath.entities.QueueEntryEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.UserAccountEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.AppointmentStatusHistoryRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.HospitalStaffRepository;
import com.carepath.repository.PatientRepository;
import com.carepath.repository.QueueEntryRepository;
import com.carepath.repository.UserAccountRepository;

class AppointmentLifecycleServiceTest {
    @Test
    void transitionRejectsNoShowBeforePolicyDeadline() {
        AppointmentRepository appointments = mock(AppointmentRepository.class);
        AppointmentStatusHistoryRepository history = mock(AppointmentStatusHistoryRepository.class);
        HospitalPolicyRepository policies = mock(HospitalPolicyRepository.class);
        HospitalAccess access = mock(HospitalAccess.class);
        AppointmentLifecycleService service = new AppointmentLifecycleService(appointments, history, policies,
                access, mock(QueueEntryRepository.class), mock(HospitalStaffRepository.class),
                mock(UserAccountRepository.class), mock(PatientRepository.class), mock(IPaymentWalletService.class));
        UUID hospitalId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        UUID serviceId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).build();
        LocalDateTime started = LocalDateTime.now(ZoneId.of(hospital.getTimezone())).minusMinutes(20);
        AppointmentEntity appointment = AppointmentEntity.builder().id(appointmentId).hospital(hospital)
                .service(ServiceEntity.builder().id(serviceId).build())
                .window(ReceptionWindowEntity.builder().startTime(started).build()).build();
        when(appointments.findByIdAndHospitalIdForUpdate(appointmentId, hospitalId)).thenReturn(Optional.of(appointment));
        when(policies.findDefaultPolicy(hospitalId)).thenReturn(Optional.of(HospitalPolicyEntity.builder().build()));

        AppException error = assertThrows(AppException.class,
                () -> service.transition(hospitalId, appointmentId.toString(), AppointmentStatus.NO_SHOW, null));

        assertEquals(ErrorCode.NO_SHOW_TOO_EARLY, error.getErrorCode());
        assertEquals(AppointmentStatus.BOOKED, appointment.getStatus());
        verifyNoInteractions(history);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void setPrioritySynchronizesQueueFlagWithoutChangingPosition(boolean priority) {
        AppointmentRepository appointments = mock(AppointmentRepository.class);
        HospitalPolicyRepository policies = mock(HospitalPolicyRepository.class);
        HospitalAccess access = mock(HospitalAccess.class);
        QueueEntryRepository queue = mock(QueueEntryRepository.class);
        AppointmentLifecycleService service = new AppointmentLifecycleService(appointments,
                mock(AppointmentStatusHistoryRepository.class), policies, access, queue,
                mock(HospitalStaffRepository.class), mock(UserAccountRepository.class),
                mock(PatientRepository.class), mock(IPaymentWalletService.class));

        UUID hospitalId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        UUID serviceId = UUID.randomUUID();
        HospitalStaffEntity staff = HospitalStaffEntity.builder().id(UUID.randomUUID()).build();
        AppointmentEntity appointment = AppointmentEntity.builder().id(appointmentId)
                .service(ServiceEntity.builder().id(serviceId).build()).status(AppointmentStatus.WAITING)
                .priorityFlag(!priority).build();
        QueueEntryEntity entry = QueueEntryEntity.builder().appointment(appointment)
                .queuePosition(4).priorityFlag(!priority).build();
        when(access.requireAppointmentStaff(hospitalId)).thenReturn(staff);
        when(appointments.findByIdAndHospitalIdForUpdate(appointmentId, hospitalId)).thenReturn(Optional.of(appointment));
        when(policies.findServicePolicy(hospitalId, serviceId)).thenReturn(Optional.of(HospitalPolicyEntity.builder().build()));
        when(queue.findByAppointment_Id(appointmentId)).thenReturn(Optional.of(entry));

        service.setPriority(hospitalId, appointmentId.toString(), priority, priority ? "Ưu tiên tiếp nhận" : null);

        assertEquals(priority, appointment.isPriorityFlag());
        assertEquals(priority, entry.isPriorityFlag());
        assertEquals(4, entry.getQueuePosition());
    }

    @Test
    void getHistoryResolvesActorFullNames() {
        AppointmentRepository appointments = mock(AppointmentRepository.class);
        AppointmentStatusHistoryRepository history = mock(AppointmentStatusHistoryRepository.class);
        HospitalStaffRepository staffs = mock(HospitalStaffRepository.class);
        UserAccountRepository accounts = mock(UserAccountRepository.class);
        PatientRepository patients = mock(PatientRepository.class);

        AppointmentLifecycleService service = new AppointmentLifecycleService(
                appointments, history, mock(HospitalPolicyRepository.class),
                mock(HospitalAccess.class), mock(QueueEntryRepository.class),
                staffs, accounts, patients, mock(IPaymentWalletService.class));

        UUID hospitalId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        UUID staffAccountId = UUID.randomUUID();
        UUID patientAccountId = UUID.randomUUID();
        LocalDateTime changedAt = LocalDateTime.now();

        when(appointments.existsByIdAndHospital_Id(appointmentId, hospitalId)).thenReturn(true);
        when(history.findAllByAppointment_IdAndAppointment_Hospital_IdOrderByChangedAtAscIdAsc(appointmentId, hospitalId))
                .thenReturn(List.of(
                        AppointmentStatusHistoryEntity.builder()
                                .id(1L).fromStatus(AppointmentStatus.BOOKED).toStatus(AppointmentStatus.WAITING)
                                .changedBy(staffAccountId.toString()).changedAt(changedAt).build(),
                        AppointmentStatusHistoryEntity.builder()
                                .id(2L).fromStatus(AppointmentStatus.WAITING).toStatus(AppointmentStatus.CANCELLED)
                                .changedBy(patientAccountId.toString()).changedAt(changedAt).build(),
                        AppointmentStatusHistoryEntity.builder()
                                .id(3L).fromStatus(AppointmentStatus.BOOKED).toStatus(AppointmentStatus.NO_SHOW)
                                .changedBy("SYSTEM").changedAt(changedAt).build()));

        when(staffs.findAllByHospital_IdAndUserAccount_IdIn(eq(hospitalId), any()))
                .thenReturn(List.of(HospitalStaffEntity.builder()
                        .fullName("Nhân viên Tiếp đón Hồ An")
                        .userAccount(UserAccountEntity.builder().id(staffAccountId).build())
                        .build()));
        when(accounts.findAllById(any()))
                .thenReturn(List.of(UserAccountEntity.builder()
                        .id(patientAccountId)
                        .patient(PatientEntity.builder().fullName("Nguyễn Minh Anh").build())
                        .build()));
        when(patients.findAllById(any())).thenReturn(List.of());

        var result = service.getHistory(hospitalId, appointmentId.toString());

        assertEquals(3, result.size());
        assertEquals("Nhân viên Tiếp đón Hồ An", result.get(0).changedBy());
        assertEquals("Nguyễn Minh Anh", result.get(1).changedBy());
        assertEquals("Hệ thống (Tự động)", result.get(2).changedBy());
    }
}
