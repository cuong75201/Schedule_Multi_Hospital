package com.carepath.exception;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import com.carepath.dto.response.ApiResponse;

import jakarta.persistence.OptimisticLockException;
import lombok.extern.slf4j.Slf4j;

@ControllerAdvice
@Slf4j
public class GlobalExceptionHandler {
    @ExceptionHandler(value = Exception.class)
    ResponseEntity<ApiResponse> handleRuntimeException(RuntimeException exception) {
        log.error("Exception: ", exception);
        ApiResponse response = new ApiResponse<>();
        response.setStatus_code(ErrorCode.UNCATEGORIZED_EXCEPTION.getCode());
        response.setMessage(ErrorCode.UNCATEGORIZED_EXCEPTION.getMessage());

        return ResponseEntity.badRequest().body(response);
    }

    @ExceptionHandler(value = AppException.class)
    ResponseEntity<ApiResponse> handleAppException(AppException exception) {
        ErrorCode errorCode = exception.getErrorCode();
        ApiResponse apiResponse = new ApiResponse();

        apiResponse.setStatus_code(errorCode.getCode());
        apiResponse.setMessage(errorCode.getMessage());

        return ResponseEntity.status(errorCode.getStatusCode()).body(apiResponse);
    }

    @ExceptionHandler(value = MethodArgumentNotValidException.class)
    ResponseEntity<ApiResponse> handleValidation(MethodArgumentNotValidException exception) {
        log.error("Exception type={}", exception);
        List<Map<String, String>> errors = new ArrayList<>();
        for (var fieldError : exception.getBindingResult().getFieldErrors()) {
            Map<String, String> error = new LinkedHashMap<>();
            error.put("field", fieldError.getField());
            error.put("message", fieldError.getDefaultMessage());
            errors.add(error);
        }
        ErrorCode errorCode = ErrorCode.INVALID_KEY;

        return ResponseEntity.badRequest().body(ApiResponse.<List<Map<String, String>>>builder()
                .status_code(errorCode.getCode()).message(errorCode.getMessage()).result(errors).build());
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiResponse<List<Map<String, String>>>> handleTypeMismatch(
            MethodArgumentTypeMismatchException exception) {
        String message = LocalDate.class.equals(exception.getRequiredType())
                ? "Ngày không hợp lệ. Dùng định dạng YYYY-MM-DD."
                : "Giá trị không đúng định dạng.";
        List<Map<String, String>> errors = List.of(Map.of("field", exception.getName(), "message", message));
        ErrorCode errorCode = ErrorCode.INVALID_KEY;
        return ResponseEntity.status(errorCode.getStatusCode()).body(ApiResponse.<List<Map<String, String>>>builder()
                .status_code(errorCode.getCode()).message(errorCode.getMessage()).result(errors).build());
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<ApiResponse<List<Map<String, String>>>> handleMethodValidation(
            HandlerMethodValidationException exception) {
        if (exception.isForReturnValue()) {
            ErrorCode errorCode = ErrorCode.UNCATEGORIZED_EXCEPTION;
            log.error("Controller return value failed validation", exception);
            return ResponseEntity.status(errorCode.getStatusCode()).body(ApiResponse.<List<Map<String, String>>>builder()
                    .status_code(errorCode.getCode()).message(errorCode.getMessage()).build());
        }

        ErrorCode errorCode = ErrorCode.INVALID_KEY;
        List<Map<String, String>> errors = new ArrayList<>();
        for (var validation : exception.getParameterValidationResults()) {
            var parameter = validation.getMethodParameter();
            var requestParam = parameter.getParameterAnnotation(RequestParam.class);
            String field = requestParam == null ? "" : requestParam.name();
            if (field.isEmpty() && requestParam != null) field = requestParam.value();
            if (field.isEmpty()) field = parameter.getParameterName();
            if (field == null) field = "arg" + parameter.getParameterIndex();

            for (var error : validation.getResolvableErrors()) {
                String message = error.getDefaultMessage();
                errors.add(Map.of("field", field, "message", message == null ? errorCode.getMessage() : message));
            }
        }

            return ResponseEntity.status(errorCode.getStatusCode()).body(ApiResponse.<List<Map<String, String>>>builder()
                .status_code(errorCode.getCode()).message(errorCode.getMessage()).result(errors).build());
    }

    @ExceptionHandler(value = AccessDeniedException.class)
    ResponseEntity<ApiResponse> handleAccessDenied(AccessDeniedException exception) {
        ErrorCode errorCode = ErrorCode.UNAUTHORIZED;
        return ResponseEntity.status(errorCode.getStatusCode())
                .body(ApiResponse.builder()
                        .status_code(errorCode.getCode())
                        .message(errorCode.getMessage())
                        .build());
    }

}
