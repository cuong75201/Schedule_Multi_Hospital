package com.carepath.configuration;

import java.text.ParseException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

import javax.crypto.SecretKey;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.carepath.entities.enums.AccountType;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSVerifier;
import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.SignedJWT;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

@Component
public class JwtHelper {
    @Value("${jwt.signerKey}")
    private String JWT_KEY;

    @Value("${jwt.valid_duration}")
    private long JWT_EXP_SECOND;

    private SecretKey getSigningKey() {
        byte[] keyBytes = Decoders.BASE64.decode(this.JWT_KEY);
        return Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateJwtToken(UserDetailsImpl userPrincipal) {
        return generateJwtToken(userPrincipal, "LOCAL");
    }

    public String generateJwtToken(UserDetailsImpl userPrincipal, String authProvider) {
        String accountType = userPrincipal.getAccountType();
        String username = switch (accountType) {
            case "USER" -> userPrincipal.getUsername();
            case "SUPERADMIN" -> userPrincipal.getAdminUsername();
            default -> throw new IllegalArgumentException("Loại tài khoản không hợp lệ");
        };

        Date issuedAt = new Date();
        return Jwts.builder()
                .subject(userPrincipal.getAccountId().toString())
                .claim("username", username)
                .claim("accountType", accountType)
                .claim("status", userPrincipal.getStatus().name())
                .claim("authProvider", authProvider != null ? authProvider : "LOCAL")
                .issuedAt(issuedAt)
                .expiration(new Date(Instant.now().plus(JWT_EXP_SECOND, ChronoUnit.SECONDS).toEpochMilli()))
                .signWith(getSigningKey(), Jwts.SIG.HS256)
                .compact();
    }

    public SignedJWT verifyToken(String token) throws ParseException, JOSEException {
        JWSVerifier verifier = new MACVerifier(JWT_KEY.getBytes());

        SignedJWT signedJWT = SignedJWT.parse(token);
        Date expDate = signedJWT.getJWTClaimsSet().getExpirationTime();
        var verified = signedJWT.verify(verifier);
        if (!(verified && expDate.after(new Date())))
            throw new AppException(ErrorCode.UNAUTHENTICATE);
        return signedJWT;
    }
}
