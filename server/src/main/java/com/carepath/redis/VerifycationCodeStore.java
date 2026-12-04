package com.carepath.redis;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;

@Component
@RequiredArgsConstructor
public class VerifycationCodeStore {
    private static final Duration OTP_TTL = Duration.ofMinutes(5);
    private static final int MAX_FAILED_ATTEMPTS = 5;

    private static final DefaultRedisScript<Long> SAVE_OTP = new DefaultRedisScript<>("""
            redis.call('DEL', KEYS[1])
            redis.call('HSET', KEYS[1], 'otpHmac', ARGV[1], 'failedAttempts', 0)
            return redis.call('EXPIRE', KEYS[1], ARGV[2])
            """, Long.class);

    private static final DefaultRedisScript<Long> VERIFY_OTP = new DefaultRedisScript<>("""
            if redis.call('TYPE', KEYS[1]).ok ~= 'hash' then
                return 0
            end
            local otpHmac = redis.call('HGET', KEYS[1], 'otpHmac')
            if not otpHmac then
                return 0
            end
            if otpHmac == ARGV[1] then
                redis.call('DEL', KEYS[1])
                return 1
            end
            local failedAttempts = redis.call('HINCRBY', KEYS[1], 'failedAttempts', 1)
            if failedAttempts >= tonumber(ARGV[2]) then
                redis.call('DEL', KEYS[1])
            end
            return 0
            """, Long.class);

    private final StringRedisTemplate redis;

    public boolean tryStartCooldown(UUID accountId) {
        String key = "auth:verify-otp:cooldown" + accountId;
        return Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(key, "1", Duration.ofSeconds(60)));
    }

    public void saveOtp(UUID accountId, String otpHmac) {
        redis.execute(SAVE_OTP, List.of(otpKey(accountId)), otpHmac, Long.toString(OTP_TTL.toSeconds()));
    }

    public boolean verifyAndConsumeOtp(UUID accountId, String otpHmac) {
        Long result = redis.execute(VERIFY_OTP, List.of(otpKey(accountId)), otpHmac,
                Integer.toString(MAX_FAILED_ATTEMPTS));
        return Long.valueOf(1).equals(result);
    }

    private String otpKey(UUID accountId) {
        return "auth:verify-otp:" + accountId;
    }
}
