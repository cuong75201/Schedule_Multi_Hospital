package com.carepath.service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.configuration.JwtHelper;
import com.carepath.contracts.IPlatformAdminService;
import com.carepath.dto.request.AdminRegisterRequest;
import com.carepath.dto.response.AdminRegisterResponse;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.PlatformAdminEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.HospitalStatus;
import com.carepath.entities.enums.PaymentChannel;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.mapper.PlatformAdminMapper;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.HospitalWalletRepository;
import com.carepath.repository.PaymentRepository;
import com.carepath.repository.PlatformAdminRepository;
import com.carepath.repository.UserAccountRepository;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor 
@Service 
public class PlatformAdminService implements IPlatformAdminService {
    private final PlatformAdminRepository adminRepository;
    private final PasswordEncoder passwordEncoder;
    private final PlatformAdminMapper adminMapper;
    private final HospitalRepository hospitalRepository;
    private final HospitalWalletRepository walletRepository;
    private final PaymentRepository paymentRepository;
    private final UserAccountRepository userAccountRepository;

    public AdminRegisterResponse createAdminAccount(AdminRegisterRequest request){
        PlatformAdminEntity adminEntity = adminMapper.toPlatformAdminEntity(request);
        adminEntity.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        try{
            adminRepository.save(adminEntity);
        }
        catch(DataIntegrityViolationException exp){
            throw new AppException(ErrorCode.USER_EXISTED);
        }
        return adminMapper.toAdminRegisterResponse(adminEntity);
    }

    @Override
    public PlatformAdmin createAdmin(String username, String password, String fullName, String email) {
        PlatformAdminEntity adminEntity = PlatformAdminEntity.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(password))
                .fullName(fullName)
                .email(email)
                .build();
        
        try {
            adminRepository.save(adminEntity);
        } catch (DataIntegrityViolationException exp) {
            throw new AppException(ErrorCode.USER_EXISTED);
        }

        return PlatformAdmin.builder()
                .id(adminEntity.getId().toString())
                .username(adminEntity.getUsername())
                .fullName(adminEntity.getFullName())
                .email(adminEntity.getEmail())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<HospitalSummary> listHospitals() {
        Map<UUID, BigDecimal> balances = new HashMap<>();
        walletRepository.findAll().forEach(w -> balances.put(w.getHospital().getId(), w.getBalance()));
        return hospitalRepository.findAll().stream()
                .sorted(Comparator.comparing(HospitalEntity::getName, String.CASE_INSENSITIVE_ORDER))
                .map(h -> new HospitalSummary(h.getId().toString(), h.getCode(), h.getName(), h.getStatus().name(),
                        balances.getOrDefault(h.getId(), BigDecimal.ZERO), zoned(h.getCreatedAt())))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<HospitalWallet> viewAllWallets() {
        return walletRepository.findAll().stream()
                .map(w -> new HospitalWallet(w.getId().toString(), w.getHospital().getId().toString(),
                        w.getHospital().getCode(), w.getHospital().getName(), w.getBalance(), w.getCurrency(),
                        w.getStatus().name(), zoned(w.getUpdatedAt())))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PlatformStats getStats() {
        return new PlatformStats(hospitalRepository.count(),
                hospitalRepository.countByStatus(HospitalStatus.ACTIVE),
                hospitalRepository.countByStatus(HospitalStatus.SUSPENDED),
                paymentRepository.sumSuccessByChannel(PaymentChannel.ONLINE),
                paymentRepository.sumSuccessByChannel(PaymentChannel.COUNTER),
                walletRepository.sumBalance());
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminAccount> listAdmins() {
        return adminRepository.findAll().stream()
                .sorted(Comparator.comparing(PlatformAdminEntity::getCreatedAt))
                .map(PlatformAdminService::toAdminAccount).toList();
    }

    @Override
    @Transactional
    public AdminAccount setAdminStatus(UUID adminId, String status, UUID actorId) {
        EntityStatus target = parseStatus(status);
        if (adminId.equals(actorId)) {
            throw new AppException(ErrorCode.CANNOT_MODIFY_OWN_ACCOUNT);
        }
        PlatformAdminEntity admin = adminRepository.findById(adminId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        admin.setStatus(target);
        return toAdminAccount(admin);
    }

    @Override
    @Transactional(readOnly = true)
    public UserPage listUsers(String query, int page, int size) {
        // '!' là ký tự escape: %, _ người dùng gõ vào được hiểu là chữ thường chứ không phải ký tự đại diện.
        String raw = query == null ? "" : query.strip().toLowerCase();
        String q = "%" + raw.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        var result = userAccountRepository.search(q,
                org.springframework.data.domain.PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100)));
        return new UserPage(result.getContent().stream().map(PlatformAdminService::toUserRow).toList(),
                result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages());
    }

    @Override
    @Transactional
    public UserRow setUserStatus(UUID accountId, String status) {
        EntityStatus target = parseStatus(status);
        var account = userAccountRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        account.setStatus(target);
        return toUserRow(account);
    }

    private static EntityStatus parseStatus(String status) {
        if (!"ACTIVE".equals(status) && !"SUSPENDED".equals(status)) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        return EntityStatus.valueOf(status);
    }

    private static AdminAccount toAdminAccount(PlatformAdminEntity a) {
        return new AdminAccount(a.getId().toString(), a.getUsername(), a.getFullName(), a.getEmail(),
                a.getStatus().name(), zoned(a.getCreatedAt()));
    }

    private static UserRow toUserRow(com.carepath.entities.UserAccountEntity a) {
        var p = a.getPatient();
        return new UserRow(a.getId().toString(), a.getUsername(), p == null ? null : p.getFullName(),
                p == null ? null : p.getEmail(), p == null ? null : p.getPhone(), a.getStatus().name(),
                a.isVerified(), zoned(a.getCreatedAt()));
    }

    private static ZonedDateTime zoned(LocalDateTime t) {
        return t == null ? null : t.atZone(ZoneId.systemDefault());
    }
}
