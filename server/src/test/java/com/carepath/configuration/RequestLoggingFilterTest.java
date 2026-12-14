package com.carepath.configuration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

class RequestLoggingFilterTest {

    private Logger filterLogger;
    private Level originalLevel;
    private ListAppender<ILoggingEvent> appender;

    @BeforeEach
    void setUp() {
        filterLogger = (Logger) LoggerFactory.getLogger(RequestLoggingFilter.class);
        originalLevel = filterLogger.getLevel();
        appender = new ListAppender<>();
        appender.start();
        filterLogger.addAppender(appender);
    }

    @AfterEach
    void tearDown() {
        filterLogger.detachAppender(appender);
        filterLogger.setLevel(originalLevel);
        MDC.clear();
    }

    @Test
    void generatesCorrelationIdSetsResponseHeaderAndLogsSummaryAtInfo() throws Exception {
        filterLogger.setLevel(Level.INFO);
        RequestLoggingFilter filter = new RequestLoggingFilter(new RequestLoggingProperties());

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/hospitals");
        request.setQueryString("page=1&apiKey=secret-api-key");
        MockHttpServletResponse response = new MockHttpServletResponse();

        String[] mdcInsideChain = new String[1];
        MockFilterChain chain = new MockFilterChain(new HttpServlet() {
            @Override
            protected void service(HttpServletRequest req, HttpServletResponse res) {
                mdcInsideChain[0] = MDC.get(RequestLoggingFilter.MDC_REQUEST_ID_KEY);
                res.setStatus(200);
            }
        });

        filter.doFilter(request, response, chain);

        String responseRequestId = response.getHeader(RequestLoggingFilter.REQUEST_ID_HEADER);
        assertNotNull(responseRequestId);
        assertEquals(responseRequestId, mdcInsideChain[0]);
        assertNull(MDC.get(RequestLoggingFilter.MDC_REQUEST_ID_KEY));

        List<ILoggingEvent> events = appender.list;
        assertEquals(1, events.size());
        assertEquals(Level.INFO, events.get(0).getLevel());
        String message = events.get(0).getFormattedMessage();
        assertTrue(message.contains("GET /api/hospitals?page=1&apiKey=***"));
        assertTrue(message.contains("status=200"));
        assertTrue(message.contains("latency="));
        assertTrue(message.contains("requestId=" + responseRequestId));
    }

    @Test
    void reusesValidIncomingRequestIdAndRejectsUnsafeHeader() throws Exception {
        filterLogger.setLevel(Level.INFO);
        RequestLoggingFilter filter = new RequestLoggingFilter(new RequestLoggingProperties());

        MockHttpServletRequest validRequest = new MockHttpServletRequest("GET", "/api/services");
        validRequest.addHeader(RequestLoggingFilter.REQUEST_ID_HEADER, "req-trace-123");
        MockHttpServletResponse validResponse = new MockHttpServletResponse();

        filter.doFilter(validRequest, validResponse, new MockFilterChain());
        assertEquals("req-trace-123", validResponse.getHeader(RequestLoggingFilter.REQUEST_ID_HEADER));

        MockHttpServletRequest unsafeRequest = new MockHttpServletRequest("GET", "/api/services");
        unsafeRequest.addHeader(RequestLoggingFilter.REQUEST_ID_HEADER, "bad\nid\ninjection");
        MockHttpServletResponse unsafeResponse = new MockHttpServletResponse();

        filter.doFilter(unsafeRequest, unsafeResponse, new MockFilterChain());
        String regenerated = unsafeResponse.getHeader(RequestLoggingFilter.REQUEST_ID_HEADER);
        assertNotNull(regenerated);
        assertNotEquals("bad\nid\ninjection", regenerated);
        assertFalse(regenerated.contains("\n"));
    }

    @Test
    void logsMaskedHeadersAndPayloadsWhenDebugEnabledAndPreservesResponseBody() throws Exception {
        filterLogger.setLevel(Level.DEBUG);
        RequestLoggingFilter filter = new RequestLoggingFilter(new RequestLoggingProperties());

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/login");
        request.setContentType("application/json");
        request.setContent("{\"username\":\"admin\",\"password\":\"SuperSecret123\"}".getBytes(StandardCharsets.UTF_8));
        request.addHeader("Content-Type", "application/json");
        request.addHeader("Authorization", "Bearer my-jwt-secret");
        request.addHeader("Cookie", "SESSION=abc123");
        request.addHeader("X-Api-Key", "api-key-secret");
        MockHttpServletResponse response = new MockHttpServletResponse();

        MockFilterChain chain = new MockFilterChain(new HttpServlet() {
            @Override
            protected void service(HttpServletRequest req, HttpServletResponse res) throws java.io.IOException {
                req.getInputStream().readAllBytes();
                res.setStatus(200);
                res.setContentType("application/json");
                res.getWriter().write("{\"result\":{\"token\":\"issued-jwt-token\",\"authenticated\":true}}");
            }
        });

        filter.doFilter(request, response, chain);

        // Client still receives full unmasked response body
        assertEquals("{\"result\":{\"token\":\"issued-jwt-token\",\"authenticated\":true}}",
                response.getContentAsString());

        assertEquals(2, appender.list.size());
        String debugMsg = appender.list.get(1).getFormattedMessage();
        assertEquals(Level.DEBUG, appender.list.get(1).getLevel());
        assertTrue(debugMsg.contains("Authorization=Bearer ***"));
        assertTrue(debugMsg.contains("Cookie=***"));
        assertTrue(debugMsg.contains("X-Api-Key=***"));
        assertTrue(debugMsg.contains("\"username\":\"admin\""));
        assertTrue(debugMsg.contains("\"password\":\"***\""));
        assertTrue(debugMsg.contains("\"token\":\"***\""));
        assertFalse(debugMsg.contains("SuperSecret123"));
        assertFalse(debugMsg.contains("my-jwt-secret"));
        assertFalse(debugMsg.contains("abc123"));
        assertFalse(debugMsg.contains("api-key-secret"));
        assertFalse(debugMsg.contains("issued-jwt-token"));
    }

    @Test
    void skipsBinaryRequestAndResponsePayloadsWhenDebugging() throws Exception {
        filterLogger.setLevel(Level.DEBUG);
        RequestLoggingFilter filter = new RequestLoggingFilter(new RequestLoggingProperties());

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/files/upload");
        request.setContentType("multipart/form-data; boundary=----123");
        request.setContent(new byte[] { 1, 2, 3, 4 });
        MockHttpServletResponse response = new MockHttpServletResponse();

        byte[] pdfBytes = new byte[] { 0x25, 0x50, 0x44, 0x46, 0x00, 0x10 };
        MockFilterChain chain = new MockFilterChain(new HttpServlet() {
            @Override
            protected void service(HttpServletRequest req, HttpServletResponse res) throws java.io.IOException {
                res.setStatus(200);
                res.setContentType("application/pdf");
                res.getOutputStream().write(pdfBytes);
            }
        });

        filter.doFilter(request, response, chain);

        assertEquals(pdfBytes.length, response.getContentAsByteArray().length);
        String debugMsg = appender.list.get(1).getFormattedMessage();
        assertTrue(debugMsg.contains("reqPayload=[SKIPPED binary/multipart payload"));
        assertTrue(debugMsg.contains("resPayload=[SKIPPED binary payload"));
    }

    @Test
    void skipsExcludedPaths() throws Exception {
        filterLogger.setLevel(Level.INFO);
        RequestLoggingFilter filter = new RequestLoggingFilter(new RequestLoggingProperties());

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/favicon.ico");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, new MockFilterChain());

        assertTrue(appender.list.isEmpty());
    }
}
