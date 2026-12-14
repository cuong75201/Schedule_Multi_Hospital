package com.carepath.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.CapacityCounterEntity;

public interface CapacityCounterRepository extends JpaRepository<CapacityCounterEntity, UUID> {
    List<CapacityCounterEntity> findAllByWindowIdIn(List<UUID> windowIds);
}
