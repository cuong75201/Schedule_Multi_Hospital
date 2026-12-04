package com.carepath.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import com.carepath.contracts.IDoctorSchedulingService.DoctorService;
import com.carepath.entities.DoctorServiceEntity;

@Mapper(componentModel = "spring")
public interface DoctorServiceMapper {
    @Mapping(target = "doctorId", source = "doctor.id")
    @Mapping(target = "serviceId", source = "service.id")
    @Mapping(target = "hospitalId", source = "hospital.id")
    DoctorService toDoctorService(DoctorServiceEntity entity);
}
