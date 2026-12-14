package com.carepath.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.ICheckInQueueService;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.AppointmentStatusHistoryEntity;
import com.carepath.entities.CapacityCounterEntity;
import com.carepath.entities.CheckInEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.QueueEntryEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.UserAccountEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.entities.enums.CancelledBy;
import com.carepath.entities.enums.CheckInMethod;
import com.carepath.entities.enums.EntityStatus;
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

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CheckInQueueService implements ICheckInQueueService {
    private final AppointmentRepository appointmentRepository;
    private final AppointmentStatusHistoryRepository historyRepository;
    private final HospitalPolicyRepository policyRepository;
    private final HospitalStaffRepository staffRepository;
    private final UserAccountRepository accountRepository;
    private final CheckInRepository checkInRepository;
    private final QueueEntryRepository queueEntryRepository;
    private final HospitalRepository hospitalRepository;
    private final HospitalAccess hospitalAccess;
    private final CapacityCounterRepository capacityRepository;
    private final IPaymentWalletService paymentWalletService;

    @Override
    @Transactional
    public CheckIn checkIn(String appointmentId, CheckInMethod method, String staffId, String note) {

        UUID id = parseId(appointmentId);
        HospitalStaffEntity staff = null;
        AppointmentEntity appointment;
        if (method == CheckInMethod.STAFF) {
            staff = staffRepository.findById(parseId(staffId))
                    .orElseThrow(() -> new AppException(ErrorCode.UNAUTHORIZED));
            appointment = appointmentRepository.findByIdAndHospitalIdForUpdate(id, staff.getHospital().getId())
                    .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        } else {
            appointment = appointmentRepository.findByIdForUpdate(id)
                    .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        }

        if (appointment.getCheckedInAt() != null || checkInRepository.existsByAppointment_Id(id)) {
            throw new AppException(ErrorCode.APPOINTMENT_ALREADY_CHECKED_IN);
        }
        if (appointment.getStatus() != AppointmentStatus.BOOKED) {
            throw new AppException(ErrorCode.INVALID_APPOINTMENT_TRANSITION);
        }

        HospitalEntity hospital = appointment.getHospital();
        ReceptionWindowEntity window = appointment.getWindow();
        HospitalPolicyEntity policy = getCheckInPolicy(appointment);

        ZoneId hospitalZone = ZoneId.of(hospital.getTimezone());
        ZonedDateTime start = window.getStartTime().atZone(hospitalZone);
        ZonedDateTime now = ZonedDateTime.now(hospitalZone);
        int lateLimit = Math.min(policy.getCheckinLateMin(), policy.getNoShowAfterMin());
        if (now.isBefore(start.minusMinutes(policy.getCheckinEarlyMin()))
                || now.isAfter(start.plusMinutes(lateLimit))) {
            throw new AppException(ErrorCode.CHECK_IN_OUTSIDE_WINDOW);
        }

        LocalDateTime checkedInAt = now.withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime();
        CheckInEntity checkIn = checkInRepository.save(CheckInEntity.builder()
                .appointment(appointment)
                .hospital(hospital)
                .checkedInBy(staff)
                .method(method)
                .checkedInAt(checkedInAt)
                .isLate(now.isAfter(start))
                .note(note)
                .build());
        appointment.setCheckedInAt(checkedInAt);
        appointment.setStatus(AppointmentStatus.WAITING);
        enqueueWaitingAppointment(appointment);
        paymentWalletService.releaseOnlinePaymentsToHospitalWallet(appointment.getId());
        UUID changedById = staff != null ? staff.getUserAccount().getId() : appointment.getPatient().getId();
        recordStatusChange(appointment, AppointmentStatus.BOOKED, changedById, note);
        return new CheckIn(checkIn.getId(), checkIn.getAppointment().getId(),
                checkIn.getHospital().getId(), staff == null ? null : staff.getId(),
                checkIn.getMethod(), now, checkIn.isLate(), checkIn.getNote());
    }

    private HospitalPolicyEntity getCheckInPolicy(AppointmentEntity appointment) {
        UUID hospitalId = appointment.getHospital().getId();
        HospitalPolicyEntity policy = policyRepository.findServicePolicy(hospitalId, appointment.getService().getId())
                .or(() -> policyRepository.findDefaultPolicy(hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.BOOKING_POLICY_NOT_CONFIGURED));
        if (policy.getCheckinEarlyMin() < 0 || policy.getCheckinLateMin() < 0 || policy.getNoShowAfterMin() < 0) {
            throw new AppException(ErrorCode.BOOKING_POLICY_NOT_CONFIGURED);
        }
        return policy;
    }



    public boolean requireStaff(UUID staffId, UUID accountId) {
        HospitalStaffEntity staffEntity = staffRepository.findById(staffId)
                .filter(staff -> staff.getRole() == StaffRole.STAFF || staff.getRole() == StaffRole.ADMIN)
                .filter(staff -> staff.getStatus() == EntityStatus.ACTIVE && staff.getUserAccount() != null
                        && accountId.equals(staff.getUserAccount().getId())
                        && staff.getUserAccount().getStatus() == EntityStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHORIZED));

        return true;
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

    @Override
    @Transactional
    public void handleLateArrival(String appointmentId, String action) {
        handleLateArrivalInScope(null, appointmentId, action);
    }

    @Override
    @Transactional
    public void handleLateArrival(UUID hospitalId, String appointmentId, String action) {
        if (hospitalId == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        handleLateArrivalInScope(hospitalId, appointmentId, action);
    }

    private void handleLateArrivalInScope(UUID hospitalId, String appointmentId, String action) {
        UUID id = parseId(appointmentId);
        LateArrivalAction decision;
        try {
            decision = LateArrivalAction.valueOf(action == null ? "" : action);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        HospitalStaffEntity staff = hospitalId == null ? null : hospitalAccess.requireAppointmentStaff(hospitalId);
        AppointmentEntity appointment = (hospitalId == null ? appointmentRepository.findByIdForUpdate(id)
                : appointmentRepository.findByIdAndHospitalIdForUpdate(id, hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        HospitalEntity hospital = appointment.getHospital();
        if (hospitalId == null) {
            staff = hospitalAccess.requireAppointmentStaff(hospital.getId());
        }
        AppointmentStatus status = appointment.getStatus();
        if (status == AppointmentStatus.BOOKED) {
            HospitalPolicyEntity policy = getCheckInPolicy(appointment);
            ZoneId zone = ZoneId.of(hospital.getTimezone());
            ZonedDateTime now = ZonedDateTime.now(zone);
            ReceptionWindowEntity window = appointment.getWindow();
            ZonedDateTime deadline = window.getStartTime().atZone(zone)
                    .plusMinutes(Math.min(policy.getCheckinLateMin(), policy.getNoShowAfterMin()));
            if (decision != LateArrivalAction.MOVE_TO_END || !now.isAfter(deadline)
                    || !now.toLocalDate().equals(window.getWindowDate())
                    || appointment.getCheckedInAt() != null || checkInRepository.existsByAppointment_Id(id)) {
                throw new AppException(ErrorCode.LATE_ARRIVAL_NOT_APPLICABLE);
            }
            String note = "Late arrival accepted by staff";
            LocalDateTime checkedInAt = now.withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime();
            checkInRepository.save(CheckInEntity.builder()
                    .appointment(appointment)
                    .hospital(hospital)
                    .checkedInBy(staff)
                    .method(CheckInMethod.STAFF)
                    .checkedInAt(checkedInAt)
                    .isLate(true)
                    .note(note)
                    .build());
            appointment.setCheckedInAt(checkedInAt);
            appointment.setStatus(AppointmentStatus.WAITING);
            enqueueWaitingAppointment(appointment);
            paymentWalletService.releaseOnlinePaymentsToHospitalWallet(appointment.getId());
            recordStatusChange(appointment, AppointmentStatus.BOOKED, staff.getUserAccount().getId(), note);
            return;
        }
        if (status != AppointmentStatus.WAITING
                || checkInRepository.findByAppointment_Id(id).filter(CheckInEntity::isLate).isEmpty()) {
            throw new AppException(ErrorCode.LATE_ARRIVAL_NOT_APPLICABLE);
        }

        lockHospitalQueue(hospital.getId());
        QueueEntryEntity entry = queueEntryRepository.findByAppointment_Id(id)
                .orElseThrow(() -> new AppException(ErrorCode.QUEUE_ENTRY_NOT_FOUND));
        if (entry.getStatus() != QueueStatus.WAITING) {
            throw new AppException(ErrorCode.LATE_ARRIVAL_NOT_APPLICABLE);
        }
        switch (decision) {
            case KEEP -> {
                /* Keep the current queue position. */ }
            case MOVE_TO_END -> {
                int last = queueEntryRepository.findLastPosition(hospital.getId(), entry.getQueueDate());
                if (!Objects.equals(entry.getQueuePosition(), last)) {
                    entry.setQueuePosition(last + 1);
                }
            }
            case CANCEL -> cancelLateArrival(appointment, entry, staff.getUserAccount().getId());
        }
    }

    private void cancelLateArrival(AppointmentEntity appointment, QueueEntryEntity entry, UUID accountId) {
        CapacityCounterEntity capacity = capacityRepository.findById(appointment.getWindow().getId())
                .filter(counter -> counter.getBookedCount() > 0)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_CAPACITY_COUNTER));
        String reason = "Late arrival cancelled by staff";
        capacity.setBookedCount(capacity.getBookedCount() - 1);
        entry.setStatus(QueueStatus.SKIPPED);
        appointment.setStatus(AppointmentStatus.CANCELLED);
        appointment.setCancelledBy(CancelledBy.HOSPITAL);
        appointment.setCancelReason(reason);
        appointment.setCancelledAt(LocalDateTime.now());
        recordStatusChange(appointment, AppointmentStatus.WAITING, accountId, reason);
    }

    private void recordStatusChange(AppointmentEntity appointment, AppointmentStatus fromStatus, UUID accountId,
            String note) {
        historyRepository.save(AppointmentStatusHistoryEntity.builder()
                .appointment(appointment)
                .fromStatus(fromStatus)
                .toStatus(appointment.getStatus())
                .changedBy(accountId.toString())
                .note(note)
                .build());
    }

    private enum LateArrivalAction {
        KEEP, MOVE_TO_END, CANCEL
    }

    @Override
    public QueueEntry markNoShow(String appointmentId) {
        throw new UnsupportedOperationException("Not implemented yet");
    }

    @Override
    @Transactional
    public QueueEntry enqueue(String appointmentId) {
        UUID id = parseId(appointmentId);
        AppointmentEntity appointment = appointmentRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        return toQueueEntry(enqueueWaitingAppointment(appointment));
    }

    private QueueEntryEntity enqueueWaitingAppointment(AppointmentEntity appointment) {
        if (appointment.getStatus() != AppointmentStatus.WAITING) {
            throw new AppException(ErrorCode.INVALID_APPOINTMENT_TRANSITION);
        }

        HospitalEntity hospital = appointment.getHospital();
        UUID hospitalId = hospital.getId();
        LocalDate queueDate = appointment.getWindow().getWindowDate();

        // Serialize position allocation even when the queue has no entries yet.
        hospitalRepository.findByIdForQueueUpdate(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));
        QueueEntryEntity entry = queueEntryRepository.findByAppointment_Id(appointment.getId())
                .orElseGet(() -> QueueEntryEntity.builder()
                        .appointment(appointment)
                        .hospital(hospital)
                        .queueDate(queueDate)
                        .status(QueueStatus.WAITING)
                        .build());
        if (entry.getStatus() != QueueStatus.WAITING) {
            throw new AppException(ErrorCode.INVALID_APPOINTMENT_TRANSITION);
        }
        if (entry.getQueuePosition() == null) {
            entry.setQueuePosition(queueEntryRepository.findLastPosition(hospitalId, queueDate) + 1);
        }
        entry.setPriorityFlag(appointment.isPriorityFlag());
        return queueEntryRepository.saveAndFlush(entry);
    }

    @Override
    @Transactional
    public List<QueueEntry> reorderQueue(String hospitalId, ZonedDateTime queueDate, List<String> orderedIds) {
        UUID id = parseId(hospitalId);
        hospitalAccess.requireAppointmentStaff(id);
        if (queueDate == null || orderedIds == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        // Use the same lock as enqueue so check-in cannot change the queue during a
        // reorder.
        HospitalEntity hospital = hospitalRepository.findByIdForQueueUpdate(id)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));
        LocalDate date = queueDate.withZoneSameInstant(ZoneId.of(hospital.getTimezone())).toLocalDate();
        List<QueueEntryEntity> waiting = queueEntryRepository.findAllByHospital_IdAndQueueDateAndStatus(
                id, date, QueueStatus.WAITING);
        if (orderedIds.size() != waiting.size()) {
            throw new AppException(ErrorCode.INVALID_QUEUE_ORDER);
        }

        Map<UUID, QueueEntryEntity> byId = new HashMap<>();
        waiting.forEach(entry -> byId.put(entry.getId(), entry));
        List<QueueEntryEntity> ordered = new ArrayList<>(waiting.size());
        for (String orderedId : orderedIds) {
            QueueEntryEntity entry = byId.remove(parseId(orderedId));
            if (entry == null) {
                throw new AppException(ErrorCode.INVALID_QUEUE_ORDER);
            }
            ordered.add(entry);
        }
        List<Integer> waitingPositions = waiting.stream()
                .map(QueueEntryEntity::getQueuePosition)
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .toList();
        if (waitingPositions.size() != waiting.size()) {
            throw new AppException(ErrorCode.INVALID_QUEUE_POSITIONS);
        }
        for (int index = 0; index < ordered.size(); index++) {
            ordered.get(index).setQueuePosition(waitingPositions.get(index));
        }
        queueEntryRepository.flush();
        return ordered.stream().map(this::toQueueEntry).toList();
    }

    private QueueEntry toQueueEntry(QueueEntryEntity entry) {
        ZoneId storageZone = ZoneId.systemDefault();
        ZoneId hospitalZone = ZoneId.of(entry.getHospital().getTimezone());
        return new QueueEntry(entry.getId().toString(), entry.getAppointment().getId().toString(),
                entry.getHospital().getId().toString(), entry.getQueueDate().atStartOfDay(hospitalZone),
                entry.getQueuePosition(), entry.getStatus(), entry.isPriorityFlag(),
                entry.getCreatedAt().atZone(storageZone), entry.getUpdatedAt().atZone(storageZone));
    }

    @Override
    @Transactional
    public QueueEntry callNext(String hospitalId, ZonedDateTime queueDate) {
        UUID id = parseId(hospitalId);
        hospitalAccess.requireAppointmentStaff(id);
        if (queueDate == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        // Serialize with check-in, enqueue and reorder for this hospital.
        HospitalEntity hospital = hospitalRepository.findByIdForQueueUpdate(id)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));
        LocalDate date = queueDate.withZoneSameInstant(ZoneId.of(hospital.getTimezone())).toLocalDate();
        QueueEntryEntity entry = queueEntryRepository
                .findFirstByHospital_IdAndQueueDateAndStatusAndAppointment_StatusAndQueuePositionIsNotNullOrderByQueuePositionAscIdAsc(
                        id, date, QueueStatus.WAITING, AppointmentStatus.WAITING)
                .orElseThrow(() -> new AppException(ErrorCode.NO_WAITING_QUEUE_ENTRY));
        return updateQueueStatus(entry, QueueStatus.CALLED);
    }

    @Override
    @Transactional
    public QueueEntry callByPosition(UUID hospitalId, ZonedDateTime queueDate, int position) {
        if (hospitalId == null || queueDate == null || position < 1) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        hospitalAccess.requireAppointmentStaff(hospitalId);
        HospitalEntity hospital = lockHospitalQueue(hospitalId);
        LocalDate date = queueDate.withZoneSameInstant(ZoneId.of(hospital.getTimezone())).toLocalDate();
        List<QueueEntryEntity> matches = queueEntryRepository.findAllByHospital_IdAndQueueDateAndQueuePosition(
                hospitalId, date, position);
        if (matches.isEmpty()) {
            throw new AppException(ErrorCode.QUEUE_ENTRY_NOT_FOUND);
        }
        if (matches.size() != 1) {
            throw new AppException(ErrorCode.INVALID_QUEUE_POSITIONS);
        }
        QueueEntryEntity entry = matches.get(0);
        if (entry.getStatus() != QueueStatus.WAITING
                || entry.getAppointment().getStatus() != AppointmentStatus.WAITING) {
            throw new AppException(ErrorCode.QUEUE_ENTRY_NOT_CALLABLE);
        }
        return updateQueueStatus(entry, QueueStatus.CALLED);
    }

    @Override
    @Transactional
    public QueueEntry skipQueueEntry(UUID hospitalId, String queueEntryId) {
        if (hospitalId == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        hospitalAccess.requireAppointmentStaff(hospitalId);
        UUID id = parseId(queueEntryId);
        QueueEntryScope scope = findQueueEntryScope(id, hospitalId);
        LockedQueueEntry locked = lockQueueEntry(id, scope);
        QueueEntryEntity entry = locked.entry();
        if (locked.appointment().getStatus() != AppointmentStatus.WAITING
                || (entry.getStatus() != QueueStatus.WAITING && entry.getStatus() != QueueStatus.CALLED)) {
            throw new AppException(ErrorCode.QUEUE_ENTRY_NOT_SKIPPABLE);
        }
        return updateQueueStatus(entry, QueueStatus.SKIPPED);
    }

    @Override
    @Transactional
    public QueueEntry restoreQueueEntry(UUID hospitalId, String queueEntryId) {
        if (hospitalId == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        hospitalAccess.requireAppointmentStaff(hospitalId);
        UUID id = parseId(queueEntryId);
        QueueEntryScope scope = findQueueEntryScope(id, hospitalId);
        LockedQueueEntry locked = lockQueueEntry(id, scope);
        QueueEntryEntity entry = locked.entry();
        if (locked.appointment().getStatus() != AppointmentStatus.WAITING
                || entry.getStatus() != QueueStatus.SKIPPED) {
            throw new AppException(ErrorCode.QUEUE_ENTRY_NOT_RESTORABLE);
        }
        int last = queueEntryRepository.findLastPosition(hospitalId, entry.getQueueDate());
        if (entry.getQueuePosition() == null || !Objects.equals(entry.getQueuePosition(), last)) {
            entry.setQueuePosition(last + 1);
        }
        return updateQueueStatus(entry, QueueStatus.WAITING);
    }

    private QueueEntry updateQueueStatus(QueueEntryEntity entry, QueueStatus status) {
        entry.setStatus(status);
        queueEntryRepository.flush();
        return toQueueEntry(entry);
    }

    @Override
    @Transactional
    public QueueEntry completeQueueEntry(String queueEntryId) {
        return completeQueueEntryInScope(queueEntryId, null);
    }

    @Override
    @Transactional
    public QueueEntry completeQueueEntry(UUID hospitalId, String queueEntryId) {
        if (hospitalId == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        return completeQueueEntryInScope(queueEntryId, hospitalId);
    }

    private QueueEntry completeQueueEntryInScope(String queueEntryId, UUID requestedHospitalId) {
        UUID id = parseId(queueEntryId);
        QueueEntryScope scope = findQueueEntryScope(id, requestedHospitalId);
        HospitalStaffEntity staff = hospitalAccess.requireAppointmentStaff(scope.getHospitalId());
        LockedQueueEntry locked = lockQueueEntry(id, scope);
        AppointmentEntity appointment = locked.appointment();
        QueueEntryEntity entry = locked.entry();

        if (appointment.getStatus() != AppointmentStatus.IN_PROGRESS
                || (entry.getStatus() != QueueStatus.CALLED && entry.getStatus() != QueueStatus.IN_PROGRESS)) {
            throw new AppException(ErrorCode.QUEUE_ENTRY_NOT_COMPLETABLE);
        }

        entry.setStatus(QueueStatus.DONE);
        appointment.setStatus(AppointmentStatus.COMPLETED);
        appointment.setCompletedAt(LocalDateTime.now());
        historyRepository.save(AppointmentStatusHistoryEntity.builder()
                .appointment(appointment)
                .fromStatus(AppointmentStatus.IN_PROGRESS)
                .toStatus(AppointmentStatus.COMPLETED)
                .changedBy(staff.getUserAccount().getId().toString())
                .build());
        queueEntryRepository.flush();
        return toQueueEntry(entry);
    }

    private QueueEntryScope findQueueEntryScope(UUID id, UUID hospitalId) {
        return queueEntryRepository.findScopeById(id)
                .filter(entry -> hospitalId == null || hospitalId.equals(entry.getHospitalId()))
                .orElseThrow(() -> new AppException(ErrorCode.QUEUE_ENTRY_NOT_FOUND));
    }

    private LockedQueueEntry lockQueueEntry(UUID id, QueueEntryScope scope) {
        // Follow the same lock order as enqueue: appointment before hospital.
        UUID hospitalId = scope.getHospitalId();
        AppointmentEntity appointment = appointmentRepository.findByIdAndHospitalIdForUpdate(
                scope.getAppointmentId(), hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        lockHospitalQueue(hospitalId);
        QueueEntryEntity entry = queueEntryRepository.findById(id)
                .orElseThrow(() -> new AppException(ErrorCode.QUEUE_ENTRY_NOT_FOUND));
        return new LockedQueueEntry(appointment, entry);
    }

    private HospitalEntity lockHospitalQueue(UUID hospitalId) {
        return hospitalRepository.findByIdForQueueUpdate(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));
    }

    private record LockedQueueEntry(AppointmentEntity appointment, QueueEntryEntity entry) {
    }
}
