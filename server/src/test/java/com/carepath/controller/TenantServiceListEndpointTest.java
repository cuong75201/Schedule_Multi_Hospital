package com.carepath.controller;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.carepath.contracts.ITenantService;
import com.carepath.contracts.ITenantService.Hospital;
import com.carepath.contracts.ITenantService.HospitalDirectoryPage;
import com.carepath.contracts.ITenantService.Service;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.HospitalStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.exception.GlobalExceptionHandler;

class TenantServiceListEndpointTest {
    private static final String PATH = "/api/hospitals/{hospitalId}/services";
    private final UUID hospitalId = UUID.randomUUID();
    private final ITenantService tenantService = mock(ITenantService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(
            new TenantController(tenantService), new ServiceCatalogController(tenantService))
            .setCustomArgumentResolvers(new PageableHandlerMethodArgumentResolver())
            .setControllerAdvice(new GlobalExceptionHandler()).build();

    @Test
    void returnsOneDirectoryPageAndMatchingTotal() throws Exception {
        var hospital = hospital(hospitalId, "Bệnh viện A");
        when(tenantService.searchHospitals("benh vien", HospitalStatus.ACTIVE, PageRequest.of(1, 20, Sort.by("id"))))
                .thenReturn(new HospitalDirectoryPage(List.of(hospital), 21, 2, 1));

        mvc.perform(get("/api/hospitals").param("view", "directory").param("page", "1")
                        .param("q", "benh vien").param("status", "ACTIVE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].name").value("Bệnh viện A"))
                .andExpect(jsonPath("$.result.totalElements").value(21))
                .andExpect(jsonPath("$.result.totalPages").value(2));
    }

    @Test
    void preservesPlainHospitalListForHomePreview() throws Exception {
        when(tenantService.getListHospital(PageRequest.of(0, 3, Sort.by("id"))))
                .thenReturn(List.of(hospital(hospitalId, "Bệnh viện A")));

        mvc.perform(get("/api/hospitals").param("size", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].name").value("Bệnh viện A"));
    }

    @Test
    void returnsServicesForRequestedPageAndSort() throws Exception {
        var service = new Service(UUID.randomUUID().toString(), hospitalId, null, "KHAM-NOI",
                "Khám nội tổng quát", 30, null, true, EntityStatus.ACTIVE, hospital(hospitalId, "Bệnh viện A"));
        when(tenantService.getListService(hospitalId, PageRequest.of(1, 5, Sort.by(Sort.Direction.DESC, "name"))))
                .thenReturn(List.of(service));

        mvc.perform(get(PATH, hospitalId).param("page", "1").param("size", "5").param("sort", "name,desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].code").value("KHAM-NOI"))
                .andExpect(jsonPath("$.result[0].hospital.name").value("Bệnh viện A"));
    }

    @Test
    void usesDefaultPageAndReturns404ForUnknownHospital() throws Exception {
        when(tenantService.getListService(hospitalId, PageRequest.of(0, 20, Sort.by("id"))))
                .thenThrow(new AppException(ErrorCode.NOT_FOUND));

        mvc.perform(get(PATH, hospitalId)).andExpect(status().isNotFound());
    }

    @Test
    void returnsServicesFromMultipleHospitals() throws Exception {
        UUID otherHospitalId = UUID.randomUUID();
        var first = new Service(UUID.randomUUID().toString(), hospitalId, null, "KHAM-NOI",
                "Khám nội tổng quát", 30, null, true, EntityStatus.ACTIVE, hospital(hospitalId, "Bệnh viện A"));
        var second = new Service(UUID.randomUUID().toString(), otherHospitalId, null, "SIEU-AM",
                "Siêu âm tổng quát", 20, null, false, EntityStatus.ACTIVE, hospital(otherHospitalId, "Bệnh viện B"));
        when(tenantService.getAllServices(PageRequest.of(1, 2, Sort.by("name"))))
                .thenReturn(List.of(first, second));

        mvc.perform(get("/api/services").param("page", "1").param("size", "2").param("sort", "name,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.length()").value(2))
                .andExpect(jsonPath("$.result[0].hospitalId").value(hospitalId.toString()))
                .andExpect(jsonPath("$.result[1].hospitalId").value(otherHospitalId.toString()))
                .andExpect(jsonPath("$.result[0].hospital.name").value("Bệnh viện A"))
                .andExpect(jsonPath("$.result[1].hospital.id").value(otherHospitalId.toString()))
                .andExpect(jsonPath("$.result[1].hospital.name").value("Bệnh viện B"));
    }

    @Test
    void usesDefaultPaginationForAllServices() throws Exception {
        when(tenantService.getAllServices(PageRequest.of(0, 20, Sort.by("id"))))
                .thenReturn(List.of());

        mvc.perform(get("/api/services"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").isEmpty());
    }

    private static Hospital hospital(UUID id, String name) {
        return new Hospital(id.toString(), "DEMO", name, null, null, "Asia/Ho_Chi_Minh",
                HospitalStatus.ACTIVE, null, null);
    }
}
