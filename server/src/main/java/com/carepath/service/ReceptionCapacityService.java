package com.carepath.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.contracts.IReceptionCapacityService;
import com.carepath.entities.CapacityCounterEntity;
import com.carepath.entities.DepartmentEntity;
import com.carepath.entities.DoctorEntity;
import com.carepath.entities.DoctorHospitalEntity;
import com.carepath.entities.DoctorHospitalId;
import com.carepath.entities.DoctorScheduleEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.ScheduleStatus;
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

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ReceptionCapacityService implements IReceptionCapacityService {
    private final ReceptionWindowRepository windowRepository;
    private final CapacityCounterRepository capacityRepository;
    private final HospitalPolicyRepository policyRepository;
    private final HospitalRepository hospitalRepository;
    private final ServiceRepository serviceRepository;
    private final DepartmentRepository departmentRepository;
    private final DoctorHospitalRepository doctorHospitalRepository;
    private final DoctorScheduleRepository scheduleRepository;
    private final AdminAuditLogger auditLogger;

    @Transactional
    public ReceptionWindow createReceptionWindow(
            UUID hospitalId,
            UUID serviceId,
            UUID departmentId,
            UUID doctorId,
            UUID scheduleId,
            LocalDate windowDate,
            LocalTime startTime,
            LocalTime endTime,
            int capacity,
            Integer overbookingLimit) {
        if (hospitalId == null || serviceId == null || windowDate == null
                || startTime == null || endTime == null
                || !startTime.isBefore(endTime)
                || capacity < 1
                || (overbookingLimit != null && overbookingLimit < 0)) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        HospitalEntity hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));

        ServiceEntity service = serviceRepository.findByIdAndHospital_Id(serviceId, hospitalId)
                .filter(s -> s.getStatus() == EntityStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_FOUND));

        DoctorScheduleEntity schedule = null;
        if (scheduleId != null) {
            schedule = scheduleRepository.findByIdAndHospital_Id(scheduleId, hospitalId)
                    .filter(s -> s.getStatus() == ScheduleStatus.ACTIVE)
                    .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
            if (!schedule.getScheduleDate().equals(windowDate)
                    || startTime.isBefore(schedule.getStartTime())
                    || endTime.isAfter(schedule.getEndTime())) {
                throw new AppException(ErrorCode.INVALID_KEY);
            }
        }

        DoctorEntity doctor = null;
        if (doctorId != null) {
            DoctorHospitalEntity assignment = doctorHospitalRepository
                    .findById(new DoctorHospitalId(doctorId, hospitalId))
                    .filter(item -> item.getStatus() == EntityStatus.ACTIVE)
                    .orElseThrow(() -> new AppException(ErrorCode.DOCTOR_NOT_FOUND));
            if (schedule != null && !schedule.getDoctor().getId().equals(doctorId)) {
                throw new AppException(ErrorCode.INVALID_KEY);
            }
            doctor = assignment.getDoctor();
        } else if (schedule != null) {
            doctor = schedule.getDoctor();
        }

        DepartmentEntity department = null;
        if (departmentId != null) {
            department = departmentRepository.findByIdAndHospital_Id(departmentId, hospitalId)
                    .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        } else if (service.getDepartment() != null) {
            department = service.getDepartment();
        } else if (schedule != null && schedule.getDepartment() != null) {
            department = schedule.getDepartment();
        }

        int resolvedOverbooking = overbookingLimit != null
                ? overbookingLimit
                : resolvePolicyOverbooking(hospitalId, serviceId, capacity);

        ReceptionWindowEntity saved = windowRepository.saveAndFlush(ReceptionWindowEntity.builder()
                .hospital(hospital)
                .department(department)
                .service(service)
                .doctor(doctor)
                .schedule(schedule)
                .windowDate(windowDate)
                .startTime(windowDate.atTime(startTime))
                .endTime(windowDate.atTime(endTime))
                .capacity(capacity)
                .overbookingLimit(resolvedOverbooking)
                .status(WindowStatus.OPEN)
                .build());
        capacityRepository.save(new CapacityCounterEntity(saved));

        Map<String, Object> auditPayload = new LinkedHashMap<>();
        auditPayload.put("serviceId", serviceId.toString());
        auditPayload.put("windowDate", windowDate.toString());
        auditPayload.put("startTime", startTime.toString());
        auditPayload.put("endTime", endTime.toString());
        auditPayload.put("capacity", capacity);
        auditPayload.put("overbookingLimit", resolvedOverbooking);
        if (doctor != null) {
            auditPayload.put("doctorId", doctor.getId().toString());
        }
        if (schedule != null) {
            auditPayload.put("scheduleId", schedule.getId().toString());
        }
        auditLogger.log(hospitalId, "CREATE_RECEPTION_WINDOW", "RECEPTION_WINDOW",
                saved.getId().toString(), null, auditPayload);

        return toReceptionWindow(saved);
    }

    @Transactional(readOnly = true)
    public List<ReceptionWindow> listHospitalWindows(UUID hospitalId, LocalDate windowDate) {
        if (hospitalId == null || windowDate == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        return windowRepository.findAllByHospital_IdAndWindowDateOrderByStartTimeAsc(hospitalId, windowDate)
                .stream()
                .map(this::toReceptionWindow)
                .toList();
    }

    @Transactional
    public ReceptionWindow updateWindowStatus(UUID hospitalId, UUID windowId, WindowStatus targetStatus) {
        if (hospitalId == null || windowId == null
                || (targetStatus != WindowStatus.OPEN && targetStatus != WindowStatus.CLOSED)) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        ReceptionWindowEntity window = windowRepository.findByIdAndHospital_Id(windowId, hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        WindowStatus oldStatus = window.getStatus();

        WindowStatus nextStatus = targetStatus;
        if (targetStatus == WindowStatus.OPEN) {
            int bookedCount = capacityRepository.findById(windowId)
                    .map(CapacityCounterEntity::getBookedCount)
                    .orElse(0);
            int maxLimit = window.getCapacity() + window.getOverbookingLimit();
            if (bookedCount >= maxLimit) {
                nextStatus = WindowStatus.FULL;
            }
        }

        window.setStatus(nextStatus);
        ReceptionWindowEntity saved = windowRepository.saveAndFlush(window);
        auditLogger.log(
                hospitalId,
                nextStatus == WindowStatus.CLOSED ? "CLOSE_RECEPTION_WINDOW" : "REOPEN_RECEPTION_WINDOW",
                "RECEPTION_WINDOW",
                windowId.toString(),
                Map.of("status", oldStatus.name()),
                Map.of("status", nextStatus.name()));
        return toReceptionWindow(saved);
    }

    private int resolvePolicyOverbooking(UUID hospitalId, UUID serviceId, int capacity) {
        return policyRepository.findServicePolicy(hospitalId, serviceId)
                .or(() -> policyRepository.findDefaultPolicy(hospitalId))
                .filter(HospitalPolicyEntity::isAllowOverbooking)
                .map(policy -> policy.getOverbookingLimitPct()
                        .multiply(BigDecimal.valueOf(capacity))
                        .divide(BigDecimal.valueOf(100), 0, RoundingMode.FLOOR)
                        .intValue())
                .orElse(0);
    }

    @Transactional(readOnly = true)
    public EffectiveCapacity getAvailableCapacity(UUID windowId) {
        ReceptionWindowEntity window = windowRepository.findById(windowId)
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        CapacityCounterEntity counter = capacityRepository.findById(windowId)
                .filter(value -> value.getBookedCount() >= 0)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_CAPACITY_COUNTER));

        UUID hospitalId = window.getHospital().getId();
        HospitalPolicyEntity policy = policyRepository.findServicePolicy(hospitalId, window.getService().getId())
                .or(() -> policyRepository.findDefaultPolicy(hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.BOOKING_POLICY_NOT_CONFIGURED));

        int overbookingLimit = policy.isAllowOverbooking() ? window.getOverbookingLimit() : 0;
        LocalDateTime now = LocalDateTime.now(ZoneId.of(window.getHospital().getTimezone()));
        boolean bookable = window.getStatus() == WindowStatus.OPEN
                && now.isBefore(window.getStartTime())
                && !window.getWindowDate().isAfter(now.toLocalDate().plusDays(policy.getBookingAdvanceDays()));
        int available = bookable ? Math.max(0, window.getCapacity() + overbookingLimit - counter.getBookedCount()) : 0;

        return new EffectiveCapacity(windowId.toString(), window.getCapacity(), overbookingLimit,
                counter.getBookedCount(), available);
    }

    @Override
    public ReceptionWindowDraft generateReceptionWindows(String scheduleId, String serviceId) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'generateReceptionWindows'");
    }

    @Override
    public ReceptionWindow openReceptionWindow(String scheduleId, String serviceId, int capacity) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'openReceptionWindow'");
    }

    @Override
    public ReceptionWindow updateWindowCapacity(String windowId, int capacity, int overbookingLimit) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'updateWindowCapacity'");
    }

    @Override
    public ReceptionWindow closeWindow(String windowId, String reason) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'closeWindow'");
    }

    @Override
    public ReceptionWindow reopenWindow(String windowId) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'reopenWindow'");
    }

    @Override
    public ReceptionWindow setWindowStatus(String windowId, WindowStatus status) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'setWindowStatus'");
    }

    @Override
    public ReceptionWindow getWindow(String windowId) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'getWindow'");
    }

    @Override
    @Transactional(readOnly = true)
    public List<ReceptionWindow> listOpenWindows(String hospitalId, String serviceId, LocalDate windowDate) {
        return windowRepository.findAllByHospital_IdAndService_IdAndWindowDate(
                        parseId(hospitalId), parseId(serviceId), windowDate)
                .stream()
                .filter(window -> window.getStatus() == WindowStatus.OPEN)
                .sorted(Comparator.comparing(ReceptionWindowEntity::getStartTime))
                .map(this::toReceptionWindow)
                .toList();
    }

    private UUID parseId(String id) {
        if (id == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        try {
            return UUID.fromString(id);
        } catch (IllegalArgumentException exception) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
    }

    private ReceptionWindow toReceptionWindow(ReceptionWindowEntity window) {
        ZoneId zone = ZoneId.of(window.getHospital().getTimezone());
        ZonedDateTime createdAt = window.getCreatedAt() == null
                ? ZonedDateTime.now(zone)
                : window.getCreatedAt().atZone(zone);
        ZonedDateTime updatedAt = window.getUpdatedAt() == null
                ? createdAt
                : window.getUpdatedAt().atZone(zone);
        return new ReceptionWindow(
                window.getId().toString(),
                window.getHospital().getId().toString(),
                window.getDepartment() == null ? null : window.getDepartment().getId().toString(),
                window.getService().getId().toString(),
                window.getDoctor() == null ? null : window.getDoctor().getId().toString(),
                window.getSchedule() == null ? null : window.getSchedule().getId().toString(),
                window.getWindowDate().atStartOfDay(zone),
                window.getStartTime().atZone(zone),
                window.getEndTime().atZone(zone),
                window.getCapacity(),
                window.getOverbookingLimit(),
                window.getStatus(),
                createdAt,
                updatedAt);
    }

    @Override
    public EffectiveCapacity getEffectiveCapacity(String windowId) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'getEffectiveCapacity'");
    }
}
