package com.carepath.mapper;

import java.util.UUID;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import com.carepath.contracts.ITenantService.Service;
import com.carepath.entities.ServiceEntity;

@Mapper(componentModel = "spring")
public interface ServiceMapper {
    @Mapping(target = "id", source = "id", qualifiedByName = "uuidToString")
    @Mapping(target = "hospitalId", source = "hospital.id", qualifiedByName = "uuidToString")
    @Mapping(target = "departmentId", source = ".", qualifiedByName = "departmentId")
    Service toService(ServiceEntity entity);

    @Named("uuidToString")
    default String uuidToString(UUID id) {
        return id == null ? null : id.toString();
    }

    @Named("departmentId")
    default String departmentId(ServiceEntity entity) {
        return entity.getDepartment() == null ? null : entity.getDepartment().getId().toString();
    }
}
