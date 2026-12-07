package com.carepath.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.AppointmentStatusHistoryEntity;

public interface AppointmentStatusHistoryRepository extends JpaRepository<AppointmentStatusHistoryEntity, Long> {
    List<AppointmentStatusHistoryEntity> findAllByAppointment_IdAndAppointment_Hospital_IdOrderByChangedAtAscIdAsc(
            UUID appointmentId, UUID hospitalId);
}
