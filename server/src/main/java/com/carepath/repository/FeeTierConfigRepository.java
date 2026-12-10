package com.carepath.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.FeeTierConfigEntity;
import com.carepath.entities.enums.EntityStatus;

public interface FeeTierConfigRepository extends JpaRepository<FeeTierConfigEntity, UUID> {
    List<FeeTierConfigEntity> findAllByStatusOrderByMinRevenueAsc(EntityStatus status);

    List<FeeTierConfigEntity> findAllByOrderByEffectiveFromDescMinRevenueAsc();
}
