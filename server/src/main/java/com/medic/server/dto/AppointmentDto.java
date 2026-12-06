package com.medic.server.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record AppointmentDto(
    @NotBlank @Size(max = 36) String id,
    @NotBlank @Size(max = 36) String profileId,
    @NotBlank @Size(max = 80) String title,
    @Size(max = 80) String doctor,
    @Size(max = 120) String place,
    @NotBlank @Size(max = 16) @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$") String at,
    @Size(max = 1000) String notes,
    Boolean done,
    @NotNull Instant createdAt,
    @NotNull Instant updatedAt,
    Instant deletedAt
) {
}
