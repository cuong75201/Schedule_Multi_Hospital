package com.carepath.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.DoctorEntity;

public interface DoctorRepository extends JpaRepository<DoctorEntity, UUID> {

}
