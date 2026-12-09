package com.carepath.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.enums.AppointmentStatus;

import jakarta.persistence.LockModeType;

public interface AppointmentRepository extends JpaRepository<AppointmentEntity, UUID> {
    boolean existsByIdAndHospital_Id(UUID appointmentId, UUID hospitalId);

    boolean existsByPatient_IdAndWindow_IdAndStatusIn(
            UUID patientId, UUID windowId, List<AppointmentStatus> statuses);

    List<AppointmentEntity> findAllByPatient_IdOrderByBookedAtDescIdDesc(UUID patientId);

    @EntityGraph(attributePaths = { "patient", "service", "service.department", "doctor", "window", "hospital" })
    List<AppointmentEntity> findAllByHospital_IdOrderByWindow_WindowDateDescWindow_StartTimeAscBookedAtAsc(UUID hospitalId);

    @EntityGraph(attributePaths = { "hospital", "service", "window" })
    List<AppointmentEntity> findAllByStatusAndCheckedInAtIsNull(AppointmentStatus status);

    Optional<AppointmentEntity> findOneByIdAndPatient_Id(UUID appointmentId, UUID patientId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from AppointmentEntity a where a.id = :id")
    Optional<AppointmentEntity> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from AppointmentEntity a where a.id = :id and a.hospital.id = :hospitalId")
    Optional<AppointmentEntity> findByIdAndHospitalIdForUpdate(@Param("id") UUID id,
            @Param("hospitalId") UUID hospitalId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<AppointmentEntity> findByIdAndPatient_Id(UUID appointmentId, UUID patientId);
}
