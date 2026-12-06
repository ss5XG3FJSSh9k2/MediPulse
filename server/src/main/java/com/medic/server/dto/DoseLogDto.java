package com.medic.server.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record DoseLogDto(
    @NotBlank @Size(max = 36) String id,
    @NotBlank @Size(max = 36) String profileId,
    @NotBlank @Size(max = 36) String medicineId,
    @Size(max = 16) @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$") String scheduledFor,
    @NotBlank @Size(max = 10) @Pattern(regexp = "^(taken|skipped)$") String status,
    @NotNull Instant loggedAt,
    @Size(max = 500) String note,
    @NotNull Instant updatedAt,
    Instant deletedAt
) {
}
