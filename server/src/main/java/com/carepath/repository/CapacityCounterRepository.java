package com.carepath.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.CapacityCounterEntity;

public interface CapacityCounterRepository extends JpaRepository<CapacityCounterEntity, UUID> {
}
