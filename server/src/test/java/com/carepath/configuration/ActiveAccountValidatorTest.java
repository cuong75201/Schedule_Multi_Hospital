package com.carepath.configuration;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;

import com.carepath.entities.PlatformAdminEntity;
import com.carepath.entities.UserAccountEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.repository.PlatformAdminRepository;
import com.carepath.repository.UserAccountRepository;

class ActiveAccountValidatorTest {
    private final UserAccountRepository users = mock(UserAccountRepository.class);
    private final PlatformAdminRepository admins = mock(PlatformAdminRepository.class);
    private final OAuth2TokenValidator<Jwt> validator = new SecurityConfig().activeValidator(users, admins);
    private final UUID accountId = UUID.randomUUID();

    @Test
    void rejectsPreviouslyIssuedTokenAfterUserIsSuspended() {
        when(users.findById(accountId)).thenReturn(
                Optional.of(UserAccountEntity.builder().status(EntityStatus.ACTIVE).build()),
                Optional.of(UserAccountEntity.builder().status(EntityStatus.SUSPENDED).build()));
        Jwt token = token(accountId.toString(), "USER");

        assertFalse(validator.validate(token).hasErrors());
        assertTrue(validator.validate(token).hasErrors());
        verifyNoInteractions(admins);
    }

    @Test
    void checksSuperadminInAdminRepository() {
        var admin = mock(PlatformAdminEntity.class);
        when(admin.getStatus()).thenReturn(EntityStatus.ACTIVE);
        when(admins.findById(accountId)).thenReturn(Optional.of(admin));

        assertFalse(validator.validate(token(accountId.toString(), "SUPERADMIN")).hasErrors());
        verifyNoInteractions(users);
    }

    @Test
    void rejectsInvalidSubjectOrAccountTypeWithoutQueryingDatabase() {
        assertTrue(validator.validate(token("not-a-uuid", "USER")).hasErrors());
        assertTrue(validator.validate(token(accountId.toString(), "ADMIN")).hasErrors());
        verifyNoInteractions(users, admins);
    }

    private static Jwt token(String subject, String accountType) {
        return Jwt.withTokenValue("test-token")
                .header("alg", "HS256")
                .subject(subject)
                .claim("accountType", accountType)
                .claim("status", "ACTIVE")
                .build();
    }
}
