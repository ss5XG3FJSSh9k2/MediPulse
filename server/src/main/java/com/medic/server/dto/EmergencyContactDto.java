package com.medic.server.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EmergencyContactDto(
    @NotBlank @Size(max = 80) String name,
    @NotBlank @Size(max = 20) String phone,
    @Size(max = 40) String relation
) {
}
