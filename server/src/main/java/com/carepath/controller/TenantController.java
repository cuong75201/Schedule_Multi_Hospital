package com.carepath.controller;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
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
import com.carepath.validation.ValidTimeZone;

import jakarta.annotation.Nullable;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

@Validated
@RestController 
@RequestMapping ("/api/hospitals")
public class TenantController {
    private final ITenantService tenantService;

    public TenantController(ITenantService tenantService) {
        this.tenantService = tenantService;
    }

    record HospitalRequest (
        @NotBlank(message = "Mã bệnh viện không được để trống")
        @Size (max = 255, message = "Mã bệnh viện tối đa 255 ký tự")
        String code, 

        @NotBlank(message = "Tên bệnh viện không được để trống") 
        @Size (max = 255, message = "Tên bệnh viện tối đa 255 ký tự")
        String name, 

        @Nullable 
        @Size (max = 500, message = "Địa chi bệnh viện tối đa 500 ký tự")  
        String address, 

        @Nullable 
        @Size (max = 20, message = "Số điện thoại bệnh viện tối đa 20 ký tự")
        @Pattern(regexp = "(?:0|\\+84)[1-9][0-9]{8,9}", message = "Số điện thoại không hợp lệ")
        String phone, 
        
        @Nullable
        @ValidTimeZone(message = "Múi giờ không hợp lệ")
        String timezone
    ) {}
    record HospitalUpdateRequest (
        @Nullable
        @Size(max = 255, message = "Tên bệnh viện tối đa 255 ký tự")
        String name,

        @Nullable
        @Size(max = 500, message = "Địa chỉ bệnh viện tối đa 500 ký tự")
        String address,

        @Nullable
        @Size(max = 20, message = "Số điện thoại bệnh viện tối đa 20 ký tự")
        @Pattern(regexp = "(?:0|\\+84)[1-9][0-9]{8,9}", message = "Số điện thoại không hợp lệ")
        String phone,

        @Nullable
        @ValidTimeZone(message = "Múi giờ không hợp lệ")
        String timezone,

        @Nullable
        HospitalStatus status
    ) {}
    record DepartmentRequest(
        @NotBlank(message = "Mã khoa không được để trống")
        @Size(max = 255, message = "Mã khoa tối đa 255 ký tự")
        String code,

        @NotBlank(message = "Tên khoa không được để trống")
        @Size(max = 255, message = "Tên khoa tối đa 255 ký tự")
        String name
    ) {}
    record ServiceUpdateRequest(
        UUID departmentId,

        @NotBlank(message = "Mã dịch vụ không được để trống")
        @Size(max = 255, message = "Mã dịch vụ tối đa 255 ký tự")
        String code,

        @NotBlank(message = "Tên dịch vụ không được để trống")
        @Size(max = 255, message = "Tên dịch vụ tối đa 255 ký tự")
        String name,

        @Nullable
        @Positive(message = "Thời lượng phải lớn hơn 0")
        Integer durationMin,

        @Nullable
        @PositiveOrZero(message = "Giá không được âm")
        @Digits(integer = 12, fraction = 0, message = "Giá phải là số nguyên tối đa 12 chữ số")
        BigDecimal price,

        @NotNull(message = "Vui lòng chọn cấu hình chọn bác sĩ")
        Boolean requiresDoctorSelection
    ) {}
    record ServiceRequest(
        UUID departmentId,

        @NotBlank(message = "Mã dịch vụ không được để trống")
        @Size(max = 255, message = "Mã dịch vụ tối đa 255 ký tự")
        String code,

        @NotBlank(message = "Tên dịch vụ không được để trống")
        @Size(max = 255, message = "Tên dịch vụ tối đa 255 ký tự")
        String name,

        @Nullable
        @Positive(message = "Thời lượng phải lớn hơn 0")
        Integer durationMin,

        @Nullable
        @PositiveOrZero(message = "Giá không được âm")
        @Digits(integer = 12, fraction = 0, message = "Giá phải là số nguyên tối đa 12 chữ số")
        BigDecimal price,

        // Default false trong ServiceEntity
        @Nullable
        boolean requiresDoctorSelection
    ) {}
    record DoctorSelectionRequest(
        @NotNull(message = "Vui lòng chọn cấu hình chọn bác sĩ")
        Boolean requiresDoctorSelection
    ) {}
    record HospitalPolicyRequest(
            UUID serviceId,

            @PositiveOrZero(message = "Số ngày đặt lịch trước không được âm")
            int bookingAdvanceDays,

            boolean allowOverbooking,

            @DecimalMin(value = "0.0", message = "Tỷ lệ đặt vượt sức chứa không được âm")
            @DecimalMax(value = "100.0", message = "Tỷ lệ đặt vượt sức chứa tối đa 100%")
            @Digits(integer = 3, fraction = 2, message = "Tỷ lệ đặt vượt sức chứa tối đa 3 chữ số nguyên và 2 chữ số thập phân")
            BigDecimal overbookingLimitPct,

            boolean preventDuplicateBooking,

            @PositiveOrZero(message = "Thời gian check-in sớm không được âm")
            int checkinEarlyMin,

            @PositiveOrZero(message = "Thời gian check-in trễ không được âm")
            int checkinLateMin,

            @PositiveOrZero(message = "Thời gian hủy trước giờ hẹn không được âm")
            int cancelCutoffMin,

            boolean allowSelfCancelAfterCutoff,

            @PositiveOrZero(message = "Thời gian xác định vắng mặt không được âm")
            int noShowAfterMin) {}

    @GetMapping
    public ResponseEntity<ApiResponse<List<Hospital>>> getListHospital(
            @ParameterObject @PageableDefault(size = 20, sort = "id") Pageable pageable) {
        ApiResponse<List<Hospital>> body = ApiResponse.<List<Hospital>>builder()
                .status_code(HttpStatus.OK.value())
                .message("Lấy danh sách bệnh viện thành công")
                .result(tenantService.getListHospital(pageable))
                .build();

        return ResponseEntity.ok(body);
    }

    @GetMapping(params = "view=directory")
    public ApiResponse<HospitalDirectoryPage> getHospitalDirectory(
            @RequestParam(defaultValue = "0") @PositiveOrZero int page,
            @RequestParam(required = false) @Size(max = 120) String q,
            @RequestParam(required = false) HospitalStatus status) {
        var result = tenantService.searchHospitals(q, status, PageRequest.of(page, 20, Sort.by("id")));
        return ApiResponse.<HospitalDirectoryPage>builder()
                .status_code(HttpStatus.OK.value())
                .message("Lấy danh sách bệnh viện thành công")
                .result(result)
                .build();
    }
    
    @PreAuthorize("authentication.tokenAttributes['accountType'] == 'SUPERADMIN'")
    @PostMapping
    public ResponseEntity<ApiResponse<Hospital>> createHospital(@Valid @RequestBody HospitalRequest request) {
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
    public ResponseEntity<ApiResponse<Hospital>> getHospitalScope(@PathVariable("id") UUID hospitalId) {
        Hospital hospital = tenantService.getHospitalScope(hospitalId);

        ApiResponse<Hospital> body = ApiResponse.<Hospital>builder()
            .status_code(HttpStatus.OK.value())
            .message("Bệnh viện được tìm thấy")
            .result(hospital)
            .build();

        return  ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PatchMapping ("/{id}")
    public ResponseEntity<ApiResponse<Hospital>> updateHospital(@PathVariable("id") UUID hospitalId, @Valid @RequestBody HospitalUpdateRequest request) {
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

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PostMapping ("/{id}/departments")
    public ResponseEntity<ApiResponse<Department>> createDepartment(@PathVariable("id") UUID hospitalId, @Valid @RequestBody DepartmentRequest rq) {
        Department department = tenantService.createDepartment(hospitalId, rq.code(), rq.name);

        ApiResponse<Department> body = ApiResponse.<Department>builder()
            .status_code(HttpStatus.CREATED.value())
            .message("Tạo khoa mới thành công")
            .result(department)
            .build();

        return  ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PatchMapping("/{hospitalId}/departments/{departmentId}")
    public ApiResponse<Department> updateDepartment(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("departmentId") UUID departmentId,
            @Valid @RequestBody DepartmentRequest request) {
        return ApiResponse.<Department>builder()
                .message("Cập nhật khoa thành công")
                .result(tenantService.updateDepartment(hospitalId, departmentId, request.code(), request.name()))
                .build();
    }

    @GetMapping ("/{id}/departments")
    public ResponseEntity<ApiResponse<List<Department>>> getAllDeparments(@PathVariable("id") UUID hospitalId) {
        List<Department> departments = tenantService.getAllDepartments(hospitalId);

        ApiResponse<List<Department>> body = ApiResponse.<List<Department>>builder()
            .status_code(HttpStatus.OK.value())
            .message("Danh sách khoa của bệnh viện")
            .result(departments)
            .build();
        
        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @GetMapping("/{hospitalId}/services")
    public ResponseEntity<ApiResponse<List<Service>>> getListService(
            @PathVariable("hospitalId") UUID hospitalId,
            @ParameterObject @PageableDefault(size = 20, sort = "id") Pageable pageable) {
        ApiResponse<List<Service>> body = ApiResponse.<List<Service>>builder()
                .status_code(HttpStatus.OK.value())
                .message("Danh sách dịch vụ của bệnh viện")
                .result(tenantService.getListService(hospitalId, pageable))
                .build();

        return ResponseEntity.ok(body);
    }

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PostMapping ("{id}/services")
    public ResponseEntity<ApiResponse<Service>> createService(@PathVariable("id") UUID hospitalId, @Valid @RequestBody ServiceRequest rq ) {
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

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PatchMapping("/{hospitalId}/services/{serviceId}")
    public ApiResponse<Service> updateService(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("serviceId") UUID serviceId,
            @Valid @RequestBody ServiceUpdateRequest request) {
        return ApiResponse.<Service>builder()
                .message("Cập nhật dịch vụ thành công")
                .result(tenantService.updateService(
                        hospitalId,
                        serviceId,
                        request.departmentId(),
                        request.code(),
                        request.name(),
                        request.durationMin(),
                        request.price(),
                        request.requiresDoctorSelection()))
                .build();
    }

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PatchMapping ("/{hospitalId}/services/{serviceId}/doctor-selection")
    public ResponseEntity<ApiResponse<Service>> setServiceDoctorSelection(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("serviceId") UUID serviceId,
            @Valid @RequestBody DoctorSelectionRequest request) {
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

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PutMapping ("/{hospitalId}/policies")
    public ResponseEntity<ApiResponse<HospitalPolicy>> upsertHospitalPolicy(
            @PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody HospitalPolicyRequest request) {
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

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PutMapping ("/{hospitalId}/services/{serviceId}/policy")
    public ResponseEntity<ApiResponse<HospitalPolicy>> upsertServicePolicy(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("serviceId") UUID serviceId,
            @Valid @RequestBody HospitalPolicyRequest request) {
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

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN', 'STAFF')")
    @GetMapping ("/{hospitalId}/policies/effective")
    public ResponseEntity<ApiResponse<HospitalPolicy>> resolvePolicy(
            @PathVariable("hospitalId") UUID hospitalId,
            @RequestParam(value = "serviceId", required = false) UUID serviceId) {
        HospitalPolicy policy = tenantService.resolvePolicy(hospitalId, serviceId);

        ApiResponse<HospitalPolicy> body = ApiResponse.<HospitalPolicy>builder()
            .status_code(HttpStatus.OK.value())
            .message("Chính sách đang áp dụng của bệnh viện")
            .result(policy)
            .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }
}
