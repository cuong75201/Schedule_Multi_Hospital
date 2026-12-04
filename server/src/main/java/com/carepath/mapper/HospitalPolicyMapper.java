package com.carepath.mapper;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.UUID;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import com.carepath.contracts.ITenantService.HospitalPolicy;
import com.carepath.entities.HospitalPolicyEntity;

@Mapper(componentModel = "spring")
public interface HospitalPolicyMapper {
    @Mapping(target = "id", source = "id", qualifiedByName = "uuidToString")
    @Mapping(target = "hospitalId", source = "hospital.id", qualifiedByName = "uuidToString")
    @Mapping(target = "serviceId", source = ".", qualifiedByName = "serviceId")
    @Mapping(target = "createdAt", source = ".", qualifiedByName = "createdAt")
    HospitalPolicy toHospitalPolicy(HospitalPolicyEntity entity);

    @Named("uuidToString")
    default String uuidToString(UUID id) {
        return id == null ? null : id.toString();
    }

    @Named("serviceId")
    default String serviceId(HospitalPolicyEntity entity) {
        return entity.getService() == null ? null : entity.getService().getId().toString();
    }

    @Named("createdAt")
    default ZonedDateTime createdAt(HospitalPolicyEntity entity) {
        return entity.getCreatedAt().atZone(ZoneId.of(entity.getHospital().getTimezone()));
    }
}
