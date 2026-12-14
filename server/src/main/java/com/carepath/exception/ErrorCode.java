package com.carepath.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

import lombok.Getter;

@Getter
public enum ErrorCode {
    UNCATEGORIZED_EXCEPTION(9999, "Uncategorized error", HttpStatus.INTERNAL_SERVER_ERROR),
    USER_EXISTED(1001, "User existed", HttpStatus.BAD_REQUEST),
    INVALID_KEY(1002, "Invalid key", HttpStatus.BAD_REQUEST),
    PASSWORD_CONFIRM_MISMATCHING(1003, "password don't matching", HttpStatus.BAD_REQUEST),
    USER_NOT_EXISTED(1004, "User not existed", HttpStatus.BAD_REQUEST),
    UNAUTHENTICATE(1005, "Unauthenticated", HttpStatus.UNAUTHORIZED),
    UNAUTHORIZED(1006, "You do not have permission", HttpStatus.FORBIDDEN),
    ACCOUNT_EMAIL_MISSING(1007, "Account does not have an email address", HttpStatus.BAD_REQUEST),
    INVALID_EMAIL_OTP(1008, "The OTP is invalid or has expired", HttpStatus.BAD_REQUEST),
    PATIENT_NOT_FOUND(1009, "Patient record not found", HttpStatus.NOT_FOUND),
    HOSPITAL_NOT_FOUND(1010, "Hospital not found", HttpStatus.NOT_FOUND),
    SERVICE_NOT_FOUND(1011, "Service not found", HttpStatus.NOT_FOUND),
    WINDOW_NOT_FOUND(1012, "Reception window not found", HttpStatus.NOT_FOUND),
    DOCTOR_NOT_FOUND(1013, "Doctor not found", HttpStatus.NOT_FOUND),
    WINDOW_NOT_OPEN(1014, "The reception window is not open for booking", HttpStatus.CONFLICT),
    CONCURRENT_UPDATE(1015, "The data has changed. Refresh and try again", HttpStatus.CONFLICT),
    WINDOW_CAPACITY_EXCEEDED(1016, "The reception window has reached its booking limit", HttpStatus.CONFLICT),
    BOOKING_POLICY_NOT_CONFIGURED(1017, "Booking policy is not configured", HttpStatus.INTERNAL_SERVER_ERROR),
    APPOINTMENT_NOT_FOUND(1018, "Appointment not found", HttpStatus.NOT_FOUND),
    APPOINTMENT_NOT_CANCELLABLE(1019, "Only booked appointments can be cancelled", HttpStatus.CONFLICT),
    CANCELLATION_CUTOFF_EXCEEDED(1020, "The deadline to cancel this appointment has passed", HttpStatus.CONFLICT),
    INVALID_CAPACITY_COUNTER(1021, "The reception window has an invalid capacity counter", HttpStatus.INTERNAL_SERVER_ERROR),
    APPOINTMENT_NOT_RESCHEDULABLE(1022, "This appointment cannot be rescheduled", HttpStatus.CONFLICT),
    INVALID_RESCHEDULE_WINDOW(1023, "Select a different reception window for the same hospital and service", HttpStatus.BAD_REQUEST),
    ACCOUNT_NOT_VERIFIED(1024, "Verify your email before booking an appointment", HttpStatus.FORBIDDEN),
    INVALID_APPOINTMENT_TRANSITION(1025, "The appointment cannot move to the requested status", HttpStatus.CONFLICT),
    INVALID_CANCELLATION_REASON(1026, "A cancellation reason of up to 255 characters is required", HttpStatus.BAD_REQUEST),
    PRIORITY_NOT_ALLOWED(1027, "Priority cannot be set for this appointment", HttpStatus.CONFLICT),
    INVALID_PRIORITY_REASON(1028, "A priority reason of up to 255 characters is required", HttpStatus.BAD_REQUEST),
    DUPLICATE_BOOKING(1029, "The patient already has an active appointment in this reception window", HttpStatus.CONFLICT),
    CHECK_IN_OUTSIDE_WINDOW(1030, "Check-in is not allowed at this time", HttpStatus.CONFLICT),
    APPOINTMENT_ALREADY_CHECKED_IN(1031, "The appointment has already been checked in", HttpStatus.CONFLICT),
    INVALID_QUEUE_ORDER(1032, "Provide each waiting queue entry for this hospital and date exactly once", HttpStatus.BAD_REQUEST),
    INVALID_QUEUE_POSITIONS(1033, "Queue positions must be assigned and unambiguous", HttpStatus.CONFLICT),
    NO_WAITING_QUEUE_ENTRY(1034, "There is no eligible waiting entry to call", HttpStatus.CONFLICT),
    QUEUE_ENTRY_NOT_FOUND(1035, "Queue entry not found", HttpStatus.NOT_FOUND),
    QUEUE_ENTRY_NOT_COMPLETABLE(1036, "Only a called or in-progress entry with an in-progress appointment can be completed", HttpStatus.CONFLICT),
    QUEUE_ENTRY_NOT_SKIPPABLE(1037, "Only a waiting or called entry with a waiting appointment can be skipped", HttpStatus.CONFLICT),
    QUEUE_ENTRY_NOT_CALLABLE(1038, "Only a waiting entry with a waiting appointment can be called", HttpStatus.CONFLICT),
    LATE_ARRIVAL_NOT_APPLICABLE(1039, "This appointment is not eligible for late-arrival handling", HttpStatus.CONFLICT),
    NO_SHOW_TOO_EARLY(1040, "The no-show deadline has not passed", HttpStatus.CONFLICT),

    NOT_FOUND(404, "DATA NOT FOUND", HttpStatus.NOT_FOUND),
    CONFLICT(409, "DATA CONFLICT", HttpStatus.CONFLICT),
    INVALID_HOSPITAL_DATA(1041, "Invalid hospital data", HttpStatus.BAD_REQUEST),
    GOOGLE_EMAIL_CHANGE_NOT_ALLOWED(1042, "Google-authenticated accounts cannot change email", HttpStatus.BAD_REQUEST),
    SELF_STAFF_DEACTIVATION_NOT_ALLOWED(1043, "You cannot deactivate your own hospital assignment", HttpStatus.CONFLICT),
    LAST_HOSPITAL_ADMIN_NOT_ALLOWED(1044, "At least one active hospital admin account must remain", HttpStatus.CONFLICT),
    PAYMENT_NOT_FOUND(1045, "Payment not found", HttpStatus.NOT_FOUND),
    PAYMENT_NOT_ALLOWED(1046, "This appointment cannot be paid right now", HttpStatus.CONFLICT),
    INVALID_WEBHOOK_SIGNATURE(1047, "Invalid webhook signature", HttpStatus.UNAUTHORIZED),
    MOCK_GATEWAY_DISABLED(1048, "Mock payment gateway is disabled", HttpStatus.NOT_FOUND),
    INSUFFICIENT_WALLET_BALANCE(1049, "The wallet balance is not enough", HttpStatus.CONFLICT),
    FEE_TIER_NOT_CONFIGURED(1050, "No fee tier covers this revenue; configure fee tiers first", HttpStatus.CONFLICT),
    INVOICE_ALREADY_EXISTS(1051, "An invoice already exists for this hospital and month", HttpStatus.CONFLICT),
    INVALID_FEE_TIERS(1052, "Fee tiers must start at 0, be contiguous, end open-ended and use rates between 0 and 100", HttpStatus.BAD_REQUEST),
    WITHDRAWAL_NOT_FOUND(1053, "Withdrawal request not found", HttpStatus.NOT_FOUND),
    INVALID_WITHDRAWAL_STATE(1054, "The withdrawal request cannot move to the requested status", HttpStatus.CONFLICT),
    WALLET_LOCKED(1055, "Withdrawals are locked for this wallet", HttpStatus.CONFLICT),
    INVOICE_NOT_FOUND(1056, "Invoice not found", HttpStatus.NOT_FOUND),
    INVALID_INVOICE_STATE(1057, "The invoice cannot move to the requested status", HttpStatus.CONFLICT),
    CANNOT_MODIFY_OWN_ACCOUNT(1058, "You cannot change the status of your own account", HttpStatus.CONFLICT),
    VNPAY_NOT_CONFIGURED(1059, "VNPay is not configured", HttpStatus.SERVICE_UNAVAILABLE),
    QUEUE_ENTRY_NOT_RESTORABLE(1060, "Only a skipped entry with a waiting appointment can be restored", HttpStatus.CONFLICT),
    ;

    private final int code;
    private final String message;
    private final HttpStatusCode statusCode;

    private ErrorCode(int code, String message, HttpStatusCode statusCode) {
        this.code = code;
        this.message = message;
        this.statusCode = statusCode;
    }

}
