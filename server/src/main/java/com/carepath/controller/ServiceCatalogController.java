package com.carepath.controller;

import java.util.List;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.ITenantService;
import com.carepath.contracts.ITenantService.Service;
import com.carepath.dto.response.ApiResponse;

import lombok.RequiredArgsConstructor;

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
}
