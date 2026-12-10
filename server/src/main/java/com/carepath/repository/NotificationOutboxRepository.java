package com.carepath.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.NotificationOutboxEntity;

public interface NotificationOutboxRepository extends JpaRepository<NotificationOutboxEntity, Long> {
    List<NotificationOutboxEntity> findTop100ByHospital_IdOrderByCreatedAtDesc(UUID hospitalId);
}
