package com.carepath.dto.response;

import java.util.List;

import org.springframework.data.domain.Page;

/** Trang kết quả có cấu trúc JSON ổn định (không serialize trực tiếp PageImpl). */
public record PageResult<T>(List<T> items, int page, int size, long totalElements, int totalPages) {
    public static <T> PageResult<T> of(Page<T> page) {
        return new PageResult<>(page.getContent(), page.getNumber(), page.getSize(), page.getTotalElements(),
                page.getTotalPages());
    }
}
