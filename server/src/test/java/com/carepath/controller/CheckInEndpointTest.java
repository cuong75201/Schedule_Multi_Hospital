package com.carepath.controller;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IAppointmentLifecycleService;
import com.carepath.contracts.IBookingService;
import com.carepath.contracts.ICheckInQueueService;
import com.carepath.entities.HospitalStaffEntity;
import com.carepath.entities.enums.CheckInMethod;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.exception.GlobalExceptionHandler;

class CheckInEndpointTest {
    private static final String LATE_ARRIVAL_PATH = "/api/hospitals/{hospitalId}/appointments/{appointmentId}/late-arrival";
    private final UUID accountId = UUID.randomUUID();
    private final UUID appointmentId = UUID.randomUUID();
    private final UUID hospitalId = UUID.randomUUID();
    private final ICheckInQueueService checkIns = mock(ICheckInQueueService.class);
    private final HospitalAccess hospitalAccess = mock(HospitalAccess.class);
    private final IBookingService bookings = mock(IBookingService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(
            new AppointmentController(bookings, checkIns),
            new HospitalAppointmentController(mock(IAppointmentLifecycleService.class), bookings, checkIns, hospitalAccess))
            .setControllerAdvice(new GlobalExceptionHandler())
            .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                @Override
                public boolean supportsParameter(MethodParameter parameter) {
                    return parameter.getParameterType() == Jwt.class;
                }

                @Override
                public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer container,
                        NativeWebRequest request, WebDataBinderFactory binderFactory) {
                    return Jwt.withTokenValue("test").header("alg", "HS256")
                            .subject(accountId.toString()).claim("accountType", "USER").build();
                }
            }).build();

    @Test
    void patientCanCheckInWithoutBody() throws Exception {
        mvc.perform(post("/api/appointments/{appointmentId}/check-in", appointmentId))
                .andExpect(status().isCreated());

        var calls = inOrder(bookings, checkIns);
        calls.verify(bookings).getAppointmentForAccount(appointmentId.toString(), accountId);
        calls.verify(checkIns).checkIn(appointmentId.toString(), CheckInMethod.SELF, null, null);
        verifyNoInteractions(hospitalAccess);
    }

    @Test
    void rejectsSelfCheckInWhenAppointmentDoesNotBelongToAccount() throws Exception {
        when(bookings.getAppointmentForAccount(appointmentId.toString(), accountId))
                .thenThrow(new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));

        mvc.perform(post("/api/appointments/{appointmentId}/check-in", appointmentId))
                .andExpect(status().isNotFound());

        verifyNoInteractions(checkIns);
    }

    @Test
    void staffCheckInUsesStaffIdResolvedFromJwtAndHospital() throws Exception {
        UUID staffId = UUID.randomUUID();
        when(hospitalAccess.requireAppointmentStaff(hospitalId, accountId))
                .thenReturn(HospitalStaffEntity.builder().id(staffId).build());

        mvc.perform(post("/api/hospitals/{hospitalId}/appointments/{appointmentId}/check-in", hospitalId, appointmentId)
                .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"Da tiep nhan\"}"))
                .andExpect(status().isCreated());

        verify(checkIns).checkIn(appointmentId.toString(), CheckInMethod.STAFF, staffId.toString(), "Da tiep nhan");
    }

    @Test
    void rejectsNoteLongerThan255Characters() throws Exception {
        mvc.perform(post("/api/appointments/{appointmentId}/check-in", appointmentId)
                .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"" + "a".repeat(256) + "\"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(checkIns);
    }

    @Test
    void staffCanSubmitLateArrivalAction() throws Exception {
        mvc.perform(post(LATE_ARRIVAL_PATH, hospitalId, appointmentId)
                .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"MOVE_TO_END\"}"))
                .andExpect(status().isNoContent());

        verify(checkIns).handleLateArrival(hospitalId, appointmentId.toString(), "MOVE_TO_END");
    }

    @Test
    void rejectsUnsupportedLateArrivalAction() throws Exception {
        mvc.perform(post(LATE_ARRIVAL_PATH, hospitalId, appointmentId)
                .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"NO_SHOW\"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(checkIns);
    }
}
