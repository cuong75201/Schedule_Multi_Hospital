package com.carepath.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.AuditLogEntity;

public interface AuditLogRepository extends JpaRepository<AuditLogEntity, Long> {

}
