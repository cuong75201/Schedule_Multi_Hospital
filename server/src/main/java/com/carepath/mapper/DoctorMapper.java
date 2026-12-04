package com.carepath.mapper;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import com.carepath.contracts.IDoctorSchedulingService.Doctor;
import com.carepath.entities.DoctorEntity;

@Mapper(componentModel = "spring")
public interface DoctorMapper {
    @Mapping(target = "id", source = "id")
    @Mapping(target = "createdAt", source = "createdAt", qualifiedByName = "createdAt")
    Doctor toDoctor(DoctorEntity entity);

    @Named("createdAt")
    default ZonedDateTime mapCreatedAt(LocalDateTime createdAt) {
        return createdAt.atZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    }
}
