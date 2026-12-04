package com.carepath.service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
public class ReceptionCapacityService {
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
}
