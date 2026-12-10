package com.carepath.service;

import java.util.Map;
import java.util.UUID;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Service;

import com.carepath.entities.AuditLogEntity;
import com.carepath.repository.AuditLogRepository;
import com.carepath.repository.HospitalRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class AdminAuditLogger {
    private final AuditLogRepository auditLogRepository;
    private final HospitalRepository hospitalRepository;

    public void log(
            UUID hospitalId,
            String action,
            String entityType,
            String entityId,
            Map<String, Object> oldValue,
            Map<String, Object> newValue) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String actorId = "SYSTEM";
        String actorType = "SYSTEM";
        if (authentication instanceof JwtAuthenticationToken token && token.isAuthenticated()) {
            actorId = token.getToken().getSubject();
            actorType = "SUPERADMIN".equals(token.getToken().getClaimAsString("accountType"))
                    ? "PLATFORM_ADMIN"
                    : "STAFF";
        }

        auditLogRepository.save(AuditLogEntity.builder()
                .hospital(hospitalRepository.getReferenceById(hospitalId))
                .actorId(actorId)
                .actorType(actorType)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .oldValue(oldValue)
                .newValue(newValue)
                .build());
    }
}
