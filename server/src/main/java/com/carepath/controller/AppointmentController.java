package com.carepath.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.contracts.IBookingService;
import com.carepath.contracts.IBookingService.Appointment;
import com.carepath.contracts.ICheckInQueueService;
import com.carepath.contracts.ICheckInQueueService.CheckIn;
import com.carepath.dto.request.CancelAppointmentRequest;
import com.carepath.dto.request.CheckInRequest;
import com.carepath.dto.request.CreateBookingRequest;
import com.carepath.dto.request.RescheduleAppointmentRequest;
import com.carepath.dto.response.ApiResponse;
import com.carepath.entities.enums.CheckInMethod;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/appointments")
public class AppointmentController {
    private final IBookingService bookingService;
    private final ICheckInQueueService checkInService;

    @GetMapping
    public ApiResponse<List<Appointment>> getMyAppointments(@AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        return ApiResponse.<List<Appointment>>builder()
                .result(bookingService.getAppointmentsForAccount(accountId))
                .build();
    }

    @GetMapping("/{appointmentId}")
    public ApiResponse<Appointment> getMyAppointment(@PathVariable("appointmentId") String appointmentId,
            @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        return ApiResponse.<Appointment>builder()
                .result(bookingService.getAppointmentForAccount(appointmentId, accountId))
                .build();
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Appointment>> createBooking(
            @Valid @RequestBody CreateBookingRequest request, @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        Appointment appointment = bookingService.createOnlineBookingForAccount(accountId, request.windowId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<Appointment>builder().result(appointment).build());
    }

    @PostMapping("/{appointmentId}/check-in")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CheckIn> checkIn(@PathVariable("appointmentId") String appointmentId,
            @Valid @RequestBody(required = false) CheckInRequest request, @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        bookingService.getAppointmentForAccount(appointmentId, accountId);
        String note = request == null ? null : request.note();
        CheckIn result = checkInService.checkIn(appointmentId, CheckInMethod.SELF, null, note);
        return ApiResponse.<CheckIn>builder().result(result).build();
    }

    @PostMapping("/{appointmentId}/cancel")
    public ApiResponse<Appointment> cancelAppointment(@PathVariable("appointmentId") String appointmentId,
            @Valid @RequestBody(required = false) CancelAppointmentRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        String reason = request == null ? null : request.reason();
        Appointment appointment = bookingService.cancelAppointment(appointmentId, reason, accountId);
        return ApiResponse.<Appointment>builder().result(appointment).build();
    }

    @PostMapping("/{appointmentId}/reschedule")
    public ApiResponse<Appointment> rescheduleAppointment(@PathVariable("appointmentId") String appointmentId,
            @Valid @RequestBody RescheduleAppointmentRequest request, @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        Appointment appointment = bookingService.rescheduleAppointment(
                appointmentId, request.newWindowId().toString(), accountId);
        return ApiResponse.<Appointment>builder().result(appointment).build();
    }
}
