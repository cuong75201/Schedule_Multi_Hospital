package com.carepath.service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.parameters.P;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IAppointmentLifecycleService;
import com.carepath.contracts.IBookingService.Appointment;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.AppointmentStatusHistoryEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.HospitalStaffEntity;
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

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class AppointmentLifecycleService implements IAppointmentLifecycleService {
    private final AppointmentRepository appointmentRepository;
    private final AppointmentStatusHistoryRepository historyRepository;
    private final HospitalPolicyRepository policyRepository;
    private final HospitalAccess hospitalAccess;
    private final QueueEntryRepository queueEntryRepository;
    private final HospitalStaffRepository staffRepository;
    private final UserAccountRepository userAccountRepository;
    private final PatientRepository patientRepository;
    private final IPaymentWalletService paymentWalletService;

    @Override
    @Transactional
    public Appointment transition(UUID hospitalId, String appointmentId, AppointmentStatus toStatus, String note) {
        HospitalStaffEntity staff = hospitalAccess.requireAppointmentStaff(hospitalId);
        if (toStatus == null || (note != null && note.length() > 255)) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        AppointmentEntity appointment = appointmentRepository.findByIdAndHospitalIdForUpdate(parseId(appointmentId), hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        AppointmentStatus fromStatus = appointment.getStatus();
        if (!canTransition(fromStatus, toStatus)) {
            throw new AppException(ErrorCode.INVALID_APPOINTMENT_TRANSITION);
        }
        if (toStatus == AppointmentStatus.NO_SHOW) {
            validateNoShow(appointment, hospitalId);
        }

        appointment.setStatus(toStatus);
        if (toStatus == AppointmentStatus.COMPLETED) {
            appointment.setCompletedAt(LocalDateTime.now());
        } else if (toStatus == AppointmentStatus.NO_SHOW) {
            paymentWalletService.releaseOnlinePaymentsToHospitalWallet(appointment.getId());
        }

        historyRepository.save(AppointmentStatusHistoryEntity.builder()
                .appointment(appointment)
                .fromStatus(fromStatus)
                .toStatus(toStatus)
                .changedBy(staff.getUserAccount().getId().toString())
                .note(note)
                .build());
        return BookingService.toBookingResponse(appointment);
    }

    private void validateNoShow(AppointmentEntity appointment, UUID hospitalId) {
        if (appointment.getCheckedInAt() != null) {
            throw new AppException(ErrorCode.APPOINTMENT_ALREADY_CHECKED_IN);
        }
        HospitalPolicyEntity policy = policyRepository.findServicePolicy(hospitalId, appointment.getService().getId())
                .or(() -> policyRepository.findDefaultPolicy(hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.BOOKING_POLICY_NOT_CONFIGURED));
        if (policy.getNoShowAfterMin() < 0) {
            throw new AppException(ErrorCode.BOOKING_POLICY_NOT_CONFIGURED);
        }
        ZoneId zone = ZoneId.of(appointment.getHospital().getTimezone());
        ZonedDateTime deadline = appointment.getWindow().getStartTime().atZone(zone)
                .plusMinutes(policy.getNoShowAfterMin());
        if (!ZonedDateTime.now(zone).isAfter(deadline)) {
            throw new AppException(ErrorCode.NO_SHOW_TOO_EARLY);
        }
    }

    @Override
    @PreAuthorize("@hospitalAccess.hasAnyRole(#hospitalId, authentication, 'STAFF', 'ADMIN')")
    @Transactional(readOnly = true)
    public List<AppointmentStatusHistory> getHistory(@P("hospitalId") UUID hospitalId, String appointmentId) {
        UUID id = parseId(appointmentId);
        if (!appointmentRepository.existsByIdAndHospital_Id(id, hospitalId)) {
            throw new AppException(ErrorCode.APPOINTMENT_NOT_FOUND);
        }

        ZoneId storageZone = ZoneId.systemDefault();
        List<AppointmentStatusHistoryEntity> histories = historyRepository
                .findAllByAppointment_IdAndAppointment_Hospital_IdOrderByChangedAtAscIdAsc(id, hospitalId);
        Map<String, String> actorNames = resolveActorNames(hospitalId, histories);
        return histories.stream()
                .map(history -> new AppointmentStatusHistory(history.getId(), id.toString(),
                        history.getFromStatus(), history.getToStatus(),
                        actorNames.getOrDefault(history.getChangedBy(), history.getChangedBy()),
                        history.getChangedAt().atZone(storageZone), history.getNote()))
                .toList();
    }

    private Map<String, String> resolveActorNames(UUID hospitalId, List<AppointmentStatusHistoryEntity> histories) {
        Map<String, String> resolved = new HashMap<>();
        resolved.put("SYSTEM", "Hệ thống (Tự động)");

        Set<UUID> actorUuids = histories.stream()
                .map(AppointmentStatusHistoryEntity::getChangedBy)
                .filter(Objects::nonNull)
                .map(this::tryParseUuid)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (actorUuids.isEmpty()) {
            return resolved;
        }

        staffRepository.findAllByHospital_IdAndUserAccount_IdIn(hospitalId, actorUuids)
                .forEach(staff -> {
                    if (staff.getUserAccount() != null && staff.getFullName() != null && !staff.getFullName().isBlank()) {
                        resolved.put(staff.getUserAccount().getId().toString(), staff.getFullName());
                    }
                });

        Set<UUID> unresolved = actorUuids.stream()
                .filter(uuid -> !resolved.containsKey(uuid.toString()))
                .collect(Collectors.toSet());
        if (!unresolved.isEmpty()) {
            userAccountRepository.findAllById(unresolved).forEach(account -> {
                String name = account.getPatient() != null && account.getPatient().getFullName() != null
                        && !account.getPatient().getFullName().isBlank()
                                ? account.getPatient().getFullName()
                                : account.getUsername();
                if (name != null && !name.isBlank()) {
                    resolved.put(account.getId().toString(), name);
                }
            });
        }

        Set<UUID> stillUnresolved = actorUuids.stream()
                .filter(uuid -> !resolved.containsKey(uuid.toString()))
                .collect(Collectors.toSet());
        if (!stillUnresolved.isEmpty()) {
            patientRepository.findAllById(stillUnresolved).forEach(patient -> {
                if (patient.getFullName() != null && !patient.getFullName().isBlank()) {
                    resolved.put(patient.getId().toString(), patient.getFullName());
                }
            });
        }

        return resolved;
    }

    private UUID tryParseUuid(String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    @Override
    @Transactional
    public void setPriority(UUID hospitalId, String appointmentId, boolean priority, String reason) {
        HospitalStaffEntity staff = hospitalAccess.requireAppointmentStaff(hospitalId);
        AppointmentEntity appointment = appointmentRepository.findByIdAndHospitalIdForUpdate(
                parseId(appointmentId), hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        AppointmentStatus status = appointment.getStatus();
        if (status != AppointmentStatus.BOOKED && status != AppointmentStatus.CHECKED_IN
                && status != AppointmentStatus.WAITING) {
            throw new AppException(ErrorCode.PRIORITY_NOT_ALLOWED);
        }

        HospitalPolicyEntity policy = policyRepository.findServicePolicy(hospitalId, appointment.getService().getId())
                .or(() -> policyRepository.findDefaultPolicy(hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.BOOKING_POLICY_NOT_CONFIGURED));
        if (!policy.isPriorityPolicyEnabled()) {
            throw new AppException(ErrorCode.PRIORITY_NOT_ALLOWED);
        }

        if (priority && (reason == null || reason.isBlank() || reason.strip().length() > 255)) {
            throw new AppException(ErrorCode.INVALID_PRIORITY_REASON);
        }

        appointment.setPriorityFlag(priority);
        appointment.setPrioritySetBy(priority ? staff : null);
        appointment.setPriorityReason(priority ? reason.strip() : null);
        queueEntryRepository.findByAppointment_Id(appointment.getId())
                .ifPresent(entry -> entry.setPriorityFlag(priority));
    }

    private boolean canTransition(AppointmentStatus from, AppointmentStatus to) {
        return switch (from) {
            case BOOKED -> to == AppointmentStatus.NO_SHOW;
            case CHECKED_IN -> to == AppointmentStatus.WAITING;
            case WAITING -> to == AppointmentStatus.IN_PROGRESS;
            case IN_PROGRESS -> to == AppointmentStatus.COMPLETED;
            default -> false;
        };
    }

    private UUID parseId(String value) {
        if (value == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
    }
}
