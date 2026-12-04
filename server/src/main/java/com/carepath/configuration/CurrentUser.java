package com.carepath.configuration;

import java.util.UUID;

import org.springframework.security.oauth2.jwt.Jwt;

import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;

public final class CurrentUser {
    private CurrentUser() {
    }

    public static UUID requireUserAccountId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATE);
        }
        if (!"USER".equals(jwt.getClaimAsString("accountType"))) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.UNAUTHENTICATE);
        }
    }
}
