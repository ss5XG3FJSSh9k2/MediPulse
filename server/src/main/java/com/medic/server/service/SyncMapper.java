package com.medic.server.service;

import com.medic.server.dto.AppointmentDto;
import com.medic.server.dto.DoseLogDto;
import com.medic.server.dto.EmergencyContactDto;
import com.medic.server.dto.MedicineDto;
import com.medic.server.dto.ProfileDto;
import com.medic.server.dto.VitalDto;
import com.medic.server.entity.AppointmentEntity;
import com.medic.server.entity.DoseLogEntity;
import com.medic.server.entity.MedicineEntity;
import com.medic.server.entity.ProfileEntity;
import com.medic.server.entity.VitalEntity;

public final class SyncMapper {

    private SyncMapper() {
    }

    public static ProfileDto toProfileDto(ProfileEntity entity) {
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
            entity.getEmergencyContacts() == null
                ? java.util.List.of()
                : entity.getEmergencyContacts().stream()
                    .map(c -> new EmergencyContactDto(c.name(), c.phone(), c.relation()))
                    .toList(),
            entity.getHealthNotes(),
            entity.getCreatedAt(),
            entity.getUpdatedAt(),
            entity.getDeletedAt()
        );
    }

    public static MedicineDto toMedicineDto(MedicineEntity entity) {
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

    public static DoseLogDto toDoseLogDto(DoseLogEntity entity) {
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

    public static VitalDto toVitalDto(VitalEntity entity) {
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

    public static AppointmentDto toAppointmentDto(AppointmentEntity entity) {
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
