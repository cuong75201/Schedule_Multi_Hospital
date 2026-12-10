package com.carepath.repository;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.carepath.entities.PaymentEntity;
import com.carepath.entities.enums.PaymentChannel;
import com.carepath.entities.enums.PaymentStatus;

import jakarta.persistence.LockModeType;

public interface PaymentRepository extends JpaRepository<PaymentEntity, UUID>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<PaymentEntity> {
    @Query("select coalesce(sum(p.amount), 0) from PaymentEntity p where p.hospital.id = :hospitalId and p.channel = :channel and p.status = com.carepath.entities.enums.PaymentStatus.SUCCESS and p.paidAt >= :from and p.paidAt < :to")
    BigDecimal sumSuccessByHospitalChannelBetween(@Param("hospitalId") UUID hospitalId, @Param("channel") PaymentChannel channel,
            @Param("from") java.time.LocalDateTime from, @Param("to") java.time.LocalDateTime to);

    Optional<PaymentEntity> findFirstByAppointment_IdOrderByCreatedAtDesc(UUID appointmentId);

    boolean existsByAppointment_IdAndStatusIn(UUID appointmentId, java.util.Collection<PaymentStatus> statuses);

    Optional<PaymentEntity> findFirstByAppointment_IdAndChannelAndStatusOrderByCreatedAtDesc(UUID appointmentId,
            PaymentChannel channel, PaymentStatus status);

    java.util.List<PaymentEntity> findAllByAppointment_IdInOrderByCreatedAtDesc(java.util.Collection<UUID> appointmentIds);

    Optional<PaymentEntity> findByGatewayTxnId(String gatewayTxnId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PaymentEntity p where p.id = :id")
    Optional<PaymentEntity> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PaymentEntity p where p.gatewayTxnId = :txn")
    Optional<PaymentEntity> findByGatewayTxnIdForUpdate(@Param("txn") String txn);

    /** Khóa các payment của lịch hẹn theo trạng thái (dùng khi hoàn tiền / hủy / chuyển lịch). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PaymentEntity p where p.appointment.id = :appointmentId and p.status in :statuses")
    java.util.List<PaymentEntity> findByAppointmentAndStatusesForUpdate(@Param("appointmentId") UUID appointmentId,
            @Param("statuses") java.util.Collection<PaymentStatus> statuses);

    @Query("select coalesce(sum(p.amount), 0) from PaymentEntity p where p.channel = :channel and p.status = com.carepath.entities.enums.PaymentStatus.SUCCESS")
    BigDecimal sumSuccessByChannel(@Param("channel") PaymentChannel channel);
}
