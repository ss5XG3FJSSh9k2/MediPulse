package com.medic.server.service;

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
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ProfileService {

    private final ProfileRepository profileRepository;
    private final MedicineRepository medicineRepository;
    private final DoseLogRepository doseLogRepository;

    public ProfileService(
        ProfileRepository profileRepository,
        MedicineRepository medicineRepository,
        DoseLogRepository doseLogRepository
    ) {
        this.profileRepository = profileRepository;
        this.medicineRepository = medicineRepository;
        this.doseLogRepository = doseLogRepository;
    }

    public List<ProfileDto> listProfiles(String userId) {
        return profileRepository.findByUserIdAndDeletedAtIsNull(userId).stream()
            .map(SyncMapper::toProfileDto)
            .toList();
    }

    public List<MedicineDto> listMedicines(String userId, String profileId) {
        requireOwnedLiveProfile(userId, profileId);
        return medicineRepository.findByUserIdAndProfileIdAndDeletedAtIsNull(userId, profileId).stream()
            .map(SyncMapper::toMedicineDto)
            .toList();
    }

    public List<DoseLogDto> listDoseLogs(String userId, String profileId, LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new BadRequestException("from must not be after to");
        }
        requireOwnedLiveProfile(userId, profileId);

        Instant fromInstant = from.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant toInstant = to.plusDays(1).atStartOfDay(ZoneOffset.UTC).minusNanos(1_000_000L).toInstant();

        return doseLogRepository.findByUserIdAndProfileIdAndDeletedAtIsNullAndLoggedAtBetween(
            userId,
            profileId,
            fromInstant,
            toInstant
        ).stream()
            .map(SyncMapper::toDoseLogDto)
            .toList();
    }

    public AdherenceSummaryDto getAdherence(String userId, String profileId, int days) {
        if (days < 1 || days > 365) {
            throw new BadRequestException("days must be between 1 and 365");
        }
        requireOwnedLiveProfile(userId, profileId);

        Instant now = Instant.now();
        Instant from = now.minus(days, ChronoUnit.DAYS);

        List<MedicineEntity> medicines = medicineRepository.findByUserIdAndProfileIdAndDeletedAtIsNull(userId, profileId);
        List<DoseLogEntity> logs = doseLogRepository.findByUserIdAndProfileIdAndDeletedAtIsNullAndLoggedAtBetween(
            userId,
            profileId,
            from,
            now
        );

        Map<String, int[]> countsByMedicine = new HashMap<>();
        for (DoseLogEntity log : logs) {
            int[] counts = countsByMedicine.computeIfAbsent(log.getMedicineId(), k -> new int[2]);
            if ("taken".equals(log.getStatus())) {
                counts[0]++;
            } else if ("skipped".equals(log.getStatus())) {
                counts[1]++;
            }
        }

        List<AdherenceSummaryDto.MedicineAdherence> summary = medicines.stream()
            .map(med -> {
                int[] counts = countsByMedicine.getOrDefault(med.getId(), new int[2]);
                return new AdherenceSummaryDto.MedicineAdherence(med.getId(), med.getName(), counts[0], counts[1]);
            })
            .toList();

        return new AdherenceSummaryDto(profileId, days, summary);
    }

    private void requireOwnedLiveProfile(String userId, String profileId) {
        ProfileEntity profile = profileRepository.findByIdAndUserId(profileId, userId)
            .filter(p -> p.getDeletedAt() == null)
            .orElseThrow(() -> new NotFoundException("Profile not found"));
        if (profile.getId() == null) {
            throw new NotFoundException("Profile not found");
        }
    }
}
