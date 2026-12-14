package com.carepath.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.ICheckInQueueService;
import com.carepath.contracts.ICheckInQueueService.QueueEntry;
import com.carepath.dto.request.CallNextRequest;
import com.carepath.dto.request.CallQueueByPositionRequest;
import com.carepath.dto.request.ReorderQueueRequest;
import com.carepath.dto.response.ApiResponse;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/hospitals/{hospitalId}/queue")
public class HospitalQueueController {
    private final ICheckInQueueService queueService;

    @PostMapping("/call-next")
    public ApiResponse<QueueEntry> callNext(@PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody CallNextRequest request) {
        return ApiResponse.<QueueEntry>builder()
                .result(queueService.callNext(hospitalId.toString(), request.queueDate()))
                .build();
    }

    @PostMapping("/call-by-position")
    public ApiResponse<QueueEntry> callByPosition(@PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody CallQueueByPositionRequest request) {
        return ApiResponse.<QueueEntry>builder()
                .result(queueService.callByPosition(hospitalId, request.queueDate(), request.position()))
                .build();
    }

    @PostMapping("/{queueEntryId}/skip")
    public ApiResponse<QueueEntry> skipQueueEntry(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("queueEntryId") String queueEntryId) {
        return ApiResponse.<QueueEntry>builder()
                .result(queueService.skipQueueEntry(hospitalId, queueEntryId))
                .build();
    }

    @PostMapping("/{queueEntryId}/restore")
    public ApiResponse<QueueEntry> restoreQueueEntry(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("queueEntryId") String queueEntryId) {
        return ApiResponse.<QueueEntry>builder()
                .result(queueService.restoreQueueEntry(hospitalId, queueEntryId))
                .build();
    }

    @PostMapping("/{queueEntryId}/complete")
    public ApiResponse<QueueEntry> completeQueueEntry(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("queueEntryId") String queueEntryId) {
        return ApiResponse.<QueueEntry>builder()
                .result(queueService.completeQueueEntry(hospitalId, queueEntryId))
                .build();
    }

    @PatchMapping("/reorder")
    public ApiResponse<List<QueueEntry>> reorderQueue(@PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody ReorderQueueRequest request) {
        return ApiResponse.<List<QueueEntry>>builder()
                .result(queueService.reorderQueue(hospitalId.toString(), request.queueDate(), request.orderedIds()))
                .build();
    }
}
