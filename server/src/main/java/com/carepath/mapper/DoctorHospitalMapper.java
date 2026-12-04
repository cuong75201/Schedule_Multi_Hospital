package com.carepath.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import com.carepath.contracts.IDoctorSchedulingService.DoctorHospital;
import com.carepath.entities.DoctorHospitalEntity;

@Mapper(componentModel = "spring")
public interface DoctorHospitalMapper {
    @Mapping(target = "doctorId", source = "doctor.id")
    @Mapping(target = "hospitalId", source = "hospital.id")
    DoctorHospital toDoctorHospital(DoctorHospitalEntity entity);
}
