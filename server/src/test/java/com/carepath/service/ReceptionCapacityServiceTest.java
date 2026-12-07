package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.carepath.contracts.IReceptionCapacityService.ReceptionWindow;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.ReceptionWindowEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.WindowStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.CapacityCounterRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.ReceptionWindowRepository;

class ReceptionCapacityServiceTest {
    private final ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
    private final LocalDate date = LocalDate.of(2026, 12, 10);
    private final HospitalEntity hospital = HospitalEntity.builder().id(UUID.randomUUID()).timezone(zone.getId()).build();
    private final ServiceEntity offeredService = ServiceEntity.builder().id(UUID.randomUUID()).hospital(hospital).build();
    private final ReceptionWindowRepository windows = mock(ReceptionWindowRepository.class);
    private final ReceptionCapacityService service = new ReceptionCapacityService(windows,
            mock(CapacityCounterRepository.class), mock(HospitalPolicyRepository.class));

    @Test
    void listsOnlyOpenWindowsInStartTimeOrder() {
        var early = window(8, WindowStatus.OPEN);
        var late = window(11, WindowStatus.OPEN);
        when(windows.findAllByHospital_IdAndService_IdAndWindowDate(hospital.getId(), offeredService.getId(), date))
                .thenReturn(List.of(late, window(9, WindowStatus.FULL), early, window(10, WindowStatus.CLOSED)));

        var result = listWindows();

        assertEquals(List.of(early.getId().toString(), late.getId().toString()),
                result.stream().map(ReceptionWindow::id).toList());
        assertEquals(date.atTime(8, 0).atZone(zone), result.getFirst().startTime());
        assertEquals(10, result.getFirst().capacity());
        assertNull(result.getFirst().doctorId());
    }

    @Test
    void returnsEmptyListIfNoWindowsMatch() {
        when(windows.findAllByHospital_IdAndService_IdAndWindowDate(hospital.getId(), offeredService.getId(), date))
                .thenReturn(List.of());

        assertTrue(listWindows().isEmpty());
    }

    @Test
    void rejectsInvalidIdsBeforeQuerying() {
        var exception = assertThrows(AppException.class,
                () -> service.listOpenWindows("invalid", offeredService.getId().toString(), date));

        assertEquals(ErrorCode.INVALID_KEY, exception.getErrorCode());
        verifyNoInteractions(windows);
    }

    private List<ReceptionWindow> listWindows() {
        return service.listOpenWindows(hospital.getId().toString(), offeredService.getId().toString(), date);
    }

    private ReceptionWindowEntity window(int hour, WindowStatus status) {
        return ReceptionWindowEntity.builder().id(UUID.randomUUID()).hospital(hospital).service(offeredService)
                .windowDate(date).startTime(date.atTime(hour, 0)).endTime(date.atTime(hour + 1, 0))
                .status(status).capacity(10).createdAt(date.atStartOfDay()).updatedAt(date.atStartOfDay()).build();
    }
}
