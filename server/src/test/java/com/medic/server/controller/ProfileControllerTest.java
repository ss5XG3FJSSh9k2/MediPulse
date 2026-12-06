package com.medic.server.controller;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.medic.server.config.SecurityConfig;
import com.medic.server.dto.AdherenceSummaryDto;
import com.medic.server.dto.DoseLogDto;
import com.medic.server.dto.MedicineDto;
import com.medic.server.dto.ProfileDto;
import com.medic.server.exception.ApiExceptionHandler;
import com.medic.server.exception.NotFoundException;
import com.medic.server.security.JwtAuthFilter;
import com.medic.server.security.JwtService;
import com.medic.server.service.ProfileService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ProfileController.class)
@Import({SecurityConfig.class, JwtAuthFilter.class, JwtService.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "app.jwt.secret=test-secret-key-at-least-32-bytes-long")
class ProfileControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private ProfileService profileService;

    @Test
    void listProfilesReturns200() throws Exception {
        String token = jwtService.generateToken("user-1");
        Instant now = Instant.parse("2026-12-06T10:00:00Z");
        when(profileService.listProfiles("user-1")).thenReturn(List.of(
            new ProfileDto("p-1", "Mom", "Mother", "#0F766E", null, "", List.of(), List.of(),
                "", "", "", "", List.of(), "", now, now, null)
        ));

        mockMvc.perform(get("/api/profiles")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value("p-1"))
            .andExpect(jsonPath("$[0].name").value("Mom"));
    }

    @Test
    void listMedicinesReturns200() throws Exception {
        String token = jwtService.generateToken("user-1");
        Instant now = Instant.parse("2026-12-06T10:00:00Z");
        when(profileService.listMedicines("user-1", "p-1")).thenReturn(List.of(
            new MedicineDto("m-1", "p-1", "Metformin", "tablet", new BigDecimal("1"), "tablet",
                "500 mg", "after_food", "", "#0F766E", "daily", List.of("08:00"), List.of(),
                1, LocalDate.of(2026, 12, 1), null, null, null, false, now, now, null)
        ));

        mockMvc.perform(get("/api/profiles/p-1/medicines")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value("m-1"))
            .andExpect(jsonPath("$[0].name").value("Metformin"));
    }

    @Test
    void listDoseLogsReturns200() throws Exception {
        String token = jwtService.generateToken("user-1");
        Instant now = Instant.parse("2026-12-06T10:00:00Z");
        when(profileService.listDoseLogs(eq("user-1"), eq("p-1"),
            eq(LocalDate.of(2026, 12, 1)), eq(LocalDate.of(2026, 12, 6))))
            .thenReturn(List.of(
                new DoseLogDto("d-1", "p-1", "m-1", "2026-12-06T08:00", "taken", now, "", now, null)
            ));

        mockMvc.perform(get("/api/profiles/p-1/dose-logs")
                .param("from", "2026-12-01")
                .param("to", "2026-12-06")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value("d-1"))
            .andExpect(jsonPath("$[0].status").value("taken"));
    }

    @Test
    void getAdherenceReturns200() throws Exception {
        String token = jwtService.generateToken("user-1");
        when(profileService.getAdherence("user-1", "p-1", 30)).thenReturn(
            new AdherenceSummaryDto("p-1", 30, List.of(
                new AdherenceSummaryDto.MedicineAdherence("m-1", "Metformin", 5, 1)
            ))
        );

        mockMvc.perform(get("/api/profiles/p-1/adherence")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.profileId").value("p-1"))
            .andExpect(jsonPath("$.days").value(30))
            .andExpect(jsonPath("$.medicines[0].taken").value(5))
            .andExpect(jsonPath("$.medicines[0].skipped").value(1));
    }

    @Test
    void foreignProfileIdReturns404Not403() throws Exception {
        String token = jwtService.generateToken("user-1");
        when(profileService.listMedicines("user-1", "other-user-profile"))
            .thenThrow(new NotFoundException("Profile not found"));

        mockMvc.perform(get("/api/profiles/other-user-profile/medicines")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.message").value("Profile not found"));
    }
}
