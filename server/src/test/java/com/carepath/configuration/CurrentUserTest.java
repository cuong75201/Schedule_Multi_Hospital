package com.carepath.configuration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;

import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;

class CurrentUserTest {
    @Test
    void returnsSuperAdminAccountIdFromJwtSubject() {
        UUID id = UUID.randomUUID();

        assertEquals(id, CurrentUser.requireSuperAdminAccountId(token(id.toString(), "SUPERADMIN")));
    }

    @Test
    void rejectsUserTokenForSuperAdminId() {
        Jwt jwt = token(UUID.randomUUID().toString(), "USER");

        var error = assertThrows(AppException.class, () -> CurrentUser.requireSuperAdminAccountId(jwt));

        assertEquals(ErrorCode.UNAUTHORIZED, error.getErrorCode());
    }

    @Test
    void rejectsMissingTokenOrInvalidSubject() {
        Jwt jwt = token("not-a-uuid", "SUPERADMIN");

        assertEquals(ErrorCode.UNAUTHENTICATE,
                assertThrows(AppException.class, () -> CurrentUser.requireSuperAdminAccountId(null)).getErrorCode());
        assertEquals(ErrorCode.UNAUTHENTICATE,
                assertThrows(AppException.class, () -> CurrentUser.requireSuperAdminAccountId(jwt)).getErrorCode());
    }

    private static Jwt token(String subject, String accountType) {
        return Jwt.withTokenValue("test-token")
                .header("alg", "HS256")
                .subject(subject)
                .claim("accountType", accountType)
                .build();
    }
}
