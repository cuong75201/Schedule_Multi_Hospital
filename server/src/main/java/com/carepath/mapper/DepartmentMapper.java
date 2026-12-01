package com.carepath.mapper;

import java.util.UUID;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import com.carepath.contracts.ITenantService.Department;
import com.carepath.entities.DepartmentEntity;

@Mapper(componentModel = "spring")
public interface DepartmentMapper {
    @Mapping(target = "id", source = "id", qualifiedByName = "uuidToString")
    @Mapping(target = "hospitalId", source = "hospital.id", qualifiedByName = "uuidToString")
    Department toDepartment(DepartmentEntity entity);

    @Named("uuidToString")
    default String uuidToString(UUID id) {
        return id == null ? null : id.toString();
    }
}
