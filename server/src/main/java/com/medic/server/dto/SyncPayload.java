package com.medic.server.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record SyncPayload(
    @NotNull @Valid List<ProfileDto> profiles,
    @NotNull @Valid List<MedicineDto> medicines,
    @NotNull @Valid List<DoseLogDto> doseLogs,
    @Valid List<VitalDto> vitals,
    @Valid List<AppointmentDto> appointments
) {
}
