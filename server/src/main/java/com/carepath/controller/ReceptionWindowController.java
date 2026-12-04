package com.carepath.controller;

import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.IReceptionCapacityService.EffectiveCapacity;
import com.carepath.dto.response.ApiResponse;
import com.carepath.service.ReceptionCapacityService;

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
}
