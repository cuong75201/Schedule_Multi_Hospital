package com.carepath.controller;

import java.time.LocalDateTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.dto.response.ApiResponse;
import com.carepath.entities.AuditLogEntity;
import com.carepath.entities.NotificationOutboxEntity;
import com.carepath.repository.AuditLogRepository;
import com.carepath.repository.NotificationOutboxRepository;

import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/hospitals/{hospitalId}/admin-activity")
public class HospitalAdminActivityController {
    private final AuditLogRepository auditLogRepository;
    private final NotificationOutboxRepository notificationOutboxRepository;

    @GetMapping("/audit")
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    public ApiResponse<List<AuditEntry>> getAuditLogs(@PathVariable("hospitalId") UUID hospitalId) {
        List<AuditEntry> entries = auditLogRepository.findTop100ByHospital_IdOrderByCreatedAtDesc(hospitalId)
                .stream()
                .map(this::toAuditEntry)
                .toList();
        return ApiResponse.<List<AuditEntry>>builder()
                .message("Nhật ký hoạt động của bệnh viện")
                .result(entries)
                .build();
    }

    @GetMapping("/notifications")
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    public ApiResponse<List<NotificationEntry>> getNotifications(@PathVariable("hospitalId") UUID hospitalId) {
        List<NotificationEntry> entries = notificationOutboxRepository
                .findTop100ByHospital_IdOrderByCreatedAtDesc(hospitalId)
                .stream()
                .map(this::toNotificationEntry)
                .toList();
        return ApiResponse.<List<NotificationEntry>>builder()
                .message("Trạng thái thông báo của bệnh viện")
                .result(entries)
                .build();
    }

    private AuditEntry toAuditEntry(AuditLogEntity entity) {
        return new AuditEntry(
                entity.getId(),
                entity.getActorId(),
                entity.getActorType(),
                entity.getAction(),
                entity.getEntityType(),
                entity.getEntityId(),
                entity.getCreatedAt());
    }

    private NotificationEntry toNotificationEntry(NotificationOutboxEntity entity) {
        return new NotificationEntry(
                entity.getId(),
                entity.getChannel().name(),
                entity.getTemplateCode(),
                entity.getStatus().name(),
                entity.getRetryCount(),
                entity.getCreatedAt(),
                entity.getSentAt());
    }

    public record AuditEntry(
            Long id,
            String actorId,
            String actorType,
            String action,
            String entityType,
            String entityId,
            LocalDateTime createdAt) {
    }

    public record NotificationEntry(
            Long id,
            String channel,
            String templateCode,
            String status,
            int retryCount,
            ZonedDateTime createdAt,
            ZonedDateTime sentAt) {
    }
}
