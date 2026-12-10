package com.carepath.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IBookingService;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.AppointmentStatusHistoryEntity;
import com.carepath.entities.CapacityCounterEntity;
import com.carepath.entities.DoctorEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.PatientEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.entities.enums.CancelledBy;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.WindowStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.AppointmentStatusHistoryRepository;
import com.carepath.repository.CapacityCounterRepository;
import com.carepath.repository.DoctorRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.PatientRepository;
import com.carepath.repository.ReceptionWindowRepository;
import com.carepath.repository.ServiceRepository;
import com.carepath.repository.UserAccountRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class BookingService implements IBookingService {
    private static final List<AppointmentStatus> ACTIVE_BOOKING_STATUSES = List.of(
            AppointmentStatus.BOOKED, AppointmentStatus.CHECKED_IN,
            AppointmentStatus.WAITING, AppointmentStatus.IN_PROGRESS);

    private final PatientRepository patientRepository;
    private final UserAccountRepository userAccountRepository;
    private final ReceptionWindowRepository windowRepository;
    private final DoctorRepository doctorRepository;
    private final CapacityCounterRepository capacityRepository;
    private final AppointmentRepository appointmentRepository;
    private final AppointmentStatusHistoryRepository appointmentStatusHistoryRepository;

    private final HospitalPolicyRepository policyRepository;
    private final HospitalAccess hospitalAccess;
    private final com.carepath.contracts.IPaymentWalletService paymentService;

    @Override
    @Transactional
    public Appointment createOnlineBookingForAccount(UUID accountId, UUID windowId) {
        var account = userAccountRepository.findById(accountId)
                .filter(user -> user.getStatus() == EntityStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATE));
        if (!account.isVerified()) {
            throw new AppException(ErrorCode.ACCOUNT_NOT_VERIFIED);
        }
        return createOnlineBooking(account.getPatient(), windowId);
    }

    @Override
    @Transactional
    public Appointment createOnlineBooking(String patientId,
            String windowId) {
        UUID patientUuid = this.parseId(patientId);
        PatientEntity patient = patientRepository.findById(patientUuid)
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_NOT_FOUND));
        return createOnlineBooking(patient, this.parseId(windowId));
    }

    private Appointment createOnlineBooking(PatientEntity patient, UUID windowUuid) {
        ReceptionWindowEntity window = windowRepository.findById(windowUuid)
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        return toBookingResponse(bookWindow(patient, window, null));
    }

    private AppointmentEntity bookWindow(PatientEntity patient, ReceptionWindowEntity window,
            AppointmentEntity previousAppointment) {
        if (window.getStatus() != WindowStatus.OPEN) {
            throw new AppException(ErrorCode.WINDOW_NOT_OPEN);
        }
        HospitalEntity hospital = window.getHospital();
        HospitalPolicyEntity policy = policyRepository.findServicePolicy(hospital.getId(), window.getService().getId())
                .or(() -> policyRepository.findDefaultPolicy(hospital.getId()))
                .orElseThrow(() -> new AppException(ErrorCode.BOOKING_POLICY_NOT_CONFIGURED));

        ZoneId hospitalZone = ZoneId.of(window.getHospital().getTimezone());
        LocalDateTime now = LocalDateTime.now(hospitalZone);

        LocalDate lastBookDate = now.toLocalDate().plusDays(policy.getBookingAdvanceDays());
        if (window.getWindowDate().isAfter(lastBookDate)) {
            throw new AppException(ErrorCode.WINDOW_NOT_OPEN);
        }
        if (!now.isBefore(window.getStartTime())) {
            throw new AppException(ErrorCode.WINDOW_NOT_OPEN);
        }

        CapacityCounterEntity capacity = capacityRepository.findById(window.getId())
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));

        if (policy.isPreventDuplicateBooking()
                && appointmentRepository.existsByPatient_IdAndWindow_IdAndStatusIn(
                        patient.getId(), window.getId(), ACTIVE_BOOKING_STATUSES)) {
            throw new AppException(ErrorCode.DUPLICATE_BOOKING);
        }

        int bookingLimit = window.getCapacity()
                + (policy.isAllowOverbooking() ? window.getOverbookingLimit() : 0);
        if (capacity.getBookedCount() >= bookingLimit) {
            throw new AppException(ErrorCode.WINDOW_CAPACITY_EXCEEDED);
        }

        capacity.setBookedCount(capacity.getBookedCount() + 1);

        var doctor = window.getDoctor();
        return appointmentRepository.saveAndFlush(AppointmentEntity.builder()
                .bookingCode(UUID.randomUUID().toString())
                .hospital(hospital)
                .patient(patient)
                .service(window.getService())
                .window(window)
                .doctor(doctor)
                .parentAppointment(previousAppointment)
                .status(AppointmentStatus.BOOKED)
                .build());
    }

    static Appointment toBookingResponse(AppointmentEntity appointment) {
        var window = appointment.getWindow();
        var doctor = appointment.getDoctor();
        var parent = appointment.getParentAppointment();
        var successor = appointment.getSupersededBy();
        var cancelledBy = appointment.getCancelledBy();
        ZoneId hospitalZone = ZoneId.of(appointment.getHospital().getTimezone());
        ZoneId storageZone = ZoneId.systemDefault();
        return new Appointment(
                appointment.getId().toString(), appointment.getBookingCode(), appointment.getHospital().getId().toString(),
                appointment.getPatient().getId().toString(), appointment.getService().getId().toString(), window.getId().toString(),
                doctor == null ? null : doctor.getId().toString(), window.getWindowDate().atStartOfDay(hospitalZone),
                appointment.getStatus(), successor == null ? null : successor.getId().toString(),
                parent == null ? null : parent.getId().toString(),
                cancelledBy == null ? null : cancelledBy.name(), appointment.getCancelReason(),
                appointment.getBookedAt().atZone(storageZone),
                appointment.getCheckedInAt() == null ? null : appointment.getCheckedInAt().atZone(storageZone),
                appointment.getCompletedAt() == null ? null : appointment.getCompletedAt().atZone(storageZone));
    }

    @Override
    @Transactional
    public Appointment cancelAppointment(String appointmentId, String reason, UUID accountId) {
        UUID id = parseId(appointmentId);
        PatientEntity patient = userAccountRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATE)).getPatient();
        AppointmentEntity appointment = appointmentRepository.findByIdAndPatient_Id(id, patient.getId())
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        requireCancellable(appointment);

        HospitalEntity hospital = appointment.getHospital();
        ReceptionWindowEntity window = appointment.getWindow();
        ServiceEntity service = appointment.getService();
        HospitalPolicyEntity policy = policyRepository.findServicePolicy(hospital.getId(), service.getId())
                .or(() -> policyRepository.findDefaultPolicy(hospital.getId()))
                .orElseThrow(() -> new AppException(ErrorCode.BOOKING_POLICY_NOT_CONFIGURED));
        ZoneId hospitalZone = ZoneId.of(hospital.getTimezone());
        ZonedDateTime now = ZonedDateTime.now(hospitalZone);
        ZonedDateTime cutoff = window.getStartTime().atZone(hospitalZone).minusMinutes(policy.getCancelCutoffMin());
        if (!policy.isAllowSelfCancelAfterCutoff() && now.isAfter(cutoff)) {
            throw new AppException(ErrorCode.CANCELLATION_CUTOFF_EXCEEDED);
        }

        return cancelBookedAppointment(appointment, CancelledBy.PATIENT, reason, accountId, now);
    }

    @Override
    @Transactional
    public Appointment cancelAppointmentByStaff(UUID hospitalId, String appointmentId, String reason) {
        UUID accountId = hospitalAccess.requireAppointmentStaff(hospitalId).getUserAccount().getId();
        if (reason == null || reason.isBlank() || reason.strip().length() > 255) {
            throw new AppException(ErrorCode.INVALID_CANCELLATION_REASON);
        }

        AppointmentEntity appointment = appointmentRepository.findByIdAndHospitalIdForUpdate(parseId(appointmentId), hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        requireCancellable(appointment);
        return cancelBookedAppointment(appointment, CancelledBy.HOSPITAL, reason.strip(), accountId,
                ZonedDateTime.now());
    }

    private void requireCancellable(AppointmentEntity appointment) {
        if (appointment.getStatus() != AppointmentStatus.BOOKED) {
            throw new AppException(ErrorCode.APPOINTMENT_NOT_CANCELLABLE);
        }
    }

    private Appointment cancelBookedAppointment(AppointmentEntity appointment, CancelledBy cancelledBy,
            String reason, UUID actorId, ZonedDateTime cancelledAt) {
        CapacityCounterEntity capacity = capacityRepository.findById(appointment.getWindow().getId())
                .filter(counter -> counter.getBookedCount() > 0)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_CAPACITY_COUNTER));
        capacity.setBookedCount(capacity.getBookedCount() - 1);
        appointment.setStatus(AppointmentStatus.CANCELLED);
        appointment.setCancelledBy(cancelledBy);
        appointment.setCancelReason(reason);
        appointment.setCancelledAt(cancelledAt.withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime());
        recordStatusHistory(appointment, AppointmentStatus.BOOKED, actorId, reason);
        paymentService.settlePaymentsOnCancel(appointment.getId());

        return toBookingResponse(appointment);
    }

    @Override
    @Transactional
    public Appointment rescheduleAppointment(String appointmentId, String newWindowId, UUID accountId) {
        UUID id = parseId(appointmentId);
        UUID targetWindowId = parseId(newWindowId);
        if (accountId == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATE);
        }
        var patient = userAccountRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATE)).getPatient();
        var oldAppointment = appointmentRepository.findByIdAndPatient_Id(id, patient.getId())
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        var oldWindow = oldAppointment.getWindow();
        ZoneId hospitalZone = ZoneId.of(oldAppointment.getHospital().getTimezone());
        if (oldAppointment.getStatus() != AppointmentStatus.BOOKED
                || !LocalDateTime.now(hospitalZone).isBefore(oldWindow.getStartTime())) {
            throw new AppException(ErrorCode.APPOINTMENT_NOT_RESCHEDULABLE);
        }

        var newWindow = windowRepository.findById(targetWindowId)
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        if (oldWindow.getId().equals(targetWindowId)
                || !oldAppointment.getHospital().getId().equals(newWindow.getHospital().getId())
                || !oldAppointment.getService().getId().equals(newWindow.getService().getId())) {
            throw new AppException(ErrorCode.INVALID_RESCHEDULE_WINDOW);
        }

        var oldCounter = capacityRepository.findById(oldWindow.getId())
                .filter(counter -> counter.getBookedCount() > 0)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_CAPACITY_COUNTER));
        var newAppointment = bookWindow(patient, newWindow, oldAppointment);
        oldCounter.setBookedCount(oldCounter.getBookedCount() - 1);
        oldAppointment.setStatus(AppointmentStatus.RESCHEDULED);
        oldAppointment.setSupersededBy(newAppointment);
        paymentService.movePayments(oldAppointment.getId(), newAppointment.getId());
        recordStatusHistory(oldAppointment, AppointmentStatus.BOOKED, accountId, null);
        recordStatusHistory(newAppointment, null, accountId, null);
        return toBookingResponse(newAppointment);
    }

    private void recordStatusHistory(AppointmentEntity appointment, AppointmentStatus fromStatus,
            UUID actorId, String note) {
        appointmentStatusHistoryRepository.save(AppointmentStatusHistoryEntity.builder()
                .appointment(appointment)
                .fromStatus(fromStatus)
                .toStatus(appointment.getStatus())
                .changedBy(actorId.toString())
                .note(note)
                .build());
    }

    @Override
    @Transactional(readOnly = true)
    public List<Appointment> getAppointmentsByPatient(String patientId) {
        return appointmentRepository.findAllByPatient_IdOrderByBookedAtDescIdDesc(parseId(patientId)).stream()
                .map(BookingService::toBookingResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Appointment getAppointment(String appointmentId) {
        return appointmentRepository.findById(parseId(appointmentId))
                .map(BookingService::toBookingResponse)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
    }

    @Override
    @Transactional(readOnly = true)
    public List<Appointment> getAppointmentsForAccount(UUID accountId) {
        return getAppointmentsByPatient(requireAccountPatientId(accountId).toString());
    }

    @Override
    @Transactional(readOnly = true)
    public Appointment getAppointmentForAccount(String appointmentId, UUID accountId) {
        UUID patientId = requireAccountPatientId(accountId);
        return appointmentRepository.findOneByIdAndPatient_Id(parseId(appointmentId), patientId)
                .map(BookingService::toBookingResponse)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
    }

    private UUID requireAccountPatientId(UUID accountId) {
        return userAccountRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATE))
                .getPatient().getId();
    }

    private UUID parseId(String uuid) {
        if (uuid == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        try {
            return UUID.fromString(uuid);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
    }
}
