package com.carepath.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.CheckInEntity;

public interface CheckInRepository extends JpaRepository<CheckInEntity, UUID> {
    boolean existsByAppointment_Id(UUID appointmentId);

    Optional<CheckInEntity> findByAppointment_Id(UUID appointmentId);
}
