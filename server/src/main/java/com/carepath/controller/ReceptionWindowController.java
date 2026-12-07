package com.carepath.controller;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.IReceptionCapacityService.EffectiveCapacity;
import com.carepath.contracts.IReceptionCapacityService.ReceptionWindow;
import com.carepath.dto.response.ApiResponse;
import com.carepath.service.ReceptionCapacityService;

import jakarta.validation.constraints.FutureOrPresent;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/reception-windows")
public class ReceptionWindowController {
    private final ReceptionCapacityService capacityService;

    @GetMapping("/{windowId}/available-capacity")
    public ApiResponse<EffectiveCapacity> getAvailableCapacity(@PathVariable("windowId") UUID windowId) {
        return ApiResponse.<EffectiveCapacity>builder()
                .result(capacityService.getAvailableCapacity(windowId))
                .build();
    }

    @GetMapping("/hospitals/{hospitalId}/services/{serviceId}/reception-windows")
    public ApiResponse<List<ReceptionWindow>> listOpenWindows(@PathVariable("hospitalId") String hospitalId,
            @PathVariable("serviceId") String serviceId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @FutureOrPresent(message = "Ngày khám không được ở trong quá khứ") LocalDate date) {
        List<ReceptionWindow> windows = capacityService.listOpenWindows(hospitalId, serviceId, date);
        return ApiResponse.<List<ReceptionWindow>>builder()
                .result(windows).build();
    }
}
