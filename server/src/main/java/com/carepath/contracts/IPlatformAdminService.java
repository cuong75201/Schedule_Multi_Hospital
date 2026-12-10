package com.carepath.contracts;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import lombok.Builder;

/**
 * IPlatformAdminService: Quản lý tài khoản quản trị viên nền tảng (Super Admin)
 * và giám sát bệnh viện, ví đối soát của toàn hệ thống.
 */
public interface IPlatformAdminService {

    /**
     * Tạo mới tài khoản quản trị viên nền tảng (Super Admin).
     *
     * @param username
     * @param password mật khẩu thô, service sẽ mã hóa BCrypt
     * @param fullName
     * @param email
     * @return PlatformAdmin
     */
    PlatformAdmin createAdmin(
            String username,
            String password,
            String fullName,
            String email // Có thể null
    );

    /** Danh sách bệnh viện kèm số dư ví. */
    List<HospitalSummary> listHospitals();

    /** Ví của tất cả bệnh viện trên hệ thống. */
    List<HospitalWallet> viewAllWallets();

    List<AdminAccount> listAdmins();

    /** status: ACTIVE | SUSPENDED. Không được tự khóa tài khoản của chính mình. */
    AdminAccount setAdminStatus(UUID adminId, String status, UUID actorId);

    /** Tìm tài khoản người dùng (bệnh nhân/nhân sự) theo tên đăng nhập, họ tên, email, điện thoại. */
    UserPage listUsers(String query, int page, int size);

    /** status: ACTIVE | SUSPENDED. */
    UserRow setUserStatus(UUID accountId, String status);

    /** Số liệu tổng quan: bệnh viện, doanh thu online/quầy, tổng số dư ví. */
    PlatformStats getStats();

    @Builder
    record PlatformAdmin(
            String id,
            String username,
            String fullName,
            String email,
            String status, // ACTIVE | INACTIVE | SUSPENDED
            ZonedDateTime createdAt
            ) {}

    record AdminAccount(String id, String username, String fullName, String email, String status,
            ZonedDateTime createdAt) {}

    record UserRow(String id, String username, String fullName, String email, String phone, String status,
            boolean verified, ZonedDateTime createdAt) {}

    record UserPage(List<UserRow> items, int page, int size, long totalElements, int totalPages) {}

    record HospitalSummary(String id, String code, String name, String status, BigDecimal walletBalance,
            ZonedDateTime createdAt) {}

    record HospitalWallet(
            String id,
            String hospitalId,
            String hospitalCode,
            String hospitalName,
            BigDecimal balance,
            String currency,
            String status, // ACTIVE | WITHDRAW_LOCKED | CLOSED
            ZonedDateTime updatedAt
            ) {}

    record PlatformStats(long totalHospitals, long activeHospitals, long suspendedHospitals,
            BigDecimal onlineRevenue, BigDecimal counterRevenue, BigDecimal totalWalletBalance) {}
}
