package com.carepath.mapper;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.UUID;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import com.carepath.contracts.ITenantService.Hospital;
import com.carepath.entities.HospitalEntity;

@Mapper(componentModel = "spring")
public interface HospitalMapper {
    @Mapping(target = "id", source = "id", qualifiedByName = "uuidToString")
    @Mapping(target = "createdAt", source = ".", qualifiedByName = "createdAt")
    @Mapping(target = "updatedAt", source = ".", qualifiedByName = "updatedAt")
    Hospital toHospital(HospitalEntity entity);

    @Named("uuidToString")
    default String uuidToString(UUID id) {
        return id == null ? null : id.toString();
    }

    @Named("createdAt")
    default ZonedDateTime createdAt(HospitalEntity entity) {
        return entity.getCreatedAt().atZone(ZoneId.of(entity.getTimezone()));
    }

    @Named("updatedAt")
    default ZonedDateTime updatedAt(HospitalEntity entity) {
        return entity.getUpdatedAt().atZone(ZoneId.of(entity.getTimezone()));
    }
}
