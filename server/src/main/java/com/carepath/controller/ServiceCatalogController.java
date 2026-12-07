package com.carepath.controller;

import java.util.List;
import java.util.UUID;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.ITenantService;
import com.carepath.contracts.ITenantService.Service;
import com.carepath.contracts.ITenantService.ServiceDirectoryPage;
import com.carepath.dto.response.ApiResponse;

import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;

@Validated
@RestController
@RequestMapping("/api/services")
@RequiredArgsConstructor
public class ServiceCatalogController {
    private final ITenantService tenantService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<Service>>> getAllServices(
            @ParameterObject @PageableDefault(size = 20, sort = "id") Pageable pageable) {
        ApiResponse<List<Service>> body = ApiResponse.<List<Service>>builder()
                .status_code(HttpStatus.OK.value())
                .message("Danh sách dịch vụ của tất cả bệnh viện")
                .result(tenantService.getAllServices(pageable))
                .build();

        return ResponseEntity.ok(body);
    }

    @GetMapping("/by-hospital/{hospitalId}")
    public ResponseEntity<ApiResponse<ServiceDirectoryPage>> getServicesByHospital(
            @PathVariable("hospitalId") UUID hospitalId,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page) {
        var result = tenantService.getServicesByHospital(hospitalId, PageRequest.of(page, 20, Sort.by("id")));
        return ResponseEntity.ok(ApiResponse.<ServiceDirectoryPage>builder()
                .status_code(HttpStatus.OK.value())
                .message("Danh sách dịch vụ theo bệnh viện")
                .result(result)
                .build());
    }

    @GetMapping("/by-department/{departmentCode}")
    public ResponseEntity<ApiResponse<ServiceDirectoryPage>> getServicesByDepartment(
            @PathVariable("departmentCode") String departmentCode,
            @RequestParam(required = false) UUID hospitalId,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page) {
        var result = tenantService.getServicesByDepartment(departmentCode, hospitalId, PageRequest.of(page, 20, Sort.by("id")));
        return ResponseEntity.ok(ApiResponse.<ServiceDirectoryPage>builder()
                .status_code(HttpStatus.OK.value())
                .message("Danh sách dịch vụ theo chuyên khoa")
                .result(result)
                .build());
    }

    @GetMapping("/search")
    public ResponseEntity<ApiResponse<ServiceDirectoryPage>> searchServices(
            @RequestParam(required = false) @Size(max = 120) String q,
            @RequestParam(required = false) UUID hospitalId,
            @RequestParam(required = false) @Size(max = 255) String departmentCode,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page) {
        var result = tenantService.searchServices(q, hospitalId, departmentCode, PageRequest.of(page, 20, Sort.by("id")));
        return ResponseEntity.ok(ApiResponse.<ServiceDirectoryPage>builder()
                .status_code(HttpStatus.OK.value())
                .message("Tìm kiếm dịch vụ thành công")
                .result(result)
                .build());
    }
}
