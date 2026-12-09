package com.carepath.repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.QueueEntryEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.entities.enums.QueueStatus;

public interface QueueEntryRepository extends JpaRepository<QueueEntryEntity, UUID> {
    interface QueueEntryScope {
        UUID getHospitalId();
        UUID getAppointmentId();
    }

    @Query("""
            select q.hospital.id as hospitalId, q.appointment.id as appointmentId
            from QueueEntryEntity q where q.id = :id
            """)
    Optional<QueueEntryScope> findScopeById(@Param("id") UUID id);

    Optional<QueueEntryEntity> findByAppointment_Id(UUID appointmentId);

    List<QueueEntryEntity> findAllByAppointment_IdIn(Collection<UUID> appointmentIds);

    List<QueueEntryEntity> findAllByHospital_IdAndQueueDateAndStatus(
            UUID hospitalId, LocalDate queueDate, QueueStatus status);

    List<QueueEntryEntity> findAllByHospital_IdAndQueueDateAndQueuePosition(
            UUID hospitalId, LocalDate queueDate, int queuePosition);

    Optional<QueueEntryEntity> findFirstByHospital_IdAndQueueDateAndStatusAndAppointment_StatusAndQueuePositionIsNotNullOrderByQueuePositionAscIdAsc(
            UUID hospitalId, LocalDate queueDate, QueueStatus status, AppointmentStatus appointmentStatus);

    @Query("""
            select coalesce(max(q.queuePosition), 0) from QueueEntryEntity q
            where q.hospital.id = :hospitalId and q.queueDate = :queueDate
            """)
    int findLastPosition(@Param("hospitalId") UUID hospitalId, @Param("queueDate") LocalDate queueDate);
}
