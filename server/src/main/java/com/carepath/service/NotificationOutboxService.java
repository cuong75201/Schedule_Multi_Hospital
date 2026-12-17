package com.carepath.service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;

import com.carepath.contracts.INotificationOutboxService;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.NotificationOutboxEntity;
import com.carepath.entities.PatientEntity;
import com.carepath.entities.enums.NotificationChannel;
import com.carepath.entities.enums.NotificationStatus;
import com.carepath.repository.NotificationOutboxRepository;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;


@Service
@RequiredArgsConstructor
public class NotificationOutboxService implements INotificationOutboxService {
    private final NotificationOutboxRepository notificationOutboxRepository;
    private final EntityManager entityMapper;

    @Override
    public NotificationOutbox enqueue(String hospitalId, String patientId, NotificationChannel channel,
            String templateCode, Object payload) {

        HospitalEntity hospital = hospitalId != null ? entityMapper.getReference(HospitalEntity.class, UUID.fromString(hospitalId)) : null;
        PatientEntity patient = patientId != null ? entityMapper.getReference(PatientEntity.class, UUID.fromString(patientId)) : null;
        
        NotificationOutboxEntity outbox = NotificationOutboxEntity.builder()
                .hospital(hospital)
                .patient(patient)
                .channel(channel)
                .templateCode(templateCode)
                .payload(payload)
                .status(NotificationStatus.PENDING)
                .retryCount(0)
                .build();
        
        notificationOutboxRepository.save(outbox);
        notificationOutboxRepository.flush(); // Đảm bảo rằng entity được lưu ngay lập tức để có ID

        return NotificationOutbox.builder()
                .id(outbox.getId())
                .hospitalId(hospitalId)
                .patientId(patientId)
                .channel(outbox.getChannel())
                .templateCode(outbox.getTemplateCode())
                .payload(outbox.getPayload())
                .status(outbox.getStatus())
                .sentAt(outbox.getSentAt())
                .errorMessage(outbox.getErrorMessage())
                .retryCount(outbox.getRetryCount())
                .build();
    }

    @Override
    public void markSent(Long outboxId) {
        NotificationOutboxEntity outbox = notificationOutboxRepository.findById(outboxId)
                .orElseThrow(() -> new IllegalArgumentException("NotificationOutbox not found with id: " + outboxId));
        outbox.setStatus(NotificationStatus.SENT);
        outbox.setSentAt(java.time.ZonedDateTime.now());
        notificationOutboxRepository.save(outbox);
    }

    @Override
    public void markFailed(Long outboxId, String error) {
        NotificationOutboxEntity outbox = notificationOutboxRepository.findById(outboxId)
                .orElseThrow(() -> new IllegalArgumentException("NotificationOutbox not found with id: " + outboxId));
        outbox.setStatus(NotificationStatus.FAILED);
        outbox.setRetryCount(outbox.getRetryCount() + 1);
        outbox.setErrorMessage(error);
        notificationOutboxRepository.save(outbox);
    }

    @Override
    public List<NotificationOutbox> retryPending(int limit) {
        List<NotificationOutboxEntity> pendingOutboxes = notificationOutboxRepository
                .findTop100ByStatusInOrderByCreatedAtDesc(List.of(NotificationStatus.PENDING, NotificationStatus.FAILED));

        return pendingOutboxes.stream()
                .map(outbox -> NotificationOutbox.builder()
                        .id(outbox.getId())
                        .hospitalId(outbox.getHospital() != null ? outbox.getHospital().getId().toString() : null)
                        .patientId(outbox.getPatient() != null ? outbox.getPatient().getId().toString() : null)
                        .channel(outbox.getChannel())
                        .templateCode(outbox.getTemplateCode())
                        .payload(outbox.getPayload())
                        .status(outbox.getStatus())
                        .sentAt(outbox.getSentAt())
                        .errorMessage(outbox.getErrorMessage())
                        .retryCount(outbox.getRetryCount())
                        .createdAt(outbox.getCreatedAt())
                        .build())
                .limit(limit)
                .toList();
    }

    
}
