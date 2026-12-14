package com.carepath.configuration;

import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import lombok.Data;

/**
 * Configuration properties for HTTP request/response logging.
 */
@Component
@ConfigurationProperties(prefix = "app.logging.request")
@Data
public class RequestLoggingProperties {

    private boolean enabled = true;

    private int maxPayloadBytes = 4096;

    private int maxHeaderValueLength = 512;

    private boolean includeAllHeaders = false;

    private List<String> excludePaths = List.of("/favicon.ico");

    private List<String> keyHeaders = List.of(
            "Host",
            "Content-Type",
            "Content-Length",
            "Accept",
            "User-Agent",
            "Origin",
            "Referer",
            "X-Forwarded-For",
            "X-Real-IP",
            "X-Request-Id",
            "X-Correlation-Id"
    );
}
