package com.carepath.configuration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

class SensitiveDataMaskerTest {

    @Test
    void masksSensitiveQueryParametersWhileKeepingSafeOnes() {
        String masked = SensitiveDataMasker.maskQueryString(
                "page=1&password=mySecret&api_key=key123&token=jwt-abc&vnp_SecureHash=hash99&hospitalId=h-1");

        assertEquals("page=1&password=***&api_key=***&token=***&vnp_SecureHash=***&hospitalId=h-1", masked);
    }

    @Test
    void masksAuthorizationCookiesAndApiKeysInHeaders() {
        assertEquals("Bearer ***", SensitiveDataMasker.maskHeaderValue("Authorization", "Bearer eyJhbGciOiJIUzI1NiJ9.abc", 512));
        assertEquals("Basic ***", SensitiveDataMasker.maskHeaderValue("Authorization", "Basic dXNlcjpwYXNz", 512));
        assertEquals("***", SensitiveDataMasker.maskHeaderValue("Cookie", "JSESSIONID=secret; theme=dark", 512));
        assertEquals("***", SensitiveDataMasker.maskHeaderValue("X-Api-Key", "sk-live-12345", 512));
        assertEquals("***", SensitiveDataMasker.maskHeaderValue("X-Signature", "hmac-sha256-xyz", 512));
        assertEquals("application/json", SensitiveDataMasker.maskHeaderValue("Content-Type", "application/json", 512));
    }

    @Test
    void masksSensitiveFieldsRecursivelyInJsonPayload() {
        String json = """
                {
                  "username": "patient01",
                  "password": "Password123!",
                  "confirmPassword": "Password123!",
                  "auth": {
                    "idToken": "google-id-token",
                    "apiKey": "secret-key"
                  },
                  "items": [
                    {"token": "tok-1", "serviceName": "Cardiology"}
                  ]
                }
                """;

        String masked = SensitiveDataMasker.maskAndFormatPayload(
                json.getBytes(StandardCharsets.UTF_8),
                "application/json",
                StandardCharsets.UTF_8,
                4096);

        assertTrue(masked.contains("\"username\":\"patient01\""));
        assertTrue(masked.contains("\"serviceName\":\"Cardiology\""));
        assertFalse(masked.contains("Password123!"));
        assertFalse(masked.contains("google-id-token"));
        assertFalse(masked.contains("secret-key"));
        assertFalse(masked.contains("tok-1"));
        assertTrue(masked.contains("\"password\":\"***\""));
        assertTrue(masked.contains("\"idToken\":\"***\""));
        assertTrue(masked.contains("\"apiKey\":\"***\""));
        assertTrue(masked.contains("\"token\":\"***\""));
    }

    @Test
    void masksMalformedOrTruncatedJsonAndFormPayloads() {
        String brokenJson = "{\"username\":\"alice\",\"password\":\"mySecretPass\",\"partial\":";
        String maskedJson = SensitiveDataMasker.maskAndFormatPayload(
                brokenJson.getBytes(StandardCharsets.UTF_8),
                "application/json",
                StandardCharsets.UTF_8,
                4096);
        assertFalse(maskedJson.contains("mySecretPass"));
        assertTrue(maskedJson.contains("\"password\":\"***\""));

        String form = "username=alice&password=secret123&apiKey=k-999";
        String maskedForm = SensitiveDataMasker.maskAndFormatPayload(
                form.getBytes(StandardCharsets.UTF_8),
                "application/x-www-form-urlencoded",
                StandardCharsets.UTF_8,
                4096);
        assertEquals("username=alice&password=***&apiKey=***", maskedForm);
    }

    @Test
    void skipsBinaryAndMultipartPayloads() {
        byte[] binary = new byte[] { 0x25, 0x50, 0x44, 0x46, 0x00, 0x01, 0x02 };

        String pdfMasked = SensitiveDataMasker.maskAndFormatPayload(
                binary, "application/pdf", StandardCharsets.UTF_8, 4096);
        String multipartMasked = SensitiveDataMasker.maskAndFormatPayload(
                "filebytes".getBytes(StandardCharsets.UTF_8), "multipart/form-data; boundary=abc", StandardCharsets.UTF_8, 4096);
        String rawBinaryMasked = SensitiveDataMasker.maskAndFormatPayload(
                binary, "text/plain", StandardCharsets.UTF_8, 4096);

        assertTrue(pdfMasked.startsWith("[SKIPPED binary payload"));
        assertTrue(multipartMasked.startsWith("[SKIPPED binary payload"));
        assertTrue(rawBinaryMasked.startsWith("[SKIPPED binary payload"));
    }

    @Test
    void truncatesLargeTextPayloadsAfterMasking() {
        String largeJson = "{\"password\":\"secret\",\"note\":\"" + "a".repeat(500) + "\"}";

        String masked = SensitiveDataMasker.maskAndFormatPayload(
                largeJson.getBytes(StandardCharsets.UTF_8),
                "application/json",
                StandardCharsets.UTF_8,
                100);

        assertFalse(masked.contains("secret"));
        assertTrue(masked.contains("...[TRUNCATED, totalChars="));
    }
}
