package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.carepath.configuration.HospitalAccess;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.QueueEntryEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.AppointmentStatusHistoryRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.QueueEntryRepository;

class AppointmentLifecycleServiceTest {
    @Test
    void transitionRejectsNoShowBeforePolicyDeadline() {
        AppointmentRepository appointments = mock(AppointmentRepository.class);
        AppointmentStatusHistoryRepository history = mock(AppointmentStatusHistoryRepository.class);
        HospitalPolicyRepository policies = mock(HospitalPolicyRepository.class);
        HospitalAccess access = mock(HospitalAccess.class);
        AppointmentLifecycleService service = new AppointmentLifecycleService(appointments, history, policies,
                access, mock(QueueEntryRepository.class));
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
                mock(AppointmentStatusHistoryRepository.class), policies, access, queue);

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
}
