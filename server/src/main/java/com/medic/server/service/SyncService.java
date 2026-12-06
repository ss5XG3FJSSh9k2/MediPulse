package com.medic.server.service;

import com.medic.server.dto.AppointmentDto;
import com.medic.server.dto.DoseLogDto;
import com.medic.server.dto.MedicineDto;
import com.medic.server.dto.ProfileDto;
import com.medic.server.dto.PullResponse;
import com.medic.server.dto.PushResponse;
import com.medic.server.dto.SyncPayload;
import com.medic.server.dto.VitalDto;
import com.medic.server.entity.AppointmentEntity;
import com.medic.server.entity.DoseLogEntity;
import com.medic.server.entity.MedicineEntity;
import com.medic.server.entity.ProfileEntity;
import com.medic.server.entity.VitalEntity;
import com.medic.server.repository.AppointmentRepository;
import com.medic.server.repository.DoseLogRepository;
import com.medic.server.repository.MedicineRepository;
import com.medic.server.repository.ProfileRepository;
import com.medic.server.repository.VitalRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SyncService {

    private static final String DEFAULT_COLOR = "#0F766E";
    private static final String DEFAULT_FOOD = "any";

    private final ProfileRepository profileRepository;
    private final MedicineRepository medicineRepository;
    private final DoseLogRepository doseLogRepository;
    private final VitalRepository vitalRepository;
    private final AppointmentRepository appointmentRepository;

    public SyncService(
        ProfileRepository profileRepository,
        MedicineRepository medicineRepository,
        DoseLogRepository doseLogRepository,
        VitalRepository vitalRepository,
        AppointmentRepository appointmentRepository
    ) {
        this.profileRepository = profileRepository;
        this.medicineRepository = medicineRepository;
        this.doseLogRepository = doseLogRepository;
        this.vitalRepository = vitalRepository;
        this.appointmentRepository = appointmentRepository;
    }

    @Transactional
    public PushResponse push(String userId, SyncPayload payload) {
        Instant now = Instant.now();

        int profilesAccepted = 0;
        for (ProfileDto dto : nonNullList(payload.profiles())) {
            if (upsertProfile(userId, dto, now)) {
                profilesAccepted++;
            }
        }

        int medicinesAccepted = 0;
        for (MedicineDto dto : nonNullList(payload.medicines())) {
            if (upsertMedicine(userId, dto, now)) {
                medicinesAccepted++;
            }
        }

        int doseLogsAccepted = 0;
        for (DoseLogDto dto : nonNullList(payload.doseLogs())) {
            if (upsertDoseLog(userId, dto, now)) {
                doseLogsAccepted++;
            }
        }

        int vitalsAccepted = 0;
        for (VitalDto dto : nonNullList(payload.vitals())) {
            if (upsertVital(userId, dto, now)) {
                vitalsAccepted++;
            }
        }

        int appointmentsAccepted = 0;
        for (AppointmentDto dto : nonNullList(payload.appointments())) {
            if (upsertAppointment(userId, dto, now)) {
                appointmentsAccepted++;
            }
        }

        return new PushResponse(
            now,
            new PushResponse.AcceptedCounts(
                profilesAccepted,
                medicinesAccepted,
                doseLogsAccepted,
                vitalsAccepted,
                appointmentsAccepted
            )
        );
    }

    @Transactional(readOnly = true)
    public PullResponse pull(String userId, Instant since) {
        Instant serverTime = Instant.now();

        List<ProfileEntity> profiles = since == null
            ? profileRepository.findByUserId(userId)
            : profileRepository.findByUserIdAndServerUpdatedAtAfter(userId, since);
        List<MedicineEntity> medicines = since == null
            ? medicineRepository.findByUserId(userId)
            : medicineRepository.findByUserIdAndServerUpdatedAtAfter(userId, since);
        List<DoseLogEntity> doseLogs = since == null
            ? doseLogRepository.findByUserId(userId)
            : doseLogRepository.findByUserIdAndServerUpdatedAtAfter(userId, since);
        List<VitalEntity> vitals = since == null
            ? vitalRepository.findByUserId(userId)
            : vitalRepository.findByUserIdAndServerUpdatedAtAfter(userId, since);
        List<AppointmentEntity> appointments = since == null
            ? appointmentRepository.findByUserId(userId)
            : appointmentRepository.findByUserIdAndServerUpdatedAtAfter(userId, since);

        return new PullResponse(
            serverTime,
            profiles.stream().map(SyncService::toProfileDto).toList(),
            medicines.stream().map(SyncService::toMedicineDto).toList(),
            doseLogs.stream().map(SyncService::toDoseLogDto).toList(),
            vitals.stream().map(SyncService::toVitalDto).toList(),
            appointments.stream().map(SyncService::toAppointmentDto).toList()
        );
    }

    private boolean upsertProfile(String userId, ProfileDto dto, Instant now) {
        if (profileRepository.existsByIdAndUserIdNot(dto.id(), userId)) {
            return false;
        }
        Optional<ProfileEntity> existingOpt = profileRepository.findByIdAndUserId(dto.id(), userId);
        if (existingOpt.isPresent() && !dto.updatedAt().isAfter(existingOpt.get().getUpdatedAt())) {
            return false;
        }

        ProfileEntity entity = existingOpt.orElseGet(ProfileEntity::new);
        entity.setId(dto.id());
        entity.setUserId(userId);
        entity.setName(dto.name());
        entity.setRelation(orEmpty(dto.relation()));
        entity.setColor(orDefault(dto.color(), DEFAULT_COLOR));
        entity.setBirthDate(dto.birthDate());
        entity.setBloodGroup(orEmpty(dto.bloodGroup()));
        entity.setAllergies(nonNullList(dto.allergies()));
        entity.setConditions(nonNullList(dto.conditions()));
        entity.setDoctorName(orEmpty(dto.doctorName()));
        entity.setDoctorPhone(orEmpty(dto.doctorPhone()));
        entity.setEmergencyName(orEmpty(dto.emergencyName()));
        entity.setEmergencyPhone(orEmpty(dto.emergencyPhone()));
        entity.setHealthNotes(orEmpty(dto.healthNotes()));
        entity.setCreatedAt(dto.createdAt());
        entity.setUpdatedAt(dto.updatedAt());
        entity.setDeletedAt(dto.deletedAt());
        entity.setServerUpdatedAt(now);
        profileRepository.save(entity);
        return true;
    }

    private boolean upsertMedicine(String userId, MedicineDto dto, Instant now) {
        if (medicineRepository.existsByIdAndUserIdNot(dto.id(), userId)) {
            return false;
        }
        Optional<MedicineEntity> existingOpt = medicineRepository.findByIdAndUserId(dto.id(), userId);
        if (existingOpt.isPresent() && !dto.updatedAt().isAfter(existingOpt.get().getUpdatedAt())) {
            return false;
        }

        MedicineEntity entity = existingOpt.orElseGet(MedicineEntity::new);
        entity.setId(dto.id());
        entity.setUserId(userId);
        entity.setProfileId(dto.profileId());
        entity.setName(dto.name());
        entity.setForm(dto.form());
        entity.setDoseAmount(dto.doseAmount());
        entity.setDoseUnit(dto.doseUnit());
        entity.setStrength(orEmpty(dto.strength()));
        entity.setFood(orDefault(dto.food(), DEFAULT_FOOD));
        entity.setNotes(orEmpty(dto.notes()));
        entity.setColor(orDefault(dto.color(), DEFAULT_COLOR));
        entity.setFrequency(dto.frequency());
        entity.setTimes(nonNullList(dto.times()));
        entity.setWeekdays(nonNullList(dto.weekdays()));
        entity.setIntervalDays(dto.intervalDays());
        entity.setStartDate(dto.startDate());
        entity.setEndDate(dto.endDate());
        entity.setStock(dto.stock());
        entity.setRefillAt(dto.refillAt());
        entity.setPaused(dto.paused());
        entity.setCreatedAt(dto.createdAt());
        entity.setUpdatedAt(dto.updatedAt());
        entity.setDeletedAt(dto.deletedAt());
        entity.setServerUpdatedAt(now);
        medicineRepository.save(entity);
        return true;
    }

    private boolean upsertDoseLog(String userId, DoseLogDto dto, Instant now) {
        if (doseLogRepository.existsByIdAndUserIdNot(dto.id(), userId)) {
            return false;
        }
        Optional<DoseLogEntity> existingOpt = doseLogRepository.findByIdAndUserId(dto.id(), userId);
        if (existingOpt.isPresent() && !dto.updatedAt().isAfter(existingOpt.get().getUpdatedAt())) {
            return false;
        }

        Instant effectiveDeletedAt = dto.deletedAt();
        if (effectiveDeletedAt == null && dto.scheduledFor() != null && !dto.scheduledFor().isBlank()) {
            Optional<DoseLogEntity> liveDuplicate = doseLogRepository
                .findByUserIdAndMedicineIdAndScheduledForAndDeletedAtIsNull(
                    userId,
                    dto.medicineId(),
                    dto.scheduledFor()
                );
            if (liveDuplicate.isPresent() && !liveDuplicate.get().getId().equals(dto.id())) {
                DoseLogEntity other = liveDuplicate.get();
                if (dto.updatedAt().isAfter(other.getUpdatedAt())) {
                    other.setDeletedAt(now);
                    other.setServerUpdatedAt(now);
                    doseLogRepository.save(other);
                } else {
                    effectiveDeletedAt = now;
                }
            }
        }

        DoseLogEntity entity = existingOpt.orElseGet(DoseLogEntity::new);
        entity.setId(dto.id());
        entity.setUserId(userId);
        entity.setProfileId(dto.profileId());
        entity.setMedicineId(dto.medicineId());
        entity.setScheduledFor(dto.scheduledFor());
        entity.setStatus(dto.status());
        entity.setLoggedAt(dto.loggedAt());
        entity.setNote(orEmpty(dto.note()));
        entity.setUpdatedAt(dto.updatedAt());
        entity.setDeletedAt(effectiveDeletedAt);
        entity.setServerUpdatedAt(now);
        doseLogRepository.save(entity);
        return true;
    }

    private boolean upsertVital(String userId, VitalDto dto, Instant now) {
        if (vitalRepository.existsByIdAndUserIdNot(dto.id(), userId)) {
            return false;
        }
        Optional<VitalEntity> existingOpt = vitalRepository.findByIdAndUserId(dto.id(), userId);
        if (existingOpt.isPresent() && !dto.updatedAt().isAfter(existingOpt.get().getUpdatedAt())) {
            return false;
        }

        VitalEntity entity = existingOpt.orElseGet(VitalEntity::new);
        entity.setId(dto.id());
        entity.setUserId(userId);
        entity.setProfileId(dto.profileId());
        entity.setKind(dto.kind());
        entity.setValue1(dto.value1());
        entity.setValue2(dto.value2());
        entity.setContext(orEmpty(dto.context()));
        entity.setTakenAt(dto.takenAt());
        entity.setNote(orEmpty(dto.note()));
        entity.setUpdatedAt(dto.updatedAt());
        entity.setDeletedAt(dto.deletedAt());
        entity.setServerUpdatedAt(now);
        vitalRepository.save(entity);
        return true;
    }

    private boolean upsertAppointment(String userId, AppointmentDto dto, Instant now) {
        if (appointmentRepository.existsByIdAndUserIdNot(dto.id(), userId)) {
            return false;
        }
        Optional<AppointmentEntity> existingOpt = appointmentRepository.findByIdAndUserId(dto.id(), userId);
        if (existingOpt.isPresent() && !dto.updatedAt().isAfter(existingOpt.get().getUpdatedAt())) {
            return false;
        }

        AppointmentEntity entity = existingOpt.orElseGet(AppointmentEntity::new);
        entity.setId(dto.id());
        entity.setUserId(userId);
        entity.setProfileId(dto.profileId());
        entity.setTitle(dto.title());
        entity.setDoctor(orEmpty(dto.doctor()));
        entity.setPlace(orEmpty(dto.place()));
        entity.setAt(dto.at());
        entity.setNotes(orEmpty(dto.notes()));
        entity.setDone(Boolean.TRUE.equals(dto.done()));
        entity.setCreatedAt(dto.createdAt());
        entity.setUpdatedAt(dto.updatedAt());
        entity.setDeletedAt(dto.deletedAt());
        entity.setServerUpdatedAt(now);
        appointmentRepository.save(entity);
        return true;
    }

    private static String orEmpty(String value) {
        return value != null ? value : "";
    }

    private static String orDefault(String value, String fallback) {
        return value != null && !value.isBlank() ? value : fallback;
    }

    private static <T> List<T> nonNullList(List<T> list) {
        return list != null ? list : List.of();
    }

    private static ProfileDto toProfileDto(ProfileEntity entity) {
        return new ProfileDto(
            entity.getId(),
            entity.getName(),
            entity.getRelation(),
            entity.getColor(),
            entity.getBirthDate(),
            entity.getBloodGroup(),
            entity.getAllergies(),
            entity.getConditions(),
            entity.getDoctorName(),
            entity.getDoctorPhone(),
            entity.getEmergencyName(),
            entity.getEmergencyPhone(),
            entity.getHealthNotes(),
            entity.getCreatedAt(),
            entity.getUpdatedAt(),
            entity.getDeletedAt()
        );
    }

    private static MedicineDto toMedicineDto(MedicineEntity entity) {
        return new MedicineDto(
            entity.getId(),
            entity.getProfileId(),
            entity.getName(),
            entity.getForm(),
            entity.getDoseAmount(),
            entity.getDoseUnit(),
            entity.getStrength(),
            entity.getFood(),
            entity.getNotes(),
            entity.getColor(),
            entity.getFrequency(),
            entity.getTimes(),
            entity.getWeekdays(),
            entity.getIntervalDays(),
            entity.getStartDate(),
            entity.getEndDate(),
            entity.getStock(),
            entity.getRefillAt(),
            entity.isPaused(),
            entity.getCreatedAt(),
            entity.getUpdatedAt(),
            entity.getDeletedAt()
        );
    }

    private static DoseLogDto toDoseLogDto(DoseLogEntity entity) {
        return new DoseLogDto(
            entity.getId(),
            entity.getProfileId(),
            entity.getMedicineId(),
            entity.getScheduledFor(),
            entity.getStatus(),
            entity.getLoggedAt(),
            entity.getNote(),
            entity.getUpdatedAt(),
            entity.getDeletedAt()
        );
    }

    private static VitalDto toVitalDto(VitalEntity entity) {
        return new VitalDto(
            entity.getId(),
            entity.getProfileId(),
            entity.getKind(),
            entity.getValue1(),
            entity.getValue2(),
            entity.getContext(),
            entity.getTakenAt(),
            entity.getNote(),
            entity.getUpdatedAt(),
            entity.getDeletedAt()
        );
    }

    private static AppointmentDto toAppointmentDto(AppointmentEntity entity) {
        return new AppointmentDto(
            entity.getId(),
            entity.getProfileId(),
            entity.getTitle(),
            entity.getDoctor(),
            entity.getPlace(),
            entity.getAt(),
            entity.getNotes(),
            entity.isDone(),
            entity.getCreatedAt(),
            entity.getUpdatedAt(),
            entity.getDeletedAt()
        );
    }
}
