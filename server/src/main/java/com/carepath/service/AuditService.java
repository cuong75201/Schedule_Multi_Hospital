package com.carepath.service;

import java.util.Map;

import org.springframework.stereotype.Service;

import com.carepath.contracts.IAuditService;
import com.carepath.entities.AuditLogEntity;
import com.carepath.repository.AuditLogRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor 
public class AuditService implements IAuditService {

    private final AuditLogRepository auditLogRepository;

    @Override
    public AuditLog log(Long hospitalId, String actorId, String actorType, String action, String entityType,
            String entityId, Map<String, Object> oldValue, Map<String, Object> newValue) {
        AuditLogEntity auditLogEntity = AuditLogEntity.builder()
                .id(hospitalId)
                .actorId(actorId)
                .actorType(actorType)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .oldValue(oldValue)
                .newValue(newValue)
                .build();
        
        AuditLogEntity savedEntity = auditLogRepository.save(auditLogEntity);

        return new AuditLog(
                savedEntity.getId(),
                savedEntity.getHospital() != null ? savedEntity.getHospital().getId().toString() : null,
                savedEntity.getActorId(),
                savedEntity.getActorType(),
                savedEntity.getAction(),
                savedEntity.getEntityType(),
                savedEntity.getEntityId(),
                savedEntity.getOldValue(),
                savedEntity.getNewValue(),
                savedEntity.getCreatedAt().atZone(java.time.ZoneId.systemDefault())
        );
    }
    
}
