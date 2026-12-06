package com.medic.server.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record ProfileDto(
    @NotBlank @Size(max = 36) String id,
    @NotBlank @Size(max = 80) String name,
    @NotNull @Size(max = 40) String relation,
    @NotBlank @Size(max = 9) String color,
    LocalDate birthDate,
    @Size(max = 3) @Pattern(regexp = "^(|A\\+|A-|B\\+|B-|AB\\+|AB-|O\\+|O-)$") String bloodGroup,
    @Size(max = 20) List<@NotNull @Size(max = 60) String> allergies,
    @Size(max = 20) List<@NotNull @Size(max = 60) String> conditions,
    @Size(max = 80) String doctorName,
    @Size(max = 20) String doctorPhone,
    @Size(max = 80) String emergencyName,
    @Size(max = 20) String emergencyPhone,
    @Size(max = 5) List<@NotNull @Valid EmergencyContactDto> emergencyContacts,
    @Size(max = 1000) String healthNotes,
    @NotNull Instant createdAt,
    @NotNull Instant updatedAt,
    Instant deletedAt
) {
}
