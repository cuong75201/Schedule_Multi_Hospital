package com.carepath.service;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.contracts.IPaymentWalletService;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.AppointmentStatusHistoryEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.AppointmentStatusHistoryRepository;
import com.carepath.repository.HospitalPolicyRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class AutoNoShowScheduler {
    private static final String SYSTEM_ACTOR = "SYSTEM";
    private static final String AUTO_NO_SHOW_NOTE = "Tự động đánh dấu vắng mặt do quá hạn check-in cho phép";

    private final AppointmentRepository appointmentRepository;
    private final HospitalPolicyRepository policyRepository;
    private final AppointmentStatusHistoryRepository historyRepository;
    private final IPaymentWalletService paymentWalletService;

    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    @Transactional
    public void markExpiredBookingsAsNoShow() {
        List<AppointmentEntity> bookedAppointments = appointmentRepository
                .findAllByStatusAndCheckedInAtIsNull(AppointmentStatus.BOOKED);
        int markedCount = 0;

        for (AppointmentEntity candidate : bookedAppointments) {
            if (tryMarkNoShow(candidate.getId())) {
                markedCount++;
            }
        }

        if (markedCount > 0) {
            log.info("Auto-marked {} expired appointment(s) as NO_SHOW", markedCount);
        }
    }

    public boolean tryMarkNoShow(UUID appointmentId) {
        AppointmentEntity appointment = appointmentRepository.findByIdForUpdate(appointmentId).orElse(null);
        if (appointment == null
                || appointment.getStatus() != AppointmentStatus.BOOKED
                || appointment.getCheckedInAt() != null) {
            return false;
        }

        UUID hospitalId = appointment.getHospital().getId();
        UUID serviceId = appointment.getService().getId();
        HospitalPolicyEntity policy = policyRepository.findServicePolicy(hospitalId, serviceId)
                .or(() -> policyRepository.findDefaultPolicy(hospitalId))
                .orElseGet(() -> HospitalPolicyEntity.builder().build());

        if (policy.getNoShowAfterMin() < 0) {
            return false;
        }

        ZoneId zone = ZoneId.of(appointment.getHospital().getTimezone());
        ZonedDateTime deadline = appointment.getWindow().getStartTime().atZone(zone)
                .plusMinutes(policy.getNoShowAfterMin());
        if (!ZonedDateTime.now(zone).isAfter(deadline)) {
            return false;
        }

        appointment.setStatus(AppointmentStatus.NO_SHOW);
        paymentWalletService.releaseOnlinePaymentsToHospitalWallet(appointment.getId());
        historyRepository.save(AppointmentStatusHistoryEntity.builder()
                .appointment(appointment)
                .fromStatus(AppointmentStatus.BOOKED)
                .toStatus(AppointmentStatus.NO_SHOW)
                .changedBy(SYSTEM_ACTOR)
                .note(AUTO_NO_SHOW_NOTE)
                .build());
        return true;
    }
}
