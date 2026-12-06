package com.medic.server.dto;

import java.time.Instant;
import java.util.List;

public record PullResponse(
    Instant serverTime,
    List<ProfileDto> profiles,
    List<MedicineDto> medicines,
    List<DoseLogDto> doseLogs,
    List<VitalDto> vitals,
    List<AppointmentDto> appointments
) {
}
