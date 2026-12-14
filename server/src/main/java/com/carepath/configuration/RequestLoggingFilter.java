package com.carepath.configuration;

import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;
import org.springframework.web.util.ContentCachingResponseWrapper;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Logs HTTP requests with correlation ID, method, masked URI/query, response status, latency,
 * and (when DEBUG is enabled) masked key headers and payloads while skipping binary/large bodies.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@Slf4j
@RequiredArgsConstructor
public class RequestLoggingFilter extends OncePerRequestFilter {

    public static final String REQUEST_ID_HEADER = "X-Request-Id";
    public static final String CORRELATION_ID_HEADER = "X-Correlation-Id";
    public static final String MDC_REQUEST_ID_KEY = "requestId";

    private static final int MAX_REQUEST_ID_LENGTH = 64;
    private static final Pattern SAFE_REQUEST_ID_PATTERN = Pattern.compile("^[A-Za-z0-9._:-]+$");
    private static final AntPathMatcher PATH_MATCHER = new AntPathMatcher();

    private final RequestLoggingProperties properties;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!properties.isEnabled()) {
            return true;
        }
        String uri = request.getRequestURI();
        if (uri == null) {
            return false;
        }
        List<String> excludePaths = properties.getExcludePaths();
        if (excludePaths == null || excludePaths.isEmpty()) {
            return false;
        }
        for (String pattern : excludePaths) {
            if (pattern != null && !pattern.isBlank() && PATH_MATCHER.match(pattern.trim(), uri)) {
                return true;
            }
        }
        return false;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String requestId = resolveOrGenerateRequestId(request);
        String previousRequestId = MDC.get(MDC_REQUEST_ID_KEY);
        MDC.put(MDC_REQUEST_ID_KEY, requestId);
        response.setHeader(REQUEST_ID_HEADER, requestId);

        boolean debugEnabled = log.isDebugEnabled();
        boolean sseRequest = isSseRequest(request);
        int maxPayloadBytes = Math.max(256, properties.getMaxPayloadBytes());
        long maxWrapBytes = (long) maxPayloadBytes * 4L;

        boolean skipRequestPayload = SensitiveDataMasker.isBinaryOrMultipartContentType(request.getContentType())
                || sseRequest
                || request.getContentLengthLong() > maxWrapBytes;

        ContentCachingRequestWrapper requestWrapper = (debugEnabled && !skipRequestPayload)
                ? new ContentCachingRequestWrapper(request, maxPayloadBytes + 1)
                : null;
        ContentCachingResponseWrapper responseWrapper = (debugEnabled && !sseRequest)
                ? new ContentCachingResponseWrapper(response)
                : null;

        HttpServletRequest requestToUse = requestWrapper != null ? requestWrapper : request;
        HttpServletResponse responseToUse = responseWrapper != null ? responseWrapper : response;

        long startNanos = System.nanoTime();
        try {
            filterChain.doFilter(requestToUse, responseToUse);
        } finally {
            long latencyMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startNanos);
            int status = responseToUse.getStatus();
            byte[] responseBytes = null;
            String responseContentType = null;
            int responseContentSize = 0;

            try {
                if (responseWrapper != null) {
                    responseContentType = responseWrapper.getContentType();
                    responseContentSize = responseWrapper.getContentSize();
                    if (debugEnabled
                            && !SensitiveDataMasker.isBinaryOrMultipartContentType(responseContentType)
                            && responseContentSize > 0
                            && responseContentSize <= maxWrapBytes) {
                        responseBytes = responseWrapper.getContentAsByteArray();
                    }
                    responseWrapper.copyBodyToResponse();
                }
            } finally {
                try {
                    logCompletedRequest(
                            requestToUse,
                            requestWrapper,
                            status,
                            latencyMs,
                            requestId,
                            debugEnabled,
                            skipRequestPayload,
                            responseWrapper != null,
                            responseBytes,
                            responseContentType,
                            responseContentSize,
                            responseToUse.getCharacterEncoding(),
                            maxPayloadBytes,
                            maxWrapBytes
                    );
                } finally {
                    if (previousRequestId == null) {
                        MDC.remove(MDC_REQUEST_ID_KEY);
                    } else {
                        MDC.put(MDC_REQUEST_ID_KEY, previousRequestId);
                    }
                }
            }
        }
    }

    private void logCompletedRequest(
            HttpServletRequest request,
            ContentCachingRequestWrapper requestWrapper,
            int status,
            long latencyMs,
            String requestId,
            boolean debugEnabled,
            boolean skipRequestPayload,
            boolean responseWasWrapped,
            byte[] responseBytes,
            String responseContentType,
            int responseContentSize,
            String responseEncoding,
            int maxPayloadBytes,
            long maxWrapBytes) {

        String method = SensitiveDataMasker.sanitizeLogValue(request.getMethod());
        String uriWithQuery = buildUriWithMaskedQuery(request);

        log.info("HTTP {} {} status={} latency={}ms requestId={}",
                method, uriWithQuery, status, latencyMs, requestId);

        if (!debugEnabled) {
            return;
        }

        Map<String, String> headers = extractMaskedHeaders(request);
        String reqPayload = formatRequestPayload(request, requestWrapper, skipRequestPayload, maxPayloadBytes);
        String resPayload = formatResponsePayload(
                responseWasWrapped,
                responseBytes,
                responseContentType,
                responseContentSize,
                responseEncoding,
                maxPayloadBytes,
                maxWrapBytes
        );

        log.debug("HTTP DEBUG requestId={} method={} uri={} headers={} reqPayload={} resPayload={}",
                requestId, method, uriWithQuery, headers, reqPayload, resPayload);
    }

    private String resolveOrGenerateRequestId(HttpServletRequest request) {
        String candidate = request.getHeader(REQUEST_ID_HEADER);
        if (candidate == null || candidate.isBlank()) {
            candidate = request.getHeader(CORRELATION_ID_HEADER);
        }
        if (candidate != null) {
            String trimmed = candidate.trim();
            if (!trimmed.isEmpty()
                    && trimmed.length() <= MAX_REQUEST_ID_LENGTH
                    && SAFE_REQUEST_ID_PATTERN.matcher(trimmed).matches()) {
                return trimmed;
            }
        }
        return UUID.randomUUID().toString();
    }

    private String buildUriWithMaskedQuery(HttpServletRequest request) {
        String uri = SensitiveDataMasker.sanitizeLogValue(request.getRequestURI());
        String query = request.getQueryString();
        if (query == null || query.isEmpty()) {
            return uri;
        }
        return uri + "?" + SensitiveDataMasker.maskQueryString(query);
    }

    private Map<String, String> extractMaskedHeaders(HttpServletRequest request) {
        Enumeration<String> headerNames = request.getHeaderNames();
        if (headerNames == null) {
            return Collections.emptyMap();
        }
        Set<String> keyHeaderSet = properties.getKeyHeaders() == null
                ? Set.of()
                : properties.getKeyHeaders().stream()
                        .filter(h -> h != null && !h.isBlank())
                        .map(h -> h.trim().toLowerCase(Locale.ROOT))
                        .collect(Collectors.toSet());

        Map<String, String> result = new LinkedHashMap<>();
        while (headerNames.hasMoreElements()) {
            String name = headerNames.nextElement();
            if (name == null) {
                continue;
            }
            String lowerName = name.toLowerCase(Locale.ROOT);
            boolean include = properties.isIncludeAllHeaders()
                    || keyHeaderSet.contains(lowerName)
                    || lowerName.startsWith("x-")
                    || SensitiveDataMasker.isSensitiveKey(name);
            if (!include) {
                continue;
            }
            Enumeration<String> values = request.getHeaders(name);
            String joinedValue = values == null
                    ? ""
                    : Collections.list(values).stream().collect(Collectors.joining(", "));
            result.put(
                    SensitiveDataMasker.sanitizeLogValue(name),
                    SensitiveDataMasker.maskHeaderValue(name, joinedValue, properties.getMaxHeaderValueLength())
            );
        }
        return result;
    }

    private String formatRequestPayload(
            HttpServletRequest request,
            ContentCachingRequestWrapper requestWrapper,
            boolean skipRequestPayload,
            int maxPayloadBytes) {
        String contentType = request.getContentType();
        long contentLength = request.getContentLengthLong();
        if (skipRequestPayload) {
            if (SensitiveDataMasker.isBinaryOrMultipartContentType(contentType)) {
                return "[SKIPPED binary/multipart payload: contentType="
                        + SensitiveDataMasker.sanitizeLogValue(String.valueOf(contentType))
                        + ", contentLength=" + contentLength + "]";
            }
            return "[SKIPPED large payload: contentType="
                    + SensitiveDataMasker.sanitizeLogValue(String.valueOf(contentType))
                    + ", contentLength=" + contentLength + "]";
        }
        if (requestWrapper == null) {
            return "<empty>";
        }
        byte[] cached = requestWrapper.getContentAsByteArray();
        if (cached.length == 0) {
            if (contentLength > 0) {
                return "[not read by handler, contentLength=" + contentLength + "]";
            }
            return "<empty>";
        }
        return SensitiveDataMasker.maskAndFormatPayload(
                cached,
                contentType,
                resolveCharset(request.getCharacterEncoding()),
                maxPayloadBytes
        );
    }

    private String formatResponsePayload(
            boolean responseWasWrapped,
            byte[] responseBytes,
            String responseContentType,
            int responseContentSize,
            String responseEncoding,
            int maxPayloadBytes,
            long maxWrapBytes) {
        if (!responseWasWrapped) {
            return "<not captured>";
        }
        if (SensitiveDataMasker.isBinaryOrMultipartContentType(responseContentType)) {
            return "[SKIPPED binary payload: contentType="
                    + SensitiveDataMasker.sanitizeLogValue(String.valueOf(responseContentType))
                    + ", bytes=" + responseContentSize + "]";
        }
        if (responseContentSize > maxWrapBytes) {
            return "[SKIPPED large payload: contentType="
                    + SensitiveDataMasker.sanitizeLogValue(String.valueOf(responseContentType))
                    + ", bytes=" + responseContentSize + "]";
        }
        if (responseBytes == null || responseBytes.length == 0) {
            return "<empty>";
        }
        return SensitiveDataMasker.maskAndFormatPayload(
                responseBytes,
                responseContentType,
                resolveCharset(responseEncoding),
                maxPayloadBytes
        );
    }

    private static boolean isSseRequest(HttpServletRequest request) {
        String accept = request.getHeader("Accept");
        return accept != null && accept.toLowerCase(Locale.ROOT).contains(MediaType.TEXT_EVENT_STREAM_VALUE);
    }

    private static Charset resolveCharset(String encoding) {
        if (encoding == null || encoding.isBlank()) {
            return StandardCharsets.UTF_8;
        }
        try {
            return Charset.forName(encoding);
        } catch (Exception e) {
            return StandardCharsets.UTF_8;
        }
    }
}
