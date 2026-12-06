package com.medic.server.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.medic.server.dto.AdherenceSummaryDto;
import com.medic.server.dto.DoseLogDto;
import com.medic.server.dto.MedicineDto;
import com.medic.server.dto.ProfileDto;
import com.medic.server.entity.DoseLogEntity;
import com.medic.server.entity.MedicineEntity;
import com.medic.server.entity.ProfileEntity;
import com.medic.server.exception.BadRequestException;
import com.medic.server.exception.NotFoundException;
import com.medic.server.repository.DoseLogRepository;
import com.medic.server.repository.MedicineRepository;
import com.medic.server.repository.ProfileRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ProfileServiceTest {

    private static final String USER_ID = "user-1";
    private static final String PROFILE_ID = "profile-1";

    private ProfileRepository profileRepository;
    private MedicineRepository medicineRepository;
    private DoseLogRepository doseLogRepository;
    private ProfileService profileService;

    @BeforeEach
    void setUp() {
        profileRepository = mock(ProfileRepository.class);
        medicineRepository = mock(MedicineRepository.class);
        doseLogRepository = mock(DoseLogRepository.class);
        profileService = new ProfileService(profileRepository, medicineRepository, doseLogRepository);
    }

    @Test
    void listProfilesReturnsOnlyLiveProfilesForUser() {
        ProfileEntity profile = liveProfile(PROFILE_ID, "Mom");
        when(profileRepository.findByUserIdAndDeletedAtIsNull(USER_ID)).thenReturn(List.of(profile));

        List<ProfileDto> result = profileService.listProfiles(USER_ID);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).id()).isEqualTo(PROFILE_ID);
        assertThat(result.get(0).name()).isEqualTo("Mom");
    }

    @Test
    void listMedicinesReturnsMedicinesForOwnedProfile() {
        when(profileRepository.findByIdAndUserId(PROFILE_ID, USER_ID)).thenReturn(Optional.of(liveProfile(PROFILE_ID, "Mom")));
        MedicineEntity med = liveMedicine("med-1", "Metformin");
        when(medicineRepository.findByUserIdAndProfileIdAndDeletedAtIsNull(USER_ID, PROFILE_ID))
            .thenReturn(List.of(med));

        List<MedicineDto> result = profileService.listMedicines(USER_ID, PROFILE_ID);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).name()).isEqualTo("Metformin");
    }

    @Test
    void listMedicinesThrowsNotFoundForOtherUsersOrDeletedProfile() {
        when(profileRepository.findByIdAndUserId("foreign-profile", USER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> profileService.listMedicines(USER_ID, "foreign-profile"))
            .isInstanceOf(NotFoundException.class);

        ProfileEntity deleted = liveProfile("deleted-profile", "Old");
        deleted.setDeletedAt(Instant.now());
        when(profileRepository.findByIdAndUserId("deleted-profile", USER_ID)).thenReturn(Optional.of(deleted));

        assertThatThrownBy(() -> profileService.listMedicines(USER_ID, "deleted-profile"))
            .isInstanceOf(NotFoundException.class);
    }

    @Test
    void listDoseLogsReturnsLogsInDateRange() {
        when(profileRepository.findByIdAndUserId(PROFILE_ID, USER_ID)).thenReturn(Optional.of(liveProfile(PROFILE_ID, "Mom")));
        DoseLogEntity log = doseLog("log-1", "med-1", "taken");
        when(doseLogRepository.findByUserIdAndProfileIdAndDeletedAtIsNullAndLoggedAtBetween(
            eq(USER_ID), eq(PROFILE_ID), any(Instant.class), any(Instant.class)))
            .thenReturn(List.of(log));

        List<DoseLogDto> result = profileService.listDoseLogs(
            USER_ID, PROFILE_ID, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 6)
        );

        assertThat(result).hasSize(1);
        assertThat(result.get(0).status()).isEqualTo("taken");
    }

    @Test
    void listDoseLogsRejectsInvertedDates() {
        assertThatThrownBy(() -> profileService.listDoseLogs(
            USER_ID, PROFILE_ID, LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 1)
        )).isInstanceOf(BadRequestException.class);
    }

    @Test
    void getAdherenceCountsTakenAndSkippedPerMedicine() {
        when(profileRepository.findByIdAndUserId(PROFILE_ID, USER_ID)).thenReturn(Optional.of(liveProfile(PROFILE_ID, "Mom")));
        when(medicineRepository.findByUserIdAndProfileIdAndDeletedAtIsNull(USER_ID, PROFILE_ID))
            .thenReturn(List.of(liveMedicine("med-1", "Metformin"), liveMedicine("med-2", "Aspirin")));
        when(doseLogRepository.findByUserIdAndProfileIdAndDeletedAtIsNullAndLoggedAtBetween(
            eq(USER_ID), eq(PROFILE_ID), any(Instant.class), any(Instant.class)))
            .thenReturn(List.of(
                doseLog("l1", "med-1", "taken"),
                doseLog("l2", "med-1", "taken"),
                doseLog("l3", "med-1", "skipped"),
                doseLog("l4", "med-2", "skipped")
            ));

        AdherenceSummaryDto summary = profileService.getAdherence(USER_ID, PROFILE_ID, 30);

        assertThat(summary.profileId()).isEqualTo(PROFILE_ID);
        assertThat(summary.days()).isEqualTo(30);
        assertThat(summary.medicines()).hasSize(2);
        assertThat(summary.medicines().get(0)).isEqualTo(
            new AdherenceSummaryDto.MedicineAdherence("med-1", "Metformin", 2, 1)
        );
        assertThat(summary.medicines().get(1)).isEqualTo(
            new AdherenceSummaryDto.MedicineAdherence("med-2", "Aspirin", 0, 1)
        );
    }

    private static ProfileEntity liveProfile(String id, String name) {
        Instant now = Instant.parse("2026-12-06T10:00:00Z");
        ProfileEntity entity = new ProfileEntity();
        entity.setId(id);
        entity.setUserId(USER_ID);
        entity.setName(name);
        entity.setRelation("Mother");
        entity.setColor("#0F766E");
        entity.setAllergies(List.of());
        entity.setConditions(List.of());
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        entity.setServerUpdatedAt(now);
        return entity;
    }

    private static MedicineEntity liveMedicine(String id, String name) {
        Instant now = Instant.parse("2026-12-06T10:00:00Z");
        MedicineEntity entity = new MedicineEntity();
        entity.setId(id);
        entity.setUserId(USER_ID);
        entity.setProfileId(PROFILE_ID);
        entity.setName(name);
        entity.setForm("tablet");
        entity.setDoseAmount(new BigDecimal("1"));
        entity.setDoseUnit("tablet");
        entity.setFood("any");
        entity.setColor("#0F766E");
        entity.setFrequency("daily");
        entity.setTimes(List.of("08:00"));
        entity.setWeekdays(List.of());
        entity.setIntervalDays(1);
        entity.setStartDate(LocalDate.of(2026, 12, 1));
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        entity.setServerUpdatedAt(now);
        return entity;
    }

    private static DoseLogEntity doseLog(String id, String medicineId, String status) {
        Instant now = Instant.parse("2026-12-06T10:00:00Z");
        DoseLogEntity entity = new DoseLogEntity();
        entity.setId(id);
        entity.setUserId(USER_ID);
        entity.setProfileId(PROFILE_ID);
        entity.setMedicineId(medicineId);
        entity.setScheduledFor("2026-12-06T08:00");
        entity.setStatus(status);
        entity.setLoggedAt(now);
        entity.setUpdatedAt(now);
        entity.setServerUpdatedAt(now);
        return entity;
    }
}
