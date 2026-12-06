package com.medic.server.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;

public record VitalDto(
    @NotBlank @Size(max = 36) String id,
    @NotBlank @Size(max = 36) String profileId,
    @NotBlank @Size(max = 10) @Pattern(regexp = "^(bp|sugar|weight|pulse|spo2|temp)$") String kind,
    @NotNull BigDecimal value1,
    BigDecimal value2,
    @Size(max = 12) @Pattern(regexp = "^(|fasting|after_meal|random)$") String context,
    @NotNull Instant takenAt,
    @Size(max = 200) String note,
    @NotNull Instant updatedAt,
    Instant deletedAt
) {
}
