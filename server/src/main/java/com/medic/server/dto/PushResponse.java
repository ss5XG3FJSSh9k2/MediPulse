package com.medic.server.dto;

import java.time.Instant;

public record PushResponse(
    Instant serverTime,
    AcceptedCounts accepted
) {
    public record AcceptedCounts(
        int profiles,
        int medicines,
        int doseLogs,
        int vitals,
        int appointments
    ) {
    }
}
