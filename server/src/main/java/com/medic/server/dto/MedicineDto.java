package com.medic.server.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record MedicineDto(
    @NotBlank @Size(max = 36) String id,
    @NotBlank @Size(max = 36) String profileId,
    @NotBlank @Size(max = 60) String name,
    @NotBlank @Size(max = 20)
    @Pattern(regexp = "^(tablet|capsule|syrup|drops|injection|inhaler|cream|other)$")
    String form,
    @NotNull BigDecimal doseAmount,
    @NotBlank @Size(max = 20) String doseUnit,
    @Size(max = 40) String strength,
    @Size(max = 20)
    @Pattern(regexp = "^(before_food|after_food|with_food|any)$")
    String food,
    String notes,
    @Size(max = 9) String color,
    @NotBlank @Size(max = 20)
    @Pattern(regexp = "^(daily|weekdays|interval|as_needed)$")
    String frequency,
    @NotNull List<@NotNull @Pattern(regexp = "^\\d{2}:\\d{2}$") String> times,
    @NotNull List<@NotNull @Min(1) @Max(7) Integer> weekdays,
    @NotNull @Min(1) @Max(30) Integer intervalDays,
    @NotNull LocalDate startDate,
    LocalDate endDate,
    BigDecimal stock,
    BigDecimal refillAt,
    @NotNull Boolean paused,
    @NotNull Instant createdAt,
    @NotNull Instant updatedAt,
    Instant deletedAt
) {
}
