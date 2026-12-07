package com.carepath.mapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.LocalDateTime;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;

import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.ServiceEntity;

class HospitalPolicyMapperTest {
    private final HospitalPolicyMapper mapper = Mappers.getMapper(HospitalPolicyMapper.class);
    private final HospitalEntity hospital = HospitalEntity.builder().id(UUID.randomUUID()).build();

    @Test
    void preservesNullServiceIdForDefaultPolicy() {
        var policy = mapper.toHospitalPolicy(policyFor(null));

        assertEquals(hospital.getId(), policy.hospitalId());
        assertNull(policy.serviceId());
    }

    @Test
    void preservesServiceIdForServicePolicy() {
        var service = ServiceEntity.builder().id(UUID.randomUUID()).hospital(hospital).build();

        assertEquals(service.getId(), mapper.toHospitalPolicy(policyFor(service)).serviceId());
    }

    private HospitalPolicyEntity policyFor(ServiceEntity service) {
        return HospitalPolicyEntity.builder().id(UUID.randomUUID()).hospital(hospital).service(service)
                .createdAt(LocalDateTime.of(2026, 12, 7, 8, 0)).build();
    }
}
