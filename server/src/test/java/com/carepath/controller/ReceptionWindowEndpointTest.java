package com.carepath.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.carepath.contracts.IReceptionCapacityService;
import com.carepath.contracts.IReceptionCapacityService.HospitalReceptionWindow;
import com.carepath.contracts.IReceptionCapacityService.ReceptionWindowDraft;
import com.carepath.entities.enums.WindowStatus;
import com.carepath.exception.GlobalExceptionHandler;

class ReceptionWindowEndpointTest {
    private final UUID hospitalId = UUID.randomUUID();
    private final UUID serviceId = UUID.randomUUID();
    private final UUID scheduleId = UUID.randomUUID();
    private final UUID windowId = UUID.randomUUID();
    private final LocalDate date = LocalDate.of(2026, 12, 20);
    private final ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");

    private final IReceptionCapacityService capacityService = mock(IReceptionCapacityService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new ReceptionWindowController(capacityService))
            .setControllerAdvice(new GlobalExceptionHandler())
            .build();

    @Test
    void listsHospitalWindowsByDateAndOptionalService() throws Exception {
        when(capacityService.listHospitalWindows(hospitalId, date, serviceId))
                .thenReturn(List.of(sampleWindow(WindowStatus.OPEN, 2, 8)));

        mvc.perform(get("/api/hospitals/{hospitalId}/reception-windows", hospitalId)
                        .param("date", "2026-12-20")
                        .param("serviceId", serviceId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].serviceCode").value("KHAM-NOI"))
                .andExpect(jsonPath("$.result[0].bookedCount").value(2))
                .andExpect(jsonPath("$.result[0].available").value(8));
    }

    @Test
    void generatesDraftFromSchedule() throws Exception {
        var draft = new ReceptionWindowDraft(
                hospitalId.toString(), null, serviceId.toString(), UUID.randomUUID().toString(),
                scheduleId.toString(), date.atStartOfDay(zone),
                date.atTime(8, 0).atZone(zone), date.atTime(11, 0).atZone(zone), 6, 1);
        when(capacityService.generateReceptionWindows(hospitalId, scheduleId, serviceId)).thenReturn(draft);

        mvc.perform(get("/api/hospitals/{hospitalId}/reception-windows/draft", hospitalId)
                        .param("scheduleId", scheduleId.toString())
                        .param("serviceId", serviceId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.suggestedCapacity").value(6))
                .andExpect(jsonPath("$.result.suggestedOverbookingLimit").value(1));
    }

    @Test
    void createsSingleWindowAndRejectsInvalidCapacity() throws Exception {
        when(capacityService.createHospitalWindow(
                hospitalId, serviceId, null, date, LocalTime.of(8, 30), LocalTime.of(9, 0), 10, null))
                .thenReturn(sampleWindow(WindowStatus.OPEN, 0, 10));

        mvc.perform(post("/api/hospitals/{hospitalId}/reception-windows", hospitalId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "serviceId": "%s",
                                  "windowDate": "2026-12-20",
                                  "startTime": "08:30",
                                  "endTime": "09:00",
                                  "capacity": 10
                                }
                                """.formatted(serviceId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.status").value("OPEN"));

        mvc.perform(post("/api/hospitals/{hospitalId}/reception-windows", hospitalId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "serviceId": "%s",
                                  "windowDate": "2026-12-20",
                                  "startTime": "08:30",
                                  "endTime": "09:00",
                                  "capacity": 0
                                }
                                """.formatted(serviceId)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createsBatchWindowsFromSchedule() throws Exception {
        when(capacityService.generateBatchWindowsFromSchedule(hospitalId, scheduleId, serviceId, 30, 5, 1))
                .thenReturn(List.of(sampleWindow(WindowStatus.OPEN, 0, 6)));

        mvc.perform(post("/api/hospitals/{hospitalId}/reception-windows/batch", hospitalId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "scheduleId": "%s",
                                  "serviceId": "%s",
                                  "slotDurationMin": 30,
                                  "capacityPerSlot": 5,
                                  "overbookingLimitPerSlot": 1
                                }
                                """.formatted(scheduleId, serviceId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result[0].id").value(windowId.toString()));
    }

    @Test
    void updatesCapacityClosesAndReopensWindow() throws Exception {
        when(capacityService.updateHospitalWindowCapacity(hospitalId, windowId, 12, 2))
                .thenReturn(sampleWindow(WindowStatus.OPEN, 2, 12));
        when(capacityService.closeHospitalWindow(hospitalId, windowId, "Bảo trì"))
                .thenReturn(sampleWindow(WindowStatus.CLOSED, 2, 0));
        when(capacityService.reopenHospitalWindow(hospitalId, windowId))
                .thenReturn(sampleWindow(WindowStatus.OPEN, 2, 10));

        mvc.perform(patch("/api/hospitals/{hospitalId}/reception-windows/{windowId}/capacity", hospitalId, windowId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"capacity": 12, "overbookingLimit": 2}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.available").value(12));

        mvc.perform(patch("/api/hospitals/{hospitalId}/reception-windows/{windowId}/close", hospitalId, windowId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"reason": "Bảo trì"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("CLOSED"));

        mvc.perform(patch("/api/hospitals/{hospitalId}/reception-windows/{windowId}/close", hospitalId, windowId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"reason": "   "}
                                """))
                .andExpect(status().isBadRequest());

        mvc.perform(patch("/api/hospitals/{hospitalId}/reception-windows/{windowId}/reopen", hospitalId, windowId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("OPEN"));

        verify(capacityService).reopenHospitalWindow(eq(hospitalId), eq(windowId));
    }

    @Test
    void keepsPublicEndpointsWorking() throws Exception {
        when(capacityService.listOpenWindows(hospitalId.toString(), serviceId.toString(), LocalDate.now().plusDays(1)))
                .thenReturn(List.of());

        mvc.perform(get("/api/reception-windows/hospitals/{hospitalId}/services/{serviceId}/reception-windows",
                        hospitalId, serviceId)
                        .param("date", LocalDate.now().plusDays(1).toString()))
                .andExpect(status().isOk());

        verifyNoInteractions(mock(IReceptionCapacityService.class));
        verify(capacityService).listOpenWindows(any(), any(), any());
    }

    private HospitalReceptionWindow sampleWindow(WindowStatus status, int booked, int available) {
        ZonedDateTime start = date.atTime(8, 30).atZone(zone);
        ZonedDateTime end = date.atTime(9, 0).atZone(zone);
        return new HospitalReceptionWindow(
                windowId.toString(), hospitalId.toString(), null, "Nội tổng quát",
                serviceId.toString(), "KHAM-NOI", "Khám nội", null, null, null,
                date, start, end, 10, 0, booked, available, status, start, end);
    }
}
