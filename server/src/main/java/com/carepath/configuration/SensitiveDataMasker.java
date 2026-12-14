package com.carepath.configuration;

import java.net.URLDecoder;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;

/**
 * Masks sensitive fields (passwords, API keys, tokens, cookies) and skips binary/oversized payloads for HTTP logs.
 */
public final class SensitiveDataMasker {

    public static final String MASK = "***";

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private static final Set<String> SENSITIVE_EXACT_KEYS = Set.of(
            "pwd", "jwt", "bearer", "otp", "pin", "auth", "session", "sessionid", "jsessionid"
    );

    private static final List<String> SENSITIVE_SUBSTRINGS = List.of(
            "password", "passwd", "secret", "apikey", "token", "cookie",
            "authorization", "credential", "privatekey", "accesskey",
            "signature", "securehash", "passphrase"
    );

    private static final Set<String> BINARY_MEDIA_TYPES = Set.of(
            "application/octet-stream",
            "application/pdf",
            "application/zip",
            "application/gzip",
            "application/x-gzip",
            "application/x-tar",
            "application/x-rar-compressed",
            "application/x-7z-compressed",
            "application/msword",
            "application/vnd.ms-excel",
            "application/vnd.ms-powerpoint",
            "application/wasm"
    );

    private static final Pattern JSON_STRING_FIELD_PATTERN = Pattern.compile(
            "(\"([^\"\\\\]*(?:password|passwd|pwd|secret|api[_-]?key|token|cookie|authorization|credential|otp|signature|securehash)[^\"\\\\]*)\"\\s*:\\s*)\"([^\"\\\\]*(?:\\\\.[^\"\\\\]*)*)(?:\"|$)",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern AUTH_SCHEME_PATTERN = Pattern.compile(
            "\\b(Bearer|Basic)\\s+[A-Za-z0-9._~+/=-]+",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern KEY_VALUE_PATTERN = Pattern.compile(
            "\\b([A-Za-z0-9_.-]*(?:password|passwd|pwd|secret|api[_-]?key|token|cookie|authorization|signature|vnp_SecureHash)[A-Za-z0-9_.-]*)=([^&\\s]+)",
            Pattern.CASE_INSENSITIVE
    );

    private SensitiveDataMasker() {
    }

    public static boolean isSensitiveKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            return false;
        }
        String normalized = normalizeKey(rawKey);
        if (SENSITIVE_EXACT_KEYS.contains(normalized)) {
            return true;
        }
        for (String substring : SENSITIVE_SUBSTRINGS) {
            if (normalized.contains(substring)) {
                return true;
            }
        }
        return false;
    }

    public static String maskHeaderValue(String headerName, String headerValue, int maxLength) {
        if (headerValue == null) {
            return "";
        }
        if (headerName != null) {
            String lowerName = headerName.toLowerCase(Locale.ROOT);
            if ("authorization".equals(lowerName) || "proxy-authorization".equals(lowerName)) {
                String trimmed = headerValue.trim();
                int spaceIdx = trimmed.indexOf(' ');
                if (spaceIdx > 0) {
                    String scheme = trimmed.substring(0, spaceIdx);
                    if ("bearer".equalsIgnoreCase(scheme) || "basic".equalsIgnoreCase(scheme)) {
                        return scheme + " " + MASK;
                    }
                }
                return MASK;
            }
            if (isSensitiveKey(headerName)) {
                return MASK;
            }
        }
        String sanitized = sanitizeLogValue(AUTH_SCHEME_PATTERN.matcher(headerValue).replaceAll("$1 " + MASK));
        return truncate(sanitized, maxLength);
    }

    public static String maskQueryString(String queryString) {
        if (queryString == null || queryString.isEmpty()) {
            return "";
        }
        String[] pairs = queryString.split("&", -1);
        StringBuilder sb = new StringBuilder(queryString.length());
        for (int i = 0; i < pairs.length; i++) {
            if (i > 0) {
                sb.append('&');
            }
            String pair = pairs[i];
            int eqIdx = pair.indexOf('=');
            if (eqIdx > 0) {
                String rawName = pair.substring(0, eqIdx);
                String decodedName = urlDecodeSafe(rawName);
                if (isSensitiveKey(rawName) || isSensitiveKey(decodedName)) {
                    sb.append(sanitizeLogValue(rawName)).append('=').append(MASK);
                    continue;
                }
            }
            sb.append(sanitizeLogValue(pair));
        }
        return sb.toString();
    }

    public static boolean isBinaryOrMultipartContentType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return false;
        }
        String mediaType = extractMediaType(contentType);
        if (mediaType.startsWith("multipart/")
                || mediaType.startsWith("image/")
                || mediaType.startsWith("audio/")
                || mediaType.startsWith("video/")
                || mediaType.startsWith("font/")
                || mediaType.startsWith("application/vnd.openxmlformats-officedocument.")) {
            return true;
        }
        return BINARY_MEDIA_TYPES.contains(mediaType);
    }

    public static boolean looksBinary(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            return false;
        }
        int sampleSize = Math.min(bytes.length, 512);
        int controlCount = 0;
        for (int i = 0; i < sampleSize; i++) {
            int b = bytes[i] & 0xFF;
            if (b == 0) {
                return true;
            }
            if (b < 0x20 && b != '\t' && b != '\n' && b != '\r') {
                controlCount++;
            }
        }
        return controlCount * 100 > sampleSize * 15;
    }

    public static String maskAndFormatPayload(byte[] bytes, String contentType, Charset charset, int maxPayloadBytes) {
        if (bytes == null || bytes.length == 0) {
            return "<empty>";
        }
        if (isBinaryOrMultipartContentType(contentType) || looksBinary(bytes)) {
            return "[SKIPPED binary payload: contentType=" + sanitizeLogValue(String.valueOf(contentType))
                    + ", bytes=" + bytes.length + "]";
        }

        Charset effectiveCharset = charset != null ? charset : StandardCharsets.UTF_8;
        String text = new String(bytes, effectiveCharset);
        String mediaType = extractMediaType(contentType);
        String trimmed = text.trim();

        String masked;
        if (mediaType.contains("json") || trimmed.startsWith("{") || trimmed.startsWith("[")) {
            masked = maskJsonOrFallback(text);
        } else if ("application/x-www-form-urlencoded".equals(mediaType)) {
            masked = maskQueryString(text);
        } else {
            masked = maskTextFallback(text);
        }

        String sanitized = sanitizeLogValue(masked);
        if (maxPayloadBytes > 0 && sanitized.length() > maxPayloadBytes) {
            return sanitized.substring(0, maxPayloadBytes)
                    + "...[TRUNCATED, totalChars=" + sanitized.length() + "]";
        }
        return sanitized;
    }

    public static String sanitizeLogValue(String value) {
        if (value == null) {
            return "";
        }
        return value.replace('\r', ' ').replace('\n', ' ').replace('\t', ' ');
    }

    private static String maskJsonOrFallback(String rawJson) {
        try {
            JsonNode root = OBJECT_MAPPER.readTree(rawJson);
            if (root != null && (root.isObject() || root.isArray())) {
                maskJsonNode(root);
                return OBJECT_MAPPER.writeValueAsString(root);
            }
        } catch (Exception ignored) {
            // Fall through to regex masking when payload is truncated or malformed JSON.
        }
        return maskTextFallback(rawJson);
    }

    private static void maskJsonNode(JsonNode node) {
        if (node instanceof ObjectNode objectNode) {
            List<String> fieldNames = new java.util.ArrayList<>();
            objectNode.fieldNames().forEachRemaining(fieldNames::add);
            for (String fieldName : fieldNames) {
                JsonNode child = objectNode.get(fieldName);
                if (isSensitiveKey(fieldName)) {
                    if (child != null && !child.isNull()) {
                        objectNode.set(fieldName, TextNode.valueOf(MASK));
                    }
                } else if (child != null) {
                    maskJsonNode(child);
                }
            }
        } else if (node instanceof ArrayNode arrayNode) {
            for (JsonNode element : arrayNode) {
                maskJsonNode(element);
            }
        }
    }

    private static String maskTextFallback(String text) {
        String step1 = JSON_STRING_FIELD_PATTERN.matcher(text)
                .replaceAll("$1\"" + MASK + "\"");
        String step2 = AUTH_SCHEME_PATTERN.matcher(step1)
                .replaceAll("$1 " + MASK);
        return KEY_VALUE_PATTERN.matcher(step2)
                .replaceAll("$1=" + MASK);
    }

    private static String extractMediaType(String contentType) {
        if (contentType == null) {
            return "";
        }
        int semicolon = contentType.indexOf(';');
        String base = semicolon >= 0 ? contentType.substring(0, semicolon) : contentType;
        return base.trim().toLowerCase(Locale.ROOT);
    }

    private static String normalizeKey(String rawKey) {
        StringBuilder sb = new StringBuilder(rawKey.length());
        for (int i = 0; i < rawKey.length(); i++) {
            char c = rawKey.charAt(i);
            if (c != '-' && c != '_' && c != '.' && !Character.isWhitespace(c)) {
                sb.append(Character.toLowerCase(c));
            }
        }
        return sb.toString();
    }

    private static String urlDecodeSafe(String value) {
        try {
            return URLDecoder.decode(value, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return value;
        }
    }

    private static String truncate(String value, int maxLength) {
        if (maxLength <= 0 || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength) + "...";
    }
}
