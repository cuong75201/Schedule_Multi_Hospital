package com.carepath.service;

import java.util.List;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.carepath.configuration.JwtHelper;
import com.carepath.contracts.IPlatformAdminService;
import com.carepath.dto.request.AdminRegisterRequest;
import com.carepath.dto.response.AdminRegisterResponse;
import com.carepath.entities.PlatformAdminEntity;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.mapper.PlatformAdminMapper;
import com.carepath.repository.PlatformAdminRepository;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor 
@Service 
public class PlatformAdminService implements IPlatformAdminService {
    private final PlatformAdminRepository adminRepository;
    private final PasswordEncoder passwordEncoder;
    private final PlatformAdminMapper adminMapper;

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
    public PlatformAdmin createAdmin(String username, String passwordHash, String fullName, String email) {
        PlatformAdminEntity adminEntity = PlatformAdminEntity.builder()
                .username(username)
                .passwordHash(passwordHash)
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
    public PlatformAdmin authenticate(String username, String passwordHash) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'authenticate'");
    }

    @Override
    public List<HospitalWallet> viewAllWallets() {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'viewAllWallets'");
    }

    @Override
    public List<MonthlyInvoice> viewAllDebts() {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'viewAllDebts'");
    }
}
