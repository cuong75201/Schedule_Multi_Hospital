package com.carepath.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.DoctorHospitalEntity;
import com.carepath.entities.DoctorHospitalId;

public interface DoctorHospitalRepository extends JpaRepository<DoctorHospitalEntity, DoctorHospitalId> {

}
