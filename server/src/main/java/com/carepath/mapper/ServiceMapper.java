package com.carepath.mapper;

import java.util.UUID;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import com.carepath.contracts.ITenantService.Service;
import com.carepath.entities.ServiceEntity;

@Mapper(componentModel = "spring", uses = HospitalMapper.class)
public interface ServiceMapper {
    @Mapping(target = "id", source = "id", qualifiedByName = "serviceIdToString")
    @Mapping(target = "hospitalId", source = "hospital.id")
    @Mapping(target = "hospital", source = "hospital")
    @Mapping(target = "departmentId", source = "department.id")
    Service toService(ServiceEntity entity);

    @Named("serviceIdToString")
    default String serviceIdToString(UUID id) {
        return id == null ? null : id.toString();
    }
}
