package com.carepath.contracts;

import java.util.List;
import java.util.UUID;

import com.carepath.dto.request.RegisterRequest;

/**
 * IHospitalStaffService: Quản lý danh sách nhân sự và phân vai trò (ADMIN, STAFF)
 * trực thuộc từng bệnh viện trên hệ thống.
 *
 * Các bảng liên quan:
 * - Bảng chính: HospitalStaff (*)
 * - Bảng tham chiếu: Hospital, UserAccount
 */
public interface IHospitalStaffService {

    /** Thêm hồ sơ STAFF vào bệnh viện, có thể liên kết với một tài khoản hiện có. */
    HospitalStaff addStaff(
            String hospitalId,
            String fullName,
            String userAccountId // Có thể null
    );

    HospitalStaff updateStaff(
            String hospitalId,
            String staffId,
            String fullName);

    HospitalStaff createStaffAccount(
            String hospitalId,
            RegisterRequest request);

    /**
     * Ngừng kích hoạt nhân sự tại bệnh viện (chuyển status sang INACTIVE).
     * @param staffId
     */
    void deactivateStaff(
            String staffId
    );

    void deactivateStaff(UUID hospitalId, String staffId);

    void activateStaff(UUID hospitalId, String staffId);

    /**
     * Lấy danh sách nhân sự của một bệnh viện lọc theo vai trò (ADMIN, STAFF).
     * @param hospitalId
     * @param role
     * @return List<HospitalStaff>
     */
    List<HospitalStaff> listStaffByRole(
            String hospitalId,
            String role // ADMIN | STAFF (khớp StaffRole enum)
    );


    record HospitalStaff(
            String id,
            String hospitalId,
            String userAccountId,
            String fullName,
            String role,  // ADMIN | STAFF
            String status // ACTIVE | INACTIVE | SUSPENDED
    ) {}
}