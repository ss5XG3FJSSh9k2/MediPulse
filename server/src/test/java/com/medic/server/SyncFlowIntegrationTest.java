package com.medic.server;

import static org.assertj.core.api.Assertions.assertThat;

import com.medic.server.dto.AuthResponse;
import com.medic.server.dto.DoseLogDto;
import com.medic.server.dto.EmergencyContactDto;
import com.medic.server.dto.LoginRequest;
import com.medic.server.dto.MedicineDto;
import com.medic.server.dto.ProfileDto;
import com.medic.server.dto.PullResponse;
import com.medic.server.dto.PushResponse;
import com.medic.server.dto.RegisterRequest;
import com.medic.server.dto.SyncPayload;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class SyncFlowIntegrationTest {

    @LocalServerPort
    private int port;

    @Test
    void fullSyncFlowAcrossTwoPhonesIncludingSoftDelete() {
        RestClient client = RestClient.create("http://localhost:" + port);

        String email = "sync-flow-" + UUID.randomUUID() + "@example.com";
        ResponseEntity<AuthResponse> registerRes = client.post()
            .uri("/api/auth/register")
            .body(new RegisterRequest("Tasneem", email, "secret123"))
            .retrieve()
            .toEntity(AuthResponse.class);

        assertThat(registerRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(registerRes.getBody()).isNotNull();
        String phone1Token = registerRes.getBody().getToken();

        // Phone 1 pushes 1 profile, 1 medicine, and 1 dose log
        String profileId = UUID.randomUUID().toString();
        String medicineId = UUID.randomUUID().toString();
        String doseLogId = UUID.randomUUID().toString();
        Instant t1 = Instant.parse("2026-12-06T10:00:00Z");

        ProfileDto profile = new ProfileDto(
            profileId, "Mom", "Mother", "#0F766E", LocalDate.of(1965, 4, 12), "O+",
            List.of("Penicillin"), List.of("Asthma"), "Dr. Rao", "9999999999",
            "Tasneem", "8888888888",
            List.of(new EmergencyContactDto("Tasneem", "8888888888", "Daughter")),
            "", t1, t1, null
        );
        MedicineDto medicine = new MedicineDto(
            medicineId, profileId, "Metformin", "tablet", new BigDecimal("1.00"), "tablet",
            "500 mg", "after_food", "", "#0F766E", "daily", List.of("08:00"),
            List.of(), 1, LocalDate.of(2026, 12, 1), null, null, null, false, t1, t1, null
        );
        DoseLogDto doseLog = new DoseLogDto(
            doseLogId, profileId, medicineId, "2026-12-06T08:00", "taken", t1, "", t1, null
        );

        PushResponse push1 = client.post()
            .uri("/api/sync")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + phone1Token)
            .body(new SyncPayload(List.of(profile), List.of(medicine), List.of(doseLog), List.of(), List.of()))
            .retrieve()
            .body(PushResponse.class);

        assertThat(push1).isNotNull();
        assertThat(push1.accepted().profiles()).isEqualTo(1);
        assertThat(push1.accepted().medicines()).isEqualTo(1);
        assertThat(push1.accepted().doseLogs()).isEqualTo(1);

        // Second "phone" signs in to the same account and pulls everything
        AuthResponse phone2Login = client.post()
            .uri("/api/auth/login")
            .body(new LoginRequest(email, "secret123"))
            .retrieve()
            .body(AuthResponse.class);

        assertThat(phone2Login).isNotNull();
        String phone2Token = phone2Login.getToken();

        PullResponse phone2Pull1 = client.get()
            .uri("/api/sync")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + phone2Token)
            .retrieve()
            .body(PullResponse.class);

        assertThat(phone2Pull1).isNotNull();
        assertThat(phone2Pull1.profiles()).extracting(ProfileDto::id).containsExactly(profileId);
        assertThat(phone2Pull1.medicines()).extracting(MedicineDto::id).containsExactly(medicineId);
        assertThat(phone2Pull1.doseLogs()).extracting(DoseLogDto::id).containsExactly(doseLogId);
        Instant phone2Since = phone2Pull1.serverTime();

        // Phone 1 soft-deletes the medicine
        Instant t2 = Instant.parse("2026-12-06T11:00:00Z");
        MedicineDto deletedMedicine = new MedicineDto(
            medicineId, profileId, "Metformin", "tablet", new BigDecimal("1.00"), "tablet",
            "500 mg", "after_food", "", "#0F766E", "daily", List.of("08:00"),
            List.of(), 1, LocalDate.of(2026, 12, 1), null, null, null, false, t1, t2, t2
        );

        PushResponse push2 = client.post()
            .uri("/api/sync")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + phone1Token)
            .body(new SyncPayload(List.of(), List.of(deletedMedicine), List.of(), List.of(), List.of()))
            .retrieve()
            .body(PushResponse.class);

        assertThat(push2).isNotNull();
        assertThat(push2.accepted().medicines()).isEqualTo(1);

        // Phone 2 pulls incremental changes since its last sync and sees the soft delete
        PullResponse phone2Pull2 = client.get()
            .uri("/api/sync?since={since}", phone2Since.toString())
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + phone2Token)
            .retrieve()
            .body(PullResponse.class);

        assertThat(phone2Pull2).isNotNull();
        assertThat(phone2Pull2.profiles()).isEmpty();
        assertThat(phone2Pull2.doseLogs()).isEmpty();
        assertThat(phone2Pull2.medicines()).hasSize(1);
        assertThat(phone2Pull2.medicines().get(0).id()).isEqualTo(medicineId);
        assertThat(phone2Pull2.medicines().get(0).deletedAt()).isEqualTo(t2);
    }
}
