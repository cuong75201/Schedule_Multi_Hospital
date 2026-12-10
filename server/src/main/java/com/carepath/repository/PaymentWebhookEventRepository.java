package com.carepath.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.PaymentWebhookEventEntity;

public interface PaymentWebhookEventRepository extends JpaRepository<PaymentWebhookEventEntity, UUID> {
    boolean existsByProviderAndEventId(String provider, String eventId);
}
