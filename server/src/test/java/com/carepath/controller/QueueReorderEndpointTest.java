package com.carepath.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.carepath.contracts.ICheckInQueueService;
import com.carepath.contracts.ICheckInQueueService.QueueEntry;
import com.carepath.entities.enums.QueueStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.exception.GlobalExceptionHandler;

class QueueReorderEndpointTest {
    private static final String PATH = "/api/hospitals/{hospitalId}/queue/reorder";
    private static final String CALL_NEXT_PATH = "/api/hospitals/{hospitalId}/queue/call-next";
    private final UUID hospitalId = UUID.randomUUID();
    private final ICheckInQueueService service = mock(ICheckInQueueService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new HospitalQueueController(service))
            .setControllerAdvice(new GlobalExceptionHandler()).build();

    @Test
    void returnsPositionsFromServiceWithoutRenumbering() throws Exception {
        String queueEntryId = UUID.randomUUID().toString();
        ZonedDateTime date = ZonedDateTime.parse("2026-12-02T00:00:00+07:00");
        QueueEntry entry = new QueueEntry(queueEntryId, UUID.randomUUID().toString(), hospitalId.toString(),
                date, 5, QueueStatus.WAITING, false, date, date);
        when(service.reorderQueue(eq(hospitalId.toString()), any(ZonedDateTime.class), eq(List.of(queueEntryId))))
                .thenAnswer(invocation -> {
                    ZonedDateTime requestDate = invocation.getArgument(1);
                    org.junit.jupiter.api.Assertions.assertEquals(date.toInstant(), requestDate.toInstant());
                    return List.of(entry);
                });

        mvc.perform(patch(PATH, hospitalId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"queueDate":"2026-12-02T00:00:00+07:00","orderedIds":["%s"]}
                        """.formatted(queueEntryId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].id").value(queueEntryId))
                .andExpect(jsonPath("$.result[0].queuePosition").value(5));
    }

    @Test
    void rejectsMissingOrder() throws Exception {
        mvc.perform(patch(PATH, hospitalId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"queueDate\":\"2026-12-02T00:00:00+07:00\"}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test
    void returnsForbiddenWhenServiceDeniesAccess() throws Exception {
        when(service.reorderQueue(eq(hospitalId.toString()), any(ZonedDateTime.class), eq(List.of())))
                .thenThrow(new AppException(ErrorCode.UNAUTHORIZED));
        mvc.perform(patch(PATH, hospitalId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"queueDate\":\"2026-12-02T00:00:00+07:00\",\"orderedIds\":[]}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void callNextReturnsCalledEntry() throws Exception {
        ZonedDateTime date = ZonedDateTime.parse("2026-12-02T00:00:00+07:00");
        String entryId = UUID.randomUUID().toString();
        when(service.callNext(eq(hospitalId.toString()), any(ZonedDateTime.class)))
                .thenReturn(new QueueEntry(entryId, UUID.randomUUID().toString(), hospitalId.toString(),
                        date, 5, QueueStatus.CALLED, false, date, date));

        mvc.perform(post(CALL_NEXT_PATH, hospitalId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"queueDate\":\"2026-12-02T00:00:00+07:00\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.id").value(entryId))
                .andExpect(jsonPath("$.result.status").value("CALLED"));
    }

    @Test
    void callNextRejectsMissingQueueDate() throws Exception {
        mvc.perform(post(CALL_NEXT_PATH, hospitalId).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test
    void callByPositionReturnsCalledEntry() throws Exception {
        ZonedDateTime date = ZonedDateTime.parse("2026-12-02T00:00:00+07:00");
        String entryId = UUID.randomUUID().toString();
        when(service.callByPosition(eq(hospitalId), any(ZonedDateTime.class), eq(5)))
                .thenReturn(new QueueEntry(entryId, UUID.randomUUID().toString(), hospitalId.toString(),
                        date, 5, QueueStatus.CALLED, false, date, date));

        mvc.perform(post("/api/hospitals/{hospitalId}/queue/call-by-position", hospitalId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"queueDate\":\"2026-12-02T00:00:00+07:00\",\"position\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("CALLED"))
                .andExpect(jsonPath("$.result.queuePosition").value(5));
    }

    @Test
    void callByPositionRejectsNonPositivePosition() throws Exception {
        mvc.perform(post("/api/hospitals/{hospitalId}/queue/call-by-position", hospitalId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"queueDate\":\"2026-12-02T00:00:00+07:00\",\"position\":0}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test
    void skipReturnsSkippedEntryWithoutRequestBody() throws Exception {
        ZonedDateTime date = ZonedDateTime.parse("2026-12-02T00:00:00+07:00");
        String entryId = UUID.randomUUID().toString();
        when(service.skipQueueEntry(hospitalId, entryId))
                .thenReturn(new QueueEntry(entryId, UUID.randomUUID().toString(), hospitalId.toString(),
                        date, 5, QueueStatus.SKIPPED, false, date, date));

        mvc.perform(post("/api/hospitals/{hospitalId}/queue/{queueEntryId}/skip", hospitalId, entryId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("SKIPPED"));
    }

    @Test
    void restoreReturnsWaitingEntryWithoutRequestBody() throws Exception {
        ZonedDateTime date = ZonedDateTime.parse("2026-12-02T00:00:00+07:00");
        String entryId = UUID.randomUUID().toString();
        when(service.restoreQueueEntry(hospitalId, entryId))
                .thenReturn(new QueueEntry(entryId, UUID.randomUUID().toString(), hospitalId.toString(),
                        date, 6, QueueStatus.WAITING, false, date, date));

        mvc.perform(post("/api/hospitals/{hospitalId}/queue/{queueEntryId}/restore", hospitalId, entryId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("WAITING"))
                .andExpect(jsonPath("$.result.queuePosition").value(6));
    }

    @Test
    void completeReturnsDoneEntryWithoutRequestBody() throws Exception {
        ZonedDateTime date = ZonedDateTime.parse("2026-12-02T00:00:00+07:00");
        String entryId = UUID.randomUUID().toString();
        when(service.completeQueueEntry(hospitalId, entryId))
                .thenReturn(new QueueEntry(entryId, UUID.randomUUID().toString(), hospitalId.toString(),
                        date, 5, QueueStatus.DONE, false, date, date));

        mvc.perform(post("/api/hospitals/{hospitalId}/queue/{queueEntryId}/complete", hospitalId, entryId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.id").value(entryId))
                .andExpect(jsonPath("$.result.status").value("DONE"));
    }
}
