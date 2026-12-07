package com.carepath.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.contracts.IReceptionCapacityService;
import com.carepath.contracts.IReceptionCapacityService.EffectiveCapacity;
import com.carepath.entities.CapacityCounterEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.enums.WindowStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.CapacityCounterRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.ReceptionWindowRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ReceptionCapacityService implements IReceptionCapacityService {
    private final ReceptionWindowRepository windowRepository;
    private final CapacityCounterRepository capacityRepository;
    private final HospitalPolicyRepository policyRepository;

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
                window.getCreatedAt().atZone(zone),
                window.getUpdatedAt().atZone(zone));
    }

    @Override
    public EffectiveCapacity getEffectiveCapacity(String windowId) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'getEffectiveCapacity'");
    }
}
