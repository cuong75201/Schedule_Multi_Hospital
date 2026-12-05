package com.carepath.mapper;

import java.time.ZoneId;
import java.time.ZonedDateTime;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import com.carepath.contracts.IDoctorSchedulingService.DoctorSchedule;
import com.carepath.entities.DoctorScheduleEntity;

@Mapper(componentModel = "spring")
public interface DoctorScheduleMapper {
    @Mapping(target = "id", source = "id")
    @Mapping(target = "doctorId", source = "doctor.id")
    @Mapping(target = "hospitalId", source = "hospital.id")
    @Mapping(target = "departmentId", source = "department.id")
    @Mapping(target = "scheduleDate", source = ".", qualifiedByName = "scheduleDate")
    @Mapping(target = "startTime", source = ".", qualifiedByName = "startTime")
    @Mapping(target = "endTime", source = ".", qualifiedByName = "endTime")
    DoctorSchedule toDoctorSchedule(DoctorScheduleEntity entity);

    @Named("scheduleDate")
    default ZonedDateTime mapScheduleDate(DoctorScheduleEntity entity) {
        return entity.getScheduleDate().atStartOfDay(ZoneId.of(entity.getHospital().getTimezone()));
    }

    @Named("startTime")
    default ZonedDateTime mapStartTime(DoctorScheduleEntity entity) {
        return entity.getScheduleDate().atTime(entity.getStartTime())
                .atZone(ZoneId.of(entity.getHospital().getTimezone()));
    }

    @Named("endTime")
    default ZonedDateTime mapEndTime(DoctorScheduleEntity entity) {
        return entity.getScheduleDate().atTime(entity.getEndTime())
                .atZone(ZoneId.of(entity.getHospital().getTimezone()));
    }
}
