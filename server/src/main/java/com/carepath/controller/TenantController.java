package com.carepath.controller;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.ITenantService;
import com.carepath.contracts.ITenantService.*;
import com.carepath.dto.response.ApiResponse;
import com.carepath.entities.enums.HospitalStatus;

import jakarta.annotation.Nullable;

@RestController 
@RequestMapping ("/api/hospitals")
public class TenantController {
    private final ITenantService tenantService;

    public TenantController(ITenantService tenantService) {
        this.tenantService = tenantService;
    }

    record HospitalRequest (String code, String name, String address, String phone, @Nullable String timezone) {}
    record HospitalUpdateRequest (@Nullable String name, @Nullable String address, @Nullable String phone, @Nullable String timezone, @Nullable HospitalStatus status) {}
    record DepartmentRequest(String code, String name) {}
    record ServiceRequest(String departmentId, String code, String name, @Nullable Integer durationMin, @Nullable BigDecimal price, boolean requiresDoctorSelection) {}
    record DoctorSelectionRequest(boolean requiresDoctorSelection) {}
    record HospitalPolicyRequest(
            @Nullable String serviceId,
            int bookingAdvanceDays,
            boolean allowOverbooking,
            BigDecimal overbookingLimitPct,
            boolean preventDuplicateBooking,
            int checkinEarlyMin,
            int checkinLateMin,
            int cancelCutoffMin,
            boolean allowSelfCancelAfterCutoff,
            int noShowAfterMin) {}
    
    @PostMapping
    public ResponseEntity<ApiResponse<Hospital>> createHospital(@RequestBody HospitalRequest request) {
        Hospital hospital = tenantService.createHospital(
                request.code(),
                request.name(),
                request.address(),
                request.phone(),
                request.timezone());

        ApiResponse<Hospital> body = ApiResponse.<Hospital>builder()
                .status_code(HttpStatus.CREATED.value())
                .message("Tạo bệnh viện thành công")
                .result(hospital)
                .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @GetMapping ("/{id}")
    public ResponseEntity<ApiResponse<Hospital>> getHospitalScope(@PathVariable("id") String hospitalId) {
        Hospital hospital = tenantService.getHospitalScope(hospitalId);

        ApiResponse<Hospital> body = ApiResponse.<Hospital>builder()
            .status_code(HttpStatus.OK.value())
            .message("Bệnh viện được tìm thấy")
            .result(hospital)
            .build();

        return  ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PatchMapping ("/{id}")
    public ResponseEntity<ApiResponse<Hospital>> updateHospital(@PathVariable("id") String hospitalId, @RequestBody HospitalUpdateRequest request) {
        Hospital hospital = tenantService.updateHospital(
            hospitalId,
            request.name(),
            request.address(),
            request.phone(),
            request.timezone(),
            request.status()
        );

        ApiResponse<Hospital> body = ApiResponse.<Hospital>builder()
            .status_code(HttpStatus.OK.value())
            .message("Cập nhật bệnh viện thành công")
            .result(hospital)
            .build();
        
        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PostMapping ("/{id}/departments")
    public ResponseEntity<ApiResponse<Department>> createDepartment(@PathVariable("id") String hospitalId, @RequestBody DepartmentRequest rq) {
        Department department = tenantService.createDepartment(hospitalId, rq.code(), rq.name);

        ApiResponse<Department> body = ApiResponse.<Department>builder()
            .status_code(HttpStatus.CREATED.value())
            .message("Tạo khoa mới thành công")
            .result(department)
            .build();

        return  ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @GetMapping ("/{id}/departments")
    public ResponseEntity<ApiResponse<List<Department>>> getAllDeparments(@PathVariable("id") String hospitalId) {
        List<Department> departments = tenantService.getAllDepartments(hospitalId);

        ApiResponse<List<Department>> body = ApiResponse.<List<Department>>builder()
            .status_code(HttpStatus.OK.value())
            .message("Danh sách khoa của bệnh viện")
            .result(departments)
            .build();
        
        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PostMapping ("{id}/services")
    public ResponseEntity<ApiResponse<Service>> createService(@PathVariable("id") String hospitalId, @RequestBody ServiceRequest rq ) {
        Service service = tenantService.createService(
            hospitalId, 
            rq.departmentId(),
            rq.code(),
            rq.name(),
            rq.durationMin(),
            rq.price(),
            rq.requiresDoctorSelection()
        );

        ApiResponse<Service> body = ApiResponse.<Service>builder()
            .status_code(HttpStatus.CREATED.value())
            .message("Tạo dịch vụ mới thành công")
            .result(service)
            .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PatchMapping ("/{hospitalId}/services/{serviceId}/doctor-selection")
    public ResponseEntity<ApiResponse<Service>> setServiceDoctorSelection(
            @PathVariable("hospitalId") String hospitalId,
            @PathVariable("serviceId") String serviceId,
            @RequestBody DoctorSelectionRequest request) {
        Service service = tenantService.setServiceDoctorSelection(
            hospitalId,
            serviceId,
            request.requiresDoctorSelection()
        );

        ApiResponse<Service> body = ApiResponse.<Service>builder()
            .status_code(HttpStatus.OK.value())
            .message("Cập nhật cấu hình chọn bác sĩ thành công")
            .result(service)
            .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PutMapping ("/{hospitalId}/policies")
    public ResponseEntity<ApiResponse<HospitalPolicy>> upsertHospitalPolicy(
            @PathVariable("hospitalId") String hospitalId,
            @RequestBody HospitalPolicyRequest request) {
        HospitalPolicy policy = tenantService.upsertHospitalPolicy(
            hospitalId,
            request.serviceId(),
            request.bookingAdvanceDays(),
            request.allowOverbooking(),
            request.overbookingLimitPct(),
            request.preventDuplicateBooking(),
            request.checkinEarlyMin(),
            request.checkinLateMin(),
            request.cancelCutoffMin(),
            request.allowSelfCancelAfterCutoff(),
            request.noShowAfterMin()
        );

        ApiResponse<HospitalPolicy> body = ApiResponse.<HospitalPolicy>builder()
            .status_code(HttpStatus.OK.value())
            .message("Lưu chính sách bệnh viện thành công")
            .result(policy)
            .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PutMapping ("/{hospitalId}/services/{serviceId}/policy")
    public ResponseEntity<ApiResponse<HospitalPolicy>> upsertServicePolicy(
            @PathVariable("hospitalId") String hospitalId,
            @PathVariable("serviceId") String serviceId,
            @RequestBody HospitalPolicyRequest request) {
        HospitalPolicy policy = tenantService.upsertHospitalPolicy(
            hospitalId,
            serviceId,
            request.bookingAdvanceDays(),
            request.allowOverbooking(),
            request.overbookingLimitPct(),
            request.preventDuplicateBooking(),
            request.checkinEarlyMin(),
            request.checkinLateMin(),
            request.cancelCutoffMin(),
            request.allowSelfCancelAfterCutoff(),
            request.noShowAfterMin()
        );

        ApiResponse<HospitalPolicy> body = ApiResponse.<HospitalPolicy>builder()
            .status_code(HttpStatus.OK.value())
            .message("Lưu chính sách dịch vụ thành công")
            .result(policy)
            .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @GetMapping ("/{hospitalId}/policies/effective")
    public ResponseEntity<ApiResponse<HospitalPolicy>> resolvePolicy(
            @PathVariable("hospitalId") String hospitalId,
            @RequestParam(value = "serviceId", required = false) String serviceId) {
        HospitalPolicy policy = tenantService.resolvePolicy(hospitalId, serviceId);

        ApiResponse<HospitalPolicy> body = ApiResponse.<HospitalPolicy>builder()
            .status_code(HttpStatus.OK.value())
            .message("Chính sách đang áp dụng của bệnh viện")
            .result(policy)
            .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }
}
