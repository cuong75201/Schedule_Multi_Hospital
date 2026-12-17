package com.carepath.configuration;

import java.util.List;
import java.util.UUID;

import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.carepath.entities.enums.EntityStatus;
import com.carepath.repository.PlatformAdminRepository;
import com.carepath.repository.UserAccountRepository;

import io.jsonwebtoken.io.Decoders;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:3000}")
    private List<String> allowedOrigins = List.of("http://localhost:5173", "http://localhost:3000");

    private final String[] PUBLISH_ENDPOINTS = { "/api/users", "/api/auth/login", "/api/auth/login-admin",
            "/api/auth/google", "/api/payments/webhook", "/api/payments/vnpay/return", "/api/payments/sepay/webhook" };
    private final String[] GET_PUBLISH_ENDPOINTS = { "/api/payments/vnpay/ipn", "/api/hospitals",
            "/api/hospitals/{hospitalId}",
            "/api/hospitals/{hospitalId}/services",
            "/api/hospitals/{hospitalId}/departments",
            "/api/hospitals/{hospitalId}/policies/effective",
            "/api/hospitals/{hospitalId}/schedules",
            "/api/hospitals/{hospitalId}/doctors/{doctorId}/availability",
            "/api/reception-windows/hospitals/{hospitalId}/services/{serviceId}/reception-windows",
            "/api/reception-windows/{windowId}/available-capacity",
            "/api/services",
            "/api/services/**",
            "/v3/api-docs/**",
            "/swagger-ui/**",
            "/swagger-ui.html" };

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity httpSecurity, JwtDecoder jwtDecoder,
            AuthEntryPointJwt authEntryPointJwt) throws Exception {
        httpSecurity.authorizeHttpRequests(request -> request
                .requestMatchers(HttpMethod.POST, PUBLISH_ENDPOINTS)
                .permitAll()
                .requestMatchers(HttpMethod.GET, GET_PUBLISH_ENDPOINTS)
                .permitAll()
                .requestMatchers("/api/admin", "/api/admin/**")
                .hasRole("SUPERADMIN")
                .anyRequest().authenticated())
                .exceptionHandling(ex -> ex.authenticationEntryPoint(authEntryPointJwt))
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt.decoder(jwtDecoder))
                        .authenticationEntryPoint(authEntryPointJwt))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        httpSecurity.csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()));

        return httpSecurity.build();
    }

    private CorsConfigurationSource corsConfigurationSource() {
        var config = new CorsConfiguration();
        var origins = allowedOrigins.stream()
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        config.setAllowedOrigins(origins.isEmpty() ? List.of("http://localhost:5173") : origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Request-Id", "X-Correlation-Id"));
        config.setExposedHeaders(List.of("X-Request-Id"));

        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }

    @Bean
    public JwtDecoder jwtDecoder(@Value("${jwt.signerKey}") String encodedKey,
            OAuth2TokenValidator<Jwt> activeValidator) {
        byte[] key = Decoders.BASE64.decode(encodedKey);

        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(new SecretKeySpec(key, "HmacSHA256"))
                .macAlgorithm(MacAlgorithm.HS256)
                .build();

        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefault(),
                activeValidator));
        return decoder;
    }

    @Bean
    OAuth2TokenValidator<Jwt> activeValidator(UserAccountRepository users, PlatformAdminRepository admins) {
        return jwt -> {
            String subject = jwt.getSubject();
            if (subject == null || !(jwt.getClaims().get("accountType") instanceof String accountType)) {
                return invalidAccount();
            }

            UUID accountId;
            try {
                accountId = UUID.fromString(subject);
            } catch (IllegalArgumentException e) {
                return invalidAccount();
            }

            boolean active = switch (accountType) {
                case "USER" -> users.findById(accountId)
                        .filter(user -> user.getStatus() == EntityStatus.ACTIVE)
                        .isPresent();
                case "SUPERADMIN" -> admins.findById(accountId)
                        .filter(admin -> admin.getStatus() == EntityStatus.ACTIVE)
                        .isPresent();
                default -> false;
            };

            return active ? OAuth2TokenValidatorResult.success() : invalidAccount();
        };
    }

    private static OAuth2TokenValidatorResult invalidAccount() {
        return OAuth2TokenValidatorResult.failure(
                new OAuth2Error("invalid_token", "Tài khoản không hợp lệ hoặc đã bị vô hiệu hóa", null));
    }

    @Bean
    JwtAuthenticationConverter jwtAuthenticationConverter() {
        var authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName("accountType");
        authorities.setAuthorityPrefix("ROLE_");

        var converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(10);
    }

}
