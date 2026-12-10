package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.carepath.contracts.IPaymentWalletService;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.AppointmentStatusHistoryEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.AppointmentStatusHistoryRepository;
import com.carepath.repository.HospitalPolicyRepository;

class AutoNoShowSchedulerTest {

    @Test
    void marksExpiredBookedAppointmentAsNoShow() {
        AppointmentRepository appointments = mock(AppointmentRepository.class);
        HospitalPolicyRepository policies = mock(HospitalPolicyRepository.class);
        AppointmentStatusHistoryRepository history = mock(AppointmentStatusHistoryRepository.class);
        IPaymentWalletService paymentWalletService = mock(IPaymentWalletService.class);
        AutoNoShowScheduler scheduler = new AutoNoShowScheduler(appointments, policies, history, paymentWalletService);

        UUID hospitalId = UUID.randomUUID();
        UUID serviceId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).timezone("Asia/Ho_Chi_Minh").build();
        LocalDateTime started = LocalDateTime.now(ZoneId.of(hospital.getTimezone())).minusMinutes(45);
        AppointmentEntity appointment = AppointmentEntity.builder()
                .id(appointmentId)
                .hospital(hospital)
                .service(ServiceEntity.builder().id(serviceId).build())
                .window(ReceptionWindowEntity.builder().startTime(started).build())
                .status(AppointmentStatus.BOOKED)
                .build();

        when(appointments.findAllByStatusAndCheckedInAtIsNull(AppointmentStatus.BOOKED))
                .thenReturn(List.of(appointment));
        when(appointments.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));
        when(policies.findDefaultPolicy(hospitalId))
                .thenReturn(Optional.of(HospitalPolicyEntity.builder().noShowAfterMin(30).build()));

        scheduler.markExpiredBookingsAsNoShow();

        assertEquals(AppointmentStatus.NO_SHOW, appointment.getStatus());
        ArgumentCaptor<AppointmentStatusHistoryEntity> captor = ArgumentCaptor.forClass(AppointmentStatusHistoryEntity.class);
        verify(history).save(captor.capture());
        verify(paymentWalletService).releaseOnlinePaymentsToHospitalWallet(appointmentId);
        assertEquals(AppointmentStatus.BOOKED, captor.getValue().getFromStatus());
        assertEquals(AppointmentStatus.NO_SHOW, captor.getValue().getToStatus());
        assertEquals("SYSTEM", captor.getValue().getChangedBy());
    }

    @Test
    void skipsAppointmentStillWithinAllowedCheckInWindow() {
        AppointmentRepository appointments = mock(AppointmentRepository.class);
        HospitalPolicyRepository policies = mock(HospitalPolicyRepository.class);
        AppointmentStatusHistoryRepository history = mock(AppointmentStatusHistoryRepository.class);
        IPaymentWalletService paymentWalletService = mock(IPaymentWalletService.class);
        AutoNoShowScheduler scheduler = new AutoNoShowScheduler(appointments, policies, history, paymentWalletService);

        UUID hospitalId = UUID.randomUUID();
        UUID serviceId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).timezone("Asia/Ho_Chi_Minh").build();
        LocalDateTime started = LocalDateTime.now(ZoneId.of(hospital.getTimezone())).minusMinutes(10);
        AppointmentEntity appointment = AppointmentEntity.builder()
                .id(appointmentId)
                .hospital(hospital)
                .service(ServiceEntity.builder().id(serviceId).build())
                .window(ReceptionWindowEntity.builder().startTime(started).build())
                .status(AppointmentStatus.BOOKED)
                .build();

        when(appointments.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));
        when(policies.findDefaultPolicy(hospitalId))
                .thenReturn(Optional.of(HospitalPolicyEntity.builder().noShowAfterMin(30).build()));

        boolean marked = scheduler.tryMarkNoShow(appointmentId);

        assertFalse(marked);
        assertEquals(AppointmentStatus.BOOKED, appointment.getStatus());
        verify(history, never()).save(any());
    }
}
