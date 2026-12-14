package com.carepath.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.contracts.IReceptionCapacityService;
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

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ReceptionCapacityService implements IReceptionCapacityService {
    private static final int DEFAULT_SUGGESTED_CAPACITY = 10;

    private final ReceptionWindowRepository windowRepository;
    private final CapacityCounterRepository capacityRepository;
    private final HospitalPolicyRepository policyRepository;
    private final DoctorScheduleRepository doctorScheduleRepository;
    private final ServiceRepository serviceRepository;
    private final DoctorServiceRepository doctorServiceRepository;
    private final HospitalRepository hospitalRepository;
    private final AdminAuditLogger adminAuditLogger;

    @Override
    @Transactional(readOnly = true)
    public EffectiveCapacity getAvailableCapacity(UUID windowId) {
        ReceptionWindowEntity window = windowRepository.findById(windowId)
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        CapacityCounterEntity counter = requireCounter(windowId);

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
    @Transactional(readOnly = true)
    public ReceptionWindowDraft generateReceptionWindows(String scheduleId, String serviceId) {
        return generateDraftInternal(null, parseId(scheduleId), parseId(serviceId));
    }

    @Override
    @Transactional(readOnly = true)
    public ReceptionWindowDraft generateReceptionWindows(UUID hospitalId, UUID scheduleId, UUID serviceId) {
        return generateDraftInternal(hospitalId, scheduleId, serviceId);
    }

    @Override
    @Transactional
    public ReceptionWindow openReceptionWindow(String scheduleId, String serviceId, int capacity) {
        if (capacity <= 0) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        ScheduleServicePair pair = validateScheduleAndService(null, parseId(scheduleId), parseId(serviceId));
        DoctorScheduleEntity schedule = pair.schedule();
        ServiceEntity service = pair.service();
        HospitalEntity hospital = service.getHospital();

        LocalDate windowDate = schedule.getScheduleDate();
        LocalDateTime startTime = windowDate.atTime(schedule.getStartTime());
        LocalDateTime endTime = windowDate.atTime(schedule.getEndTime());

        List<ReceptionWindowEntity> existingWindows = windowRepository
                .findAllByHospital_IdAndService_IdAndWindowDate(hospital.getId(), service.getId(), windowDate);
        ensureNoOverlap(existingWindows, schedule.getDoctor().getId(), startTime, endTime);

        HospitalPolicyEntity policy = resolvePolicyOrNull(hospital.getId(), service.getId());
        int overbookingLimit = calculatePolicyOverbookingLimit(capacity, policy);
        DepartmentEntity department = schedule.getDepartment() != null ? schedule.getDepartment() : service.getDepartment();

        ReceptionWindowEntity saved = persistWindowWithCounter(
                hospital, department, service, schedule.getDoctor(), schedule,
                windowDate, startTime, endTime, capacity, overbookingLimit).window();
        return toReceptionWindow(saved);
    }

    @Override
    @Transactional
    public HospitalReceptionWindow createHospitalWindow(
            UUID hospitalId,
            UUID serviceId,
            UUID scheduleId,
            LocalDate windowDate,
            LocalTime startTime,
            LocalTime endTime,
            int capacity,
            Integer overbookingLimit) {
        if (hospitalId == null || serviceId == null || windowDate == null
                || startTime == null || endTime == null || !startTime.isBefore(endTime) || capacity <= 0) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        if (overbookingLimit != null && overbookingLimit < 0) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        HospitalEntity hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));

        DoctorScheduleEntity schedule = null;
        ServiceEntity service;
        DoctorEntity doctor = null;
        DepartmentEntity department;

        if (scheduleId != null) {
            ScheduleServicePair pair = validateScheduleAndService(hospitalId, scheduleId, serviceId);
            schedule = pair.schedule();
            service = pair.service();
            if (!schedule.getScheduleDate().equals(windowDate)) {
                throw new AppException(ErrorCode.INVALID_KEY);
            }
            if (startTime.isBefore(schedule.getStartTime()) || endTime.isAfter(schedule.getEndTime())) {
                throw new AppException(ErrorCode.INVALID_KEY);
            }
            doctor = schedule.getDoctor();
            department = schedule.getDepartment() != null ? schedule.getDepartment() : service.getDepartment();
        } else {
            service = requireActiveService(hospitalId, serviceId);
            department = service.getDepartment();
        }

        LocalDateTime startDateTime = windowDate.atTime(startTime);
        LocalDateTime endDateTime = windowDate.atTime(endTime);

        List<ReceptionWindowEntity> existingWindows = windowRepository
                .findAllByHospital_IdAndService_IdAndWindowDate(hospitalId, serviceId, windowDate);
        ensureNoOverlap(existingWindows, doctor == null ? null : doctor.getId(), startDateTime, endDateTime);

        HospitalPolicyEntity policy = resolvePolicyOrNull(hospitalId, serviceId);
        int resolvedOverbookingLimit = overbookingLimit != null
                ? overbookingLimit
                : calculatePolicyOverbookingLimit(capacity, policy);

        WindowWithCounter created = persistWindowWithCounter(
                hospital, department, service, doctor, schedule,
                windowDate, startDateTime, endDateTime, capacity, resolvedOverbookingLimit);
        return toHospitalReceptionWindow(created.window(), created.counter(), policy);
    }

    @Override
    @Transactional
    public List<HospitalReceptionWindow> generateBatchWindowsFromSchedule(
            UUID hospitalId,
            UUID scheduleId,
            UUID serviceId,
            int slotDurationMin,
            int capacityPerSlot,
            Integer overbookingLimitPerSlot) {
        if (hospitalId == null || scheduleId == null || serviceId == null
                || slotDurationMin < 5 || capacityPerSlot <= 0) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        if (overbookingLimitPerSlot != null && overbookingLimitPerSlot < 0) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        ScheduleServicePair pair = validateScheduleAndService(hospitalId, scheduleId, serviceId);
        DoctorScheduleEntity schedule = pair.schedule();
        ServiceEntity service = pair.service();
        HospitalEntity hospital = service.getHospital();
        DepartmentEntity department = schedule.getDepartment() != null ? schedule.getDepartment() : service.getDepartment();

        LocalDate windowDate = schedule.getScheduleDate();
        LocalTime shiftStart = schedule.getStartTime();
        LocalTime shiftEnd = schedule.getEndTime();
        long totalMinutes = Duration.between(shiftStart, shiftEnd).toMinutes();
        if (totalMinutes <= 0) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        List<TimeRange> slotRanges = new ArrayList<>();
        if (slotDurationMin >= totalMinutes) {
            slotRanges.add(new TimeRange(windowDate.atTime(shiftStart), windowDate.atTime(shiftEnd)));
        } else {
            LocalTime cursor = shiftStart;
            while (!cursor.plusMinutes(slotDurationMin).isAfter(shiftEnd)) {
                LocalTime next = cursor.plusMinutes(slotDurationMin);
                slotRanges.add(new TimeRange(windowDate.atTime(cursor), windowDate.atTime(next)));
                cursor = next;
            }
        }
        if (slotRanges.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        List<ReceptionWindowEntity> existingWindows = new ArrayList<>(
                windowRepository.findAllByHospital_IdAndService_IdAndWindowDate(hospitalId, serviceId, windowDate));
        UUID doctorId = schedule.getDoctor().getId();
        for (TimeRange range : slotRanges) {
            ensureNoOverlap(existingWindows, doctorId, range.start(), range.end());
        }

        HospitalPolicyEntity policy = resolvePolicyOrNull(hospitalId, serviceId);
        int resolvedOverbooking = overbookingLimitPerSlot != null
                ? overbookingLimitPerSlot
                : calculatePolicyOverbookingLimit(capacityPerSlot, policy);

        List<HospitalReceptionWindow> created = new ArrayList<>(slotRanges.size());
        for (TimeRange range : slotRanges) {
            WindowWithCounter item = persistWindowWithCounter(
                    hospital, department, service, schedule.getDoctor(), schedule,
                    windowDate, range.start(), range.end(), capacityPerSlot, resolvedOverbooking);
            created.add(toHospitalReceptionWindow(item.window(), item.counter(), policy));
        }
        return created;
    }

    @Override
    @Transactional(readOnly = true)
    public List<HospitalReceptionWindow> listHospitalWindows(UUID hospitalId, LocalDate windowDate, UUID serviceId) {
        if (hospitalId == null || windowDate == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        if (!hospitalRepository.existsById(hospitalId)) {
            throw new AppException(ErrorCode.HOSPITAL_NOT_FOUND);
        }

        List<ReceptionWindowEntity> entities = serviceId == null
                ? windowRepository.findAllByHospital_IdAndWindowDateOrderByStartTimeAsc(hospitalId, windowDate)
                : windowRepository.findAllByHospital_IdAndService_IdAndWindowDateOrderByStartTimeAsc(
                        hospitalId, serviceId, windowDate);

        if (entities.isEmpty()) {
            return List.of();
        }

        List<UUID> windowIds = entities.stream().map(ReceptionWindowEntity::getId).toList();
        Map<UUID, CapacityCounterEntity> counterByWindowId = capacityRepository.findAllByWindowIdIn(windowIds).stream()
                .collect(Collectors.toMap(CapacityCounterEntity::getWindowId, Function.identity(), (a, b) -> a));

        HospitalPolicyEntity defaultPolicy = policyRepository.findDefaultPolicy(hospitalId).orElse(null);
        Map<UUID, HospitalPolicyEntity> policyCache = new HashMap<>();

        return entities.stream()
                .map(window -> {
                    UUID svcId = window.getService().getId();
                    HospitalPolicyEntity policy = policyCache.computeIfAbsent(svcId,
                            id -> policyRepository.findServicePolicy(hospitalId, id).orElse(defaultPolicy));
                    return toHospitalReceptionWindow(window, counterByWindowId.get(window.getId()), policy);
                })
                .toList();
    }

    @Override
    @Transactional
    public ReceptionWindow updateWindowCapacity(String windowId, int capacity, int overbookingLimit) {
        ReceptionWindowEntity window = windowRepository.findById(parseId(windowId))
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        return toReceptionWindow(updateCapacityInternal(window, capacity, overbookingLimit).window());
    }

    @Override
    @Transactional
    public HospitalReceptionWindow updateHospitalWindowCapacity(
            UUID hospitalId, UUID windowId, int capacity, int overbookingLimit) {
        ReceptionWindowEntity window = requireHospitalWindow(hospitalId, windowId);
        WindowWithCounter updated = updateCapacityInternal(window, capacity, overbookingLimit);
        HospitalPolicyEntity policy = resolvePolicyOrNull(hospitalId, updated.window().getService().getId());
        return toHospitalReceptionWindow(updated.window(), updated.counter(), policy);
    }

    @Override
    @Transactional
    public ReceptionWindow closeWindow(String windowId, String reason) {
        ReceptionWindowEntity window = windowRepository.findById(parseId(windowId))
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        return toReceptionWindow(closeWindowInternal(window, reason));
    }

    @Override
    @Transactional
    public HospitalReceptionWindow closeHospitalWindow(UUID hospitalId, UUID windowId, String reason) {
        ReceptionWindowEntity window = requireHospitalWindow(hospitalId, windowId);
        ReceptionWindowEntity closed = closeWindowInternal(window, reason);
        CapacityCounterEntity counter = capacityRepository.findById(closed.getId()).orElse(null);
        HospitalPolicyEntity policy = resolvePolicyOrNull(hospitalId, closed.getService().getId());
        return toHospitalReceptionWindow(closed, counter, policy);
    }

    @Override
    @Transactional
    public ReceptionWindow reopenWindow(String windowId) {
        ReceptionWindowEntity window = windowRepository.findById(parseId(windowId))
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        return toReceptionWindow(reopenWindowInternal(window).window());
    }

    @Override
    @Transactional
    public HospitalReceptionWindow reopenHospitalWindow(UUID hospitalId, UUID windowId) {
        ReceptionWindowEntity window = requireHospitalWindow(hospitalId, windowId);
        WindowWithCounter reopened = reopenWindowInternal(window);
        HospitalPolicyEntity policy = resolvePolicyOrNull(hospitalId, reopened.window().getService().getId());
        return toHospitalReceptionWindow(reopened.window(), reopened.counter(), policy);
    }

    @Override
    @Transactional
    public ReceptionWindow setWindowStatus(String windowId, WindowStatus status) {
        if (status == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        ReceptionWindowEntity window = windowRepository.findById(parseId(windowId))
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        CapacityCounterEntity counter = requireCounter(window.getId());
        if (status == WindowStatus.OPEN
                && counter.getBookedCount() >= window.getCapacity() + window.getOverbookingLimit()) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        WindowStatus oldStatus = window.getStatus();
        window.setStatus(status);
        ReceptionWindowEntity saved = windowRepository.saveAndFlush(window);
        adminAuditLogger.log(
                saved.getHospital().getId(),
                "UPDATE_STATUS",
                "ReceptionWindow",
                saved.getId().toString(),
                Map.of("status", oldStatus.name()),
                Map.of("status", status.name()));
        return toReceptionWindow(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public ReceptionWindow getWindow(String windowId) {
        ReceptionWindowEntity window = windowRepository.findById(parseId(windowId))
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
        return toReceptionWindow(window);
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

    @Override
    @Transactional(readOnly = true)
    public EffectiveCapacity getEffectiveCapacity(String windowId) {
        return getAvailableCapacity(parseId(windowId));
    }

    private ReceptionWindowDraft generateDraftInternal(UUID expectedHospitalId, UUID scheduleId, UUID serviceId) {
        ScheduleServicePair pair = validateScheduleAndService(expectedHospitalId, scheduleId, serviceId);
        DoctorScheduleEntity schedule = pair.schedule();
        ServiceEntity service = pair.service();
        HospitalEntity hospital = service.getHospital();
        ZoneId zone = ZoneId.of(hospital.getTimezone());

        LocalDate date = schedule.getScheduleDate();
        LocalDateTime start = date.atTime(schedule.getStartTime());
        LocalDateTime end = date.atTime(schedule.getEndTime());

        int suggestedCapacity = computeSuggestedCapacity(schedule, service);
        HospitalPolicyEntity policy = resolvePolicyOrNull(hospital.getId(), service.getId());
        int suggestedOverbooking = calculatePolicyOverbookingLimit(suggestedCapacity, policy);
        DepartmentEntity department = schedule.getDepartment() != null ? schedule.getDepartment() : service.getDepartment();

        return new ReceptionWindowDraft(
                hospital.getId().toString(),
                department == null ? null : department.getId().toString(),
                service.getId().toString(),
                schedule.getDoctor().getId().toString(),
                schedule.getId().toString(),
                date.atStartOfDay(zone),
                start.atZone(zone),
                end.atZone(zone),
                suggestedCapacity,
                suggestedOverbooking);
    }

    private ScheduleServicePair validateScheduleAndService(UUID expectedHospitalId, UUID scheduleId, UUID serviceId) {
        if (scheduleId == null || serviceId == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        DoctorScheduleEntity schedule = (expectedHospitalId == null
                ? doctorScheduleRepository.findById(scheduleId)
                : doctorScheduleRepository.findByIdAndHospital_Id(scheduleId, expectedHospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        UUID hospitalId = expectedHospitalId != null ? expectedHospitalId : schedule.getHospital().getId();
        ServiceEntity service = requireActiveService(hospitalId, serviceId);

        if (!schedule.getHospital().getId().equals(service.getHospital().getId())) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        if (schedule.getStatus() != ScheduleStatus.ACTIVE) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        if (service.isRequiresDoctorSelection() && !doctorServiceRepository.existsByDoctor_IdAndHospital_IdAndService_Id(
                schedule.getDoctor().getId(), hospitalId, service.getId())) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        return new ScheduleServicePair(schedule, service);
    }

    private ServiceEntity requireActiveService(UUID hospitalId, UUID serviceId) {
        ServiceEntity service = serviceRepository.findById(serviceId)
                .filter(item -> item.getHospital().getId().equals(hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_FOUND));
        if (service.getStatus() != EntityStatus.ACTIVE) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        return service;
    }

    private ReceptionWindowEntity requireHospitalWindow(UUID hospitalId, UUID windowId) {
        if (hospitalId == null || windowId == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        return windowRepository.findByIdAndHospital_Id(windowId, hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.WINDOW_NOT_FOUND));
    }

    private CapacityCounterEntity requireCounter(UUID windowId) {
        return capacityRepository.findById(windowId)
                .filter(value -> value.getBookedCount() >= 0)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_CAPACITY_COUNTER));
    }

    private void ensureNoOverlap(
            List<ReceptionWindowEntity> existingWindows,
            UUID doctorId,
            LocalDateTime startTime,
            LocalDateTime endTime) {
        for (ReceptionWindowEntity existing : existingWindows) {
            UUID existingDoctorId = existing.getDoctor() == null ? null : existing.getDoctor().getId();
            if (Objects.equals(existingDoctorId, doctorId)
                    && existing.getStartTime().isBefore(endTime)
                    && existing.getEndTime().isAfter(startTime)) {
                throw new AppException(ErrorCode.CONFLICT);
            }
        }
    }

    private WindowWithCounter persistWindowWithCounter(
            HospitalEntity hospital,
            DepartmentEntity department,
            ServiceEntity service,
            DoctorEntity doctor,
            DoctorScheduleEntity schedule,
            LocalDate windowDate,
            LocalDateTime startTime,
            LocalDateTime endTime,
            int capacity,
            int overbookingLimit) {
        ReceptionWindowEntity window = ReceptionWindowEntity.builder()
                .hospital(hospital)
                .department(department)
                .service(service)
                .doctor(doctor)
                .schedule(schedule)
                .windowDate(windowDate)
                .startTime(startTime)
                .endTime(endTime)
                .capacity(capacity)
                .overbookingLimit(overbookingLimit)
                .status(WindowStatus.OPEN)
                .build();

        ReceptionWindowEntity saved = windowRepository.saveAndFlush(window);
        CapacityCounterEntity counter = capacityRepository.saveAndFlush(new CapacityCounterEntity(saved));

        Map<String, Object> auditValue = new HashMap<>();
        auditValue.put("serviceId", service.getId().toString());
        auditValue.put("windowDate", windowDate.toString());
        auditValue.put("startTime", startTime.toLocalTime().toString());
        auditValue.put("endTime", endTime.toLocalTime().toString());
        auditValue.put("capacity", capacity);
        auditValue.put("overbookingLimit", overbookingLimit);
        if (doctor != null) {
            auditValue.put("doctorId", doctor.getId().toString());
        }
        if (schedule != null) {
            auditValue.put("scheduleId", schedule.getId().toString());
        }
        adminAuditLogger.log(hospital.getId(), "CREATE", "ReceptionWindow", saved.getId().toString(), null, auditValue);
        return new WindowWithCounter(saved, counter);
    }

    private WindowWithCounter updateCapacityInternal(ReceptionWindowEntity window, int capacity, int overbookingLimit) {
        if (capacity <= 0 || overbookingLimit < 0) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        CapacityCounterEntity counter = requireCounter(window.getId());
        if (capacity + overbookingLimit < counter.getBookedCount()) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        Map<String, Object> oldValue = Map.of(
                "capacity", window.getCapacity(),
                "overbookingLimit", window.getOverbookingLimit(),
                "status", window.getStatus().name());

        window.setCapacity(capacity);
        window.setOverbookingLimit(overbookingLimit);
        if (window.getStatus() != WindowStatus.CLOSED) {
            window.setStatus(counter.getBookedCount() >= capacity + overbookingLimit
                    ? WindowStatus.FULL
                    : WindowStatus.OPEN);
        }

        ReceptionWindowEntity saved = windowRepository.saveAndFlush(window);
        adminAuditLogger.log(
                saved.getHospital().getId(),
                "UPDATE",
                "ReceptionWindow",
                saved.getId().toString(),
                oldValue,
                Map.of(
                        "capacity", saved.getCapacity(),
                        "overbookingLimit", saved.getOverbookingLimit(),
                        "status", saved.getStatus().name()));
        return new WindowWithCounter(saved, counter);
    }

    private ReceptionWindowEntity closeWindowInternal(ReceptionWindowEntity window, String reason) {
        String normalizedReason = reason == null ? "" : reason.strip();
        if (normalizedReason.isEmpty() || normalizedReason.length() > 255) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        if (window.getStatus() == WindowStatus.CLOSED) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        String oldStatus = window.getStatus().name();
        window.setStatus(WindowStatus.CLOSED);
        ReceptionWindowEntity saved = windowRepository.saveAndFlush(window);
        adminAuditLogger.log(
                saved.getHospital().getId(),
                "CLOSE",
                "ReceptionWindow",
                saved.getId().toString(),
                Map.of("status", oldStatus),
                Map.of("status", WindowStatus.CLOSED.name(), "reason", normalizedReason));
        return saved;
    }

    private WindowWithCounter reopenWindowInternal(ReceptionWindowEntity window) {
        if (window.getStatus() != WindowStatus.CLOSED) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        CapacityCounterEntity counter = requireCounter(window.getId());
        WindowStatus nextStatus = counter.getBookedCount() >= window.getCapacity() + window.getOverbookingLimit()
                ? WindowStatus.FULL
                : WindowStatus.OPEN;

        window.setStatus(nextStatus);
        ReceptionWindowEntity saved = windowRepository.saveAndFlush(window);
        adminAuditLogger.log(
                saved.getHospital().getId(),
                "REOPEN",
                "ReceptionWindow",
                saved.getId().toString(),
                Map.of("status", WindowStatus.CLOSED.name()),
                Map.of("status", nextStatus.name()));
        return new WindowWithCounter(saved, counter);
    }

    private HospitalPolicyEntity resolvePolicyOrNull(UUID hospitalId, UUID serviceId) {
        return policyRepository.findServicePolicy(hospitalId, serviceId)
                .or(() -> policyRepository.findDefaultPolicy(hospitalId))
                .orElse(null);
    }

    private int computeSuggestedCapacity(DoctorScheduleEntity schedule, ServiceEntity service) {
        Integer durationMin = service.getDurationMin();
        if (durationMin != null && durationMin > 0) {
            long totalMinutes = Duration.between(schedule.getStartTime(), schedule.getEndTime()).toMinutes();
            if (totalMinutes > 0) {
                return (int) Math.max(1, totalMinutes / durationMin);
            }
        }
        return DEFAULT_SUGGESTED_CAPACITY;
    }

    private int calculatePolicyOverbookingLimit(int capacity, HospitalPolicyEntity policy) {
        if (policy == null || !policy.isAllowOverbooking() || policy.getOverbookingLimitPct() == null) {
            return 0;
        }
        return BigDecimal.valueOf(capacity)
                .multiply(policy.getOverbookingLimitPct())
                .divide(BigDecimal.valueOf(100), 0, RoundingMode.DOWN)
                .intValue();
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
                window.getCreatedAt() == null ? null : window.getCreatedAt().atZone(zone),
                window.getUpdatedAt() == null ? null : window.getUpdatedAt().atZone(zone));
    }

    private HospitalReceptionWindow toHospitalReceptionWindow(
            ReceptionWindowEntity window,
            CapacityCounterEntity counter,
            HospitalPolicyEntity policy) {
        ZoneId zone = ZoneId.of(window.getHospital().getTimezone());
        int bookedCount = counter == null ? 0 : Math.max(0, counter.getBookedCount());
        int effectiveOverbooking = (policy != null && policy.isAllowOverbooking()) ? window.getOverbookingLimit() : 0;
        LocalDateTime now = LocalDateTime.now(zone);
        boolean bookable = window.getStatus() == WindowStatus.OPEN
                && now.isBefore(window.getStartTime())
                && (policy == null || !window.getWindowDate().isAfter(now.toLocalDate().plusDays(policy.getBookingAdvanceDays())));
        int available = bookable ? Math.max(0, window.getCapacity() + effectiveOverbooking - bookedCount) : 0;

        return new HospitalReceptionWindow(
                window.getId().toString(),
                window.getHospital().getId().toString(),
                window.getDepartment() == null ? null : window.getDepartment().getId().toString(),
                window.getDepartment() == null ? null : window.getDepartment().getName(),
                window.getService().getId().toString(),
                window.getService().getCode(),
                window.getService().getName(),
                window.getDoctor() == null ? null : window.getDoctor().getId().toString(),
                window.getDoctor() == null ? null : window.getDoctor().getFullName(),
                window.getSchedule() == null ? null : window.getSchedule().getId().toString(),
                window.getWindowDate(),
                window.getStartTime().atZone(zone),
                window.getEndTime().atZone(zone),
                window.getCapacity(),
                window.getOverbookingLimit(),
                bookedCount,
                available,
                window.getStatus(),
                window.getCreatedAt() == null ? null : window.getCreatedAt().atZone(zone),
                window.getUpdatedAt() == null ? null : window.getUpdatedAt().atZone(zone));
    }

    private record ScheduleServicePair(DoctorScheduleEntity schedule, ServiceEntity service) {}

    private record TimeRange(LocalDateTime start, LocalDateTime end) {}

    private record WindowWithCounter(ReceptionWindowEntity window, CapacityCounterEntity counter) {}
}
