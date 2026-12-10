package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.carepath.entities.HospitalEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.mapper.DepartmentMapper;
import com.carepath.mapper.HospitalMapper;
import com.carepath.mapper.HospitalPolicyMapper;
import com.carepath.mapper.ServiceMapper;
import com.carepath.repository.DepartmentRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.ServiceRepository;

class TenantServiceManagementTest {
    @Test
    void createsServiceWithoutDepartment() {
        HospitalRepository hospitals = mock(HospitalRepository.class);
        DepartmentRepository departments = mock(DepartmentRepository.class);
        ServiceRepository services = mock(ServiceRepository.class);
        TenantService tenantService = new TenantService(
                hospitals,
                departments,
                services,
                mock(HospitalPolicyRepository.class),
                mock(HospitalMapper.class),
                mock(DepartmentMapper.class),
                mock(ServiceMapper.class),
                mock(HospitalPolicyMapper.class),
                mock(AdminAuditLogger.class));
        UUID hospitalId = UUID.randomUUID();
        HospitalEntity hospital = HospitalEntity.builder().id(hospitalId).build();
        when(hospitals.findById(hospitalId)).thenReturn(Optional.of(hospital));
        when(services.save(any(ServiceEntity.class))).thenAnswer(invocation -> {
            ServiceEntity service = invocation.getArgument(0);
            service.setId(UUID.randomUUID());
            return service;
        });

        tenantService.createService(hospitalId, null, "GENERAL", "Dịch vụ chung", null, null, false);

        ArgumentCaptor<ServiceEntity> serviceCaptor = ArgumentCaptor.forClass(ServiceEntity.class);
        verify(services).save(serviceCaptor.capture());
        assertNull(serviceCaptor.getValue().getDepartment());
        verifyNoInteractions(departments);
    }
}
