package com.medic.server.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.medic.server.dto.DoseLogDto;
import com.medic.server.dto.EmergencyContactDto;
import com.medic.server.dto.MedicineDto;
import com.medic.server.dto.ProfileDto;
import com.medic.server.dto.PullResponse;
import com.medic.server.dto.PushResponse;
import com.medic.server.dto.SyncPayload;
import com.medic.server.entity.DoseLogEntity;
import com.medic.server.entity.EmergencyContact;
import com.medic.server.entity.MedicineEntity;
import com.medic.server.entity.ProfileEntity;
import com.medic.server.repository.AppointmentRepository;
import com.medic.server.repository.DoseLogRepository;
import com.medic.server.repository.MedicineRepository;
import com.medic.server.repository.ProfileRepository;
import com.medic.server.repository.VitalRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class SyncServiceTest {

    private ProfileRepository profileRepository;
    private MedicineRepository medicineRepository;
    private DoseLogRepository doseLogRepository;
    private VitalRepository vitalRepository;
    private AppointmentRepository appointmentRepository;
    private SyncService syncService;

    private static final String USER_ID = "user-1";

    @BeforeEach
    void setUp() {
        profileRepository = mock(ProfileRepository.class);
        medicineRepository = mock(MedicineRepository.class);
        doseLogRepository = mock(DoseLogRepository.class);
        vitalRepository = mock(VitalRepository.class);
        appointmentRepository = mock(AppointmentRepository.class);
        syncService = new SyncService(
            profileRepository,
            medicineRepository,
            doseLogRepository,
            vitalRepository,
            appointmentRepository
        );
    }

    @Test
    void newRowInsertedWithCurrentUser() {
        String id = UUID.randomUUID().toString();
        Instant t1 = Instant.parse("2026-12-06T10:00:00Z");
        ProfileDto dto = sampleProfile(id, "Mom", t1, null);

        when(profileRepository.existsByIdAndUserIdNot(id, USER_ID)).thenReturn(false);
        when(profileRepository.findByIdAndUserId(id, USER_ID)).thenReturn(Optional.empty());

        PushResponse response = syncService.push(USER_ID, new SyncPayload(List.of(dto), List.of(), List.of(), null, null));

        assertThat(response.accepted().profiles()).isEqualTo(1);
        assertThat(response.accepted().vitals()).isZero();
        assertThat(response.accepted().appointments()).isZero();

        ArgumentCaptor<ProfileEntity> captor = ArgumentCaptor.forClass(ProfileEntity.class);
        verify(profileRepository).save(captor.capture());
        assertThat(captor.getValue().getUserId()).isEqualTo(USER_ID);
        assertThat(captor.getValue().getName()).isEqualTo("Mom");
        assertThat(captor.getValue().getServerUpdatedAt()).isNotNull();
    }

    @Test
    void olderUpdateIgnored() {
        String id = UUID.randomUUID().toString();
        Instant storedTime = Instant.parse("2026-12-06T12:00:00Z");
        Instant olderIncoming = Instant.parse("2026-12-06T10:00:00Z");

        ProfileEntity existing = new ProfileEntity();
        existing.setId(id);
        existing.setUserId(USER_ID);
        existing.setName("Newer Name");
        existing.setUpdatedAt(storedTime);

        when(profileRepository.existsByIdAndUserIdNot(id, USER_ID)).thenReturn(false);
        when(profileRepository.findByIdAndUserId(id, USER_ID)).thenReturn(Optional.of(existing));

        ProfileDto dto = sampleProfile(id, "Stale Name", olderIncoming, null);
        PushResponse response = syncService.push(USER_ID, new SyncPayload(List.of(dto), List.of(), List.of(), List.of(), List.of()));

        assertThat(response.accepted().profiles()).isZero();
        verify(profileRepository, never()).save(any());
    }

    @Test
    void newerUpdateApplied() {
        String id = UUID.randomUUID().toString();
        Instant storedTime = Instant.parse("2026-12-06T10:00:00Z");
        Instant newerIncoming = Instant.parse("2026-12-06T12:00:00Z");

        ProfileEntity existing = new ProfileEntity();
        existing.setId(id);
        existing.setUserId(USER_ID);
        existing.setName("Old Name");
        existing.setUpdatedAt(storedTime);

        when(profileRepository.existsByIdAndUserIdNot(id, USER_ID)).thenReturn(false);
        when(profileRepository.findByIdAndUserId(id, USER_ID)).thenReturn(Optional.of(existing));

        ProfileDto dto = sampleProfile(id, "Updated Name", newerIncoming, null);
        PushResponse response = syncService.push(USER_ID, new SyncPayload(List.of(dto), List.of(), List.of(), List.of(), List.of()));

        assertThat(response.accepted().profiles()).isEqualTo(1);
        verify(profileRepository).save(existing);
        assertThat(existing.getName()).isEqualTo("Updated Name");
        assertThat(existing.getUpdatedAt()).isEqualTo(newerIncoming);
    }

    @Test
    void deletedAtStoredAsSoftDelete() {
        String id = UUID.randomUUID().toString();
        Instant t1 = Instant.parse("2026-12-06T10:00:00Z");
        Instant deletedAt = Instant.parse("2026-12-06T11:00:00Z");

        ProfileEntity existing = new ProfileEntity();
        existing.setId(id);
        existing.setUserId(USER_ID);
        existing.setUpdatedAt(t1);

        when(profileRepository.existsByIdAndUserIdNot(id, USER_ID)).thenReturn(false);
        when(profileRepository.findByIdAndUserId(id, USER_ID)).thenReturn(Optional.of(existing));

        ProfileDto dto = sampleProfile(id, "Mom", deletedAt, deletedAt);
        PushResponse response = syncService.push(USER_ID, new SyncPayload(List.of(dto), List.of(), List.of(), List.of(), List.of()));

        assertThat(response.accepted().profiles()).isEqualTo(1);
        verify(profileRepository, never()).delete(any());
        verify(profileRepository).save(existing);
        assertThat(existing.getDeletedAt()).isEqualTo(deletedAt);
    }

    @Test
    void anotherUsersIdSkippedAndNotCounted() {
        String foreignId = UUID.randomUUID().toString();
        ProfileDto dto = sampleProfile(foreignId, "Intruder", Instant.now(), null);

        when(profileRepository.existsByIdAndUserIdNot(foreignId, USER_ID)).thenReturn(true);

        PushResponse response = syncService.push(USER_ID, new SyncPayload(List.of(dto), List.of(), List.of(), List.of(), List.of()));

        assertThat(response.accepted().profiles()).isZero();
        verify(profileRepository, never()).save(any());
    }

    @Test
    void twoDoseLogsForSameMedicineAndScheduledTimeKeepNewerOne() {
        String profileId = UUID.randomUUID().toString();
        String medicineId = UUID.randomUUID().toString();
        String existingId = UUID.randomUUID().toString();
        String newerId = UUID.randomUUID().toString();
        String scheduledFor = "2026-12-06T08:00";

        Instant olderTime = Instant.parse("2026-12-06T08:05:00Z");
        Instant newerTime = Instant.parse("2026-12-06T08:10:00Z");

        DoseLogEntity existingLive = new DoseLogEntity();
        existingLive.setId(existingId);
        existingLive.setUserId(USER_ID);
        existingLive.setProfileId(profileId);
        existingLive.setMedicineId(medicineId);
        existingLive.setScheduledFor(scheduledFor);
        existingLive.setStatus("skipped");
        existingLive.setLoggedAt(olderTime);
        existingLive.setUpdatedAt(olderTime);

        when(doseLogRepository.existsByIdAndUserIdNot(newerId, USER_ID)).thenReturn(false);
        when(doseLogRepository.findByIdAndUserId(newerId, USER_ID)).thenReturn(Optional.empty());
        when(doseLogRepository.findByUserIdAndMedicineIdAndScheduledForAndDeletedAtIsNull(USER_ID, medicineId, scheduledFor))
            .thenReturn(Optional.of(existingLive));

        DoseLogDto incomingNewer = new DoseLogDto(
            newerId, profileId, medicineId, scheduledFor, "taken", newerTime, "", newerTime, null
        );
        PushResponse response = syncService.push(USER_ID, new SyncPayload(List.of(), List.of(), List.of(incomingNewer), List.of(), List.of()));

        assertThat(response.accepted().doseLogs()).isEqualTo(1);
        assertThat(existingLive.getDeletedAt()).isNotNull();
        verify(doseLogRepository, times(2)).save(any(DoseLogEntity.class));
    }

    @Test
    void medicineWithOnlyRequiredFieldsFillsNotNullDefaults() {
        String id = UUID.randomUUID().toString();
        String profileId = UUID.randomUUID().toString();
        Instant now = Instant.parse("2026-12-06T09:00:00Z");

        MedicineDto minimal = new MedicineDto(
            id, profileId, "Aspirin", "tablet", new BigDecimal("1"), "tablet",
            null, null, null, null, "daily", List.of("08:00"),
            List.of(), 1, LocalDate.of(2026, 12, 1), null, null, null, false, now, now, null
        );

        when(medicineRepository.existsByIdAndUserIdNot(id, USER_ID)).thenReturn(false);
        when(medicineRepository.findByIdAndUserId(id, USER_ID)).thenReturn(Optional.empty());

        PushResponse response = syncService.push(USER_ID, new SyncPayload(List.of(), List.of(minimal), List.of(), null, null));

        assertThat(response.accepted().medicines()).isEqualTo(1);
        ArgumentCaptor<MedicineEntity> captor = ArgumentCaptor.forClass(MedicineEntity.class);
        verify(medicineRepository).save(captor.capture());
        MedicineEntity saved = captor.getValue();
        assertThat(saved.getStrength()).isEmpty();
        assertThat(saved.getFood()).isEqualTo("any");
        assertThat(saved.getNotes()).isEmpty();
        assertThat(saved.getColor()).isEqualTo("#0F766E");
    }

    @Test
    void pullWithSinceReturnsChangedRowsIncludingSoftDeletedAndTakesServerTimeBeforeQueries() {
        Instant since = Instant.parse("2026-12-06T10:00:00Z");
        Instant afterSince = Instant.parse("2026-12-06T11:00:00Z");

        ProfileEntity active = new ProfileEntity();
        active.setId("p-1");
        active.setUserId(USER_ID);
        active.setName("Mom");
        active.setRelation("Mother");
        active.setColor("#0F766E");
        active.setAllergies(List.of());
        active.setConditions(List.of());
        active.setCreatedAt(afterSince);
        active.setUpdatedAt(afterSince);
        active.setServerUpdatedAt(afterSince);

        ProfileEntity softDeleted = new ProfileEntity();
        softDeleted.setId("p-2");
        softDeleted.setUserId(USER_ID);
        softDeleted.setName("Deleted");
        softDeleted.setRelation("");
        softDeleted.setColor("#0F766E");
        softDeleted.setAllergies(List.of());
        softDeleted.setConditions(List.of());
        softDeleted.setCreatedAt(since);
        softDeleted.setUpdatedAt(afterSince);
        softDeleted.setDeletedAt(afterSince);
        softDeleted.setServerUpdatedAt(afterSince);

        when(profileRepository.findByUserIdAndServerUpdatedAtAfter(USER_ID, since))
            .thenReturn(List.of(active, softDeleted));
        when(medicineRepository.findByUserIdAndServerUpdatedAtAfter(USER_ID, since)).thenReturn(List.of());
        when(doseLogRepository.findByUserIdAndServerUpdatedAtAfter(USER_ID, since)).thenReturn(List.of());
        when(vitalRepository.findByUserIdAndServerUpdatedAtAfter(USER_ID, since)).thenReturn(List.of());
        when(appointmentRepository.findByUserIdAndServerUpdatedAtAfter(USER_ID, since)).thenReturn(List.of());

        Instant beforeCall = Instant.now();
        PullResponse response = syncService.pull(USER_ID, since);
        Instant afterCall = Instant.now();

        assertThat(response.serverTime()).isBetween(beforeCall, afterCall);
        assertThat(response.profiles()).hasSize(2);
        assertThat(response.profiles().get(0).id()).isEqualTo("p-1");
        assertThat(response.profiles().get(1).id()).isEqualTo("p-2");
        assertThat(response.profiles().get(1).deletedAt()).isEqualTo(afterSince);

        verify(profileRepository, never()).findByUserId(any());
        verify(profileRepository).findByUserIdAndServerUpdatedAtAfter(USER_ID, since);
    }

    @Test
    void pullWithoutSinceQueriesAllRowsForCurrentUserOnly() {
        when(profileRepository.findByUserId(USER_ID)).thenReturn(List.of());
        when(medicineRepository.findByUserId(USER_ID)).thenReturn(List.of());
        when(doseLogRepository.findByUserId(USER_ID)).thenReturn(List.of());
        when(vitalRepository.findByUserId(USER_ID)).thenReturn(List.of());
        when(appointmentRepository.findByUserId(USER_ID)).thenReturn(List.of());

        PullResponse response = syncService.pull(USER_ID, null);

        assertThat(response.serverTime()).isNotNull();
        verify(profileRepository).findByUserId(USER_ID);
        verify(medicineRepository).findByUserId(USER_ID);
        verify(doseLogRepository).findByUserId(USER_ID);
        verify(vitalRepository).findByUserId(USER_ID);
        verify(appointmentRepository).findByUserId(USER_ID);
        verify(profileRepository, never()).findByUserIdAndServerUpdatedAtAfter(any(), any());
    }

    @Test
    void emergencyContactsListRoundTripsAndSetsPrimaryFields() {
        String id = UUID.randomUUID().toString();
        Instant now = Instant.parse("2026-12-06T12:00:00Z");
        List<EmergencyContactDto> contacts = List.of(
            new EmergencyContactDto("Tasneem", "8888888888", "Daughter"),
            new EmergencyContactDto("Saheel", "7777777777", "Son")
        );
        ProfileDto dto = new ProfileDto(
            id, "Mom", "Mother", "#0F766E", null, "",
            List.of(), List.of(), "", "", "", "", contacts, "", now, now, null
        );

        when(profileRepository.existsByIdAndUserIdNot(id, USER_ID)).thenReturn(false);
        when(profileRepository.findByIdAndUserId(id, USER_ID)).thenReturn(Optional.empty());

        syncService.push(USER_ID, new SyncPayload(List.of(dto), List.of(), List.of(), null, null));

        ArgumentCaptor<ProfileEntity> captor = ArgumentCaptor.forClass(ProfileEntity.class);
        verify(profileRepository).save(captor.capture());
        ProfileEntity saved = captor.getValue();
        assertThat(saved.getEmergencyName()).isEqualTo("Tasneem");
        assertThat(saved.getEmergencyPhone()).isEqualTo("8888888888");
        assertThat(saved.getEmergencyContacts()).containsExactly(
            new EmergencyContact("Tasneem", "8888888888", "Daughter"),
            new EmergencyContact("Saheel", "7777777777", "Son")
        );

        when(profileRepository.findByUserId(USER_ID)).thenReturn(List.of(saved));
        when(medicineRepository.findByUserId(USER_ID)).thenReturn(List.of());
        when(doseLogRepository.findByUserId(USER_ID)).thenReturn(List.of());
        when(vitalRepository.findByUserId(USER_ID)).thenReturn(List.of());
        when(appointmentRepository.findByUserId(USER_ID)).thenReturn(List.of());

        PullResponse pulled = syncService.pull(USER_ID, null);
        assertThat(pulled.profiles().get(0).emergencyContacts()).isEqualTo(contacts);
    }

    @Test
    void nullEmergencyContactsKeepsStoredList() {
        String id = UUID.randomUUID().toString();
        Instant t1 = Instant.parse("2026-12-06T10:00:00Z");
        Instant t2 = Instant.parse("2026-12-06T12:00:00Z");

        ProfileEntity existing = new ProfileEntity();
        existing.setId(id);
        existing.setUserId(USER_ID);
        existing.setUpdatedAt(t1);
        existing.setEmergencyContacts(List.of(new EmergencyContact("Tasneem", "8888888888", "Daughter")));

        when(profileRepository.existsByIdAndUserIdNot(id, USER_ID)).thenReturn(false);
        when(profileRepository.findByIdAndUserId(id, USER_ID)).thenReturn(Optional.of(existing));

        ProfileDto olderAppPayload = new ProfileDto(
            id, "Mom", "Mother", "#0F766E", null, "",
            List.of(), List.of(), "", "", "Old Name", "1111111111", null, "", t1, t2, null
        );
        syncService.push(USER_ID, new SyncPayload(List.of(olderAppPayload), List.of(), List.of(), null, null));

        assertThat(existing.getEmergencyName()).isEqualTo("Old Name");
        assertThat(existing.getEmergencyPhone()).isEqualTo("1111111111");
        assertThat(existing.getEmergencyContacts()).containsExactly(
            new EmergencyContact("Tasneem", "8888888888", "Daughter")
        );
    }

    private static ProfileDto sampleProfile(String id, String name, Instant updatedAt, Instant deletedAt) {
        return new ProfileDto(
            id, name, "Mother", "#0F766E", null, null,
            null, null, null, null, null, null, null, null,
            updatedAt, updatedAt, deletedAt
        );
    }
}
