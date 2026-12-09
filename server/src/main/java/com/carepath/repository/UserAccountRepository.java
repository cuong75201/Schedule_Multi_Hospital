package com.carepath.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.carepath.entities.UserAccountEntity;

import jakarta.persistence.LockModeType;

@Repository 
public interface UserAccountRepository extends JpaRepository<UserAccountEntity, UUID>{
    Optional<UserAccountEntity> findByUsername(String username);

    Optional<UserAccountEntity> findByPatient_EmailIgnoreCase(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from UserAccountEntity a where a.id = :id")
    Optional<UserAccountEntity> findByIdForUpdate(@Param("id") UUID id);


    
}
