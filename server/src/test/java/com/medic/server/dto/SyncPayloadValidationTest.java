package com.medic.server.dto;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SyncPayloadValidationTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void validSyncPayloadHasNoViolations() {
        String profileId = UUID.randomUUID().toString();
        String medicineId = UUID.randomUUID().toString();
        Instant now = Instant.now();

        ProfileDto profile = new ProfileDto(
            profileId, "Mom", "Mother", "#0F766E", LocalDate.of(1965, 4, 12), "O+",
            List.of("Penicillin"), List.of("Asthma"), "Dr. Rao", "9999999999",
            "Tasneem", "8888888888", List.of(), "", now, now, null
        );
        MedicineDto medicine = new MedicineDto(
            medicineId, profileId, "Metformin", "tablet", new BigDecimal("1"), "tablet",
            "500 mg", "after_food", "", "#0F766E", "daily", List.of("08:00", "20:00"),
            List.of(), 1, LocalDate.of(2026, 1, 1), null, null, null, false, now, now, null
        );
        DoseLogDto doseLog = new DoseLogDto(
            UUID.randomUUID().toString(), profileId, medicineId, "2026-12-06T08:00",
            "taken", now, "", now, null
        );
        VitalDto vital = new VitalDto(
            UUID.randomUUID().toString(), profileId, "bp", new BigDecimal("120"), new BigDecimal("80"),
            "", now, "", now, null
        );
        AppointmentDto appointment = new AppointmentDto(
            UUID.randomUUID().toString(), profileId, "Checkup", "Dr. Rao", "City Clinic",
            "2026-12-10T10:00", "", false, now, now, null
        );

        SyncPayload payload = new SyncPayload(
            List.of(profile), List.of(medicine), List.of(doseLog), List.of(vital), List.of(appointment)
        );

        Set<ConstraintViolation<SyncPayload>> violations = validator.validate(payload);
        assertThat(violations).isEmpty();
    }

    @Test
    void invalidMedicineFrequencyTimesAndDoseLogStatusFailValidation() {
        String profileId = UUID.randomUUID().toString();
        String medicineId = UUID.randomUUID().toString();
        Instant now = Instant.now();

        MedicineDto badMedicine = new MedicineDto(
            medicineId, profileId, "Metformin", "tablet", new BigDecimal("1"), "tablet",
            "500 mg", "after_food", "", "#0F766E", "hourly", List.of("8am"),
            List.of(), 1, LocalDate.of(2026, 1, 1), null, null, null, false, now, now, null
        );
        DoseLogDto badDoseLog = new DoseLogDto(
            UUID.randomUUID().toString(), profileId, medicineId, "2026-12-06T08:00",
            "missed", now, "", now, null
        );

        SyncPayload payload = new SyncPayload(
            List.of(), List.of(badMedicine), List.of(badDoseLog), null, null
        );

        Set<ConstraintViolation<SyncPayload>> violations = validator.validate(payload);
        assertThat(violations).hasSize(3);
    }

    @Test
    void moreThanFiveEmergencyContactsFailsValidation() {
        Instant now = Instant.now();
        List<EmergencyContactDto> sixContacts = List.of(
            new EmergencyContactDto("A", "1", "Sister"),
            new EmergencyContactDto("B", "2", "Brother"),
            new EmergencyContactDto("C", "3", "Father"),
            new EmergencyContactDto("D", "4", "Mother"),
            new EmergencyContactDto("E", "5", "Friend"),
            new EmergencyContactDto("F", "6", "Neighbor")
        );
        ProfileDto profile = new ProfileDto(
            UUID.randomUUID().toString(), "Mom", "Mother", "#0F766E", null, "",
            List.of(), List.of(), "", "", "", "", sixContacts, "", now, now, null
        );

        Set<ConstraintViolation<ProfileDto>> violations = validator.validate(profile);
        assertThat(violations).isNotEmpty();
    }
}
