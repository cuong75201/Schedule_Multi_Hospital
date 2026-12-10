package com.carepath.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.DoctorScheduleEntity;
import com.carepath.entities.enums.ScheduleStatus;
import com.carepath.entities.enums.Shift;

public interface DoctorScheduleRepository extends JpaRepository<DoctorScheduleEntity, UUID> {
    boolean existsByDoctor_IdAndHospital_IdAndScheduleDateAndShift(UUID doctorId, UUID hospitalId, LocalDate scheduleDate, Shift shift);
    boolean existsByDoctor_IdAndHospital_IdAndStatus(UUID doctorId, UUID hospitalId, ScheduleStatus status);
    Optional<DoctorScheduleEntity> findByIdAndHospital_Id(UUID id, UUID hospitalId);
    List<DoctorScheduleEntity> findAllByDoctor_IdAndHospital_IdAndScheduleDate(UUID doctorId, UUID hospitalId, LocalDate scheduleDate);
    List<DoctorScheduleEntity> findAllByHospital_IdAndScheduleDate(UUID hospitalId, LocalDate scheduleDate);
}
