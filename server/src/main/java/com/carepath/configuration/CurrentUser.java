package com.carepath.configuration;

import java.util.UUID;

import org.springframework.security.oauth2.jwt.Jwt;

import com.carepath.entities.enums.AccountType;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;

public final class CurrentUser {
    private CurrentUser() {
    }

    public static UUID requireUserAccountId(Jwt jwt) {
        return requireAccountId(jwt, AccountType.USER);
    }

    public static UUID requireSuperAdminAccountId(Jwt jwt) {
        return requireAccountId(jwt, AccountType.SUPERADMIN);
    }

    private static UUID requireAccountId(Jwt jwt, AccountType accountType) {
        String subject = jwt == null ? null : jwt.getSubject();
        if (subject == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATE);
        }
        if (!accountType.name().equals(jwt.getClaimAsString("accountType"))) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        try {
            return UUID.fromString(subject);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.UNAUTHENTICATE);
        }
    }
}
