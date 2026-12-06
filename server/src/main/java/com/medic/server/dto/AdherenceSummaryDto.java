package com.medic.server.dto;

import java.util.List;

public record AdherenceSummaryDto(
    String profileId,
    int days,
    List<MedicineAdherence> medicines
) {
    public record MedicineAdherence(
        String medicineId,
        String name,
        int taken,
        int skipped
    ) {
    }
}
