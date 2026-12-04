package com.carepath.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IAppointmentLifecycleService;
import com.carepath.contracts.IAppointmentLifecycleService.AppointmentStatusHistory;
import com.carepath.contracts.IBookingService;
import com.carepath.contracts.IBookingService.Appointment;
import com.carepath.contracts.ICheckInQueueService;
import com.carepath.contracts.ICheckInQueueService.CheckIn;
import com.carepath.dto.request.CancelAppointmentRequest;
import com.carepath.dto.request.CheckInRequest;
import com.carepath.dto.request.HandleLateArrivalRequest;
import com.carepath.dto.request.SetAppointmentPriorityRequest;
import com.carepath.dto.request.TransitionAppointmentRequest;
import com.carepath.dto.response.ApiResponse;
import com.carepath.entities.enums.CheckInMethod;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/hospitals/{hospitalId}/appointments/{appointmentId}")
public class HospitalAppointmentController {
    private final IAppointmentLifecycleService lifecycleService;
    private final IBookingService bookingService;
    private final ICheckInQueueService checkInService;
    private final HospitalAccess hospitalAccess;

    @PatchMapping("/status")
    public ApiResponse<Appointment> transition(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("appointmentId") String appointmentId,
            @Valid @RequestBody TransitionAppointmentRequest request) {
        Appointment appointment = lifecycleService.transition(
                hospitalId, appointmentId, request.toStatus(), request.note());
        return ApiResponse.<Appointment>builder().result(appointment).build();
    }

    @GetMapping("/history")
    public ApiResponse<List<AppointmentStatusHistory>> getHistory(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("appointmentId") String appointmentId) {
        return ApiResponse.<List<AppointmentStatusHistory>>builder()
                .result(lifecycleService.getHistory(hospitalId, appointmentId))
                .build();
    }

    @PatchMapping("/priority")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setPriority(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("appointmentId") String appointmentId,
            @Valid @RequestBody SetAppointmentPriorityRequest request) {
        lifecycleService.setPriority(hospitalId, appointmentId, request.priority(), request.reason());
    }

    @PostMapping("/check-in")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CheckIn> checkIn(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("appointmentId") String appointmentId,
            @Valid @RequestBody(required = false) CheckInRequest request, @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        UUID staffId = hospitalAccess.requireAppointmentStaff(hospitalId, accountId).getId();
        String note = request == null ? null : request.note();
        CheckIn result = checkInService.checkIn(appointmentId, CheckInMethod.STAFF, staffId.toString(), note, accountId);
        return ApiResponse.<CheckIn>builder().result(result).build();
    }

    @PostMapping("/late-arrival")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void handleLateArrival(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("appointmentId") String appointmentId,
            @Valid @RequestBody HandleLateArrivalRequest request) {
        checkInService.handleLateArrival(hospitalId, appointmentId, request.action());
    }

    @PostMapping("/cancel")
    public ApiResponse<Appointment> cancelAppointment(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("appointmentId") String appointmentId,
            @Valid @RequestBody CancelAppointmentRequest request) {
        Appointment appointment = bookingService.cancelAppointmentByStaff(
                hospitalId, appointmentId, request.reason());
        return ApiResponse.<Appointment>builder().result(appointment).build();
    }
}
