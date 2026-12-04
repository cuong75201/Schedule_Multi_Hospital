package com.carepath.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.ReceptionWindowEntity;

public interface ReceptionWindowRepository extends JpaRepository<ReceptionWindowEntity, UUID> {
}
