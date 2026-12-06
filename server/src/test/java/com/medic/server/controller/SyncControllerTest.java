package com.medic.server.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.medic.server.config.SecurityConfig;
import com.medic.server.dto.PullResponse;
import com.medic.server.dto.PushResponse;
import com.medic.server.exception.ApiExceptionHandler;
import com.medic.server.security.JwtAuthFilter;
import com.medic.server.security.JwtService;
import com.medic.server.service.SyncService;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(SyncController.class)
@Import({SecurityConfig.class, JwtAuthFilter.class, JwtService.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "app.jwt.secret=test-secret-key-at-least-32-bytes-long")
class SyncControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private SyncService syncService;

    @Test
    void pushWithoutTokenGives401() throws Exception {
        mockMvc.perform(post("/api/sync")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"profiles\":[],\"medicines\":[],\"doseLogs\":[]}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.message").value("Unauthorized"));
    }

    @Test
    void pushWithTokenReturnsAcceptedCounts() throws Exception {
        String token = jwtService.generateToken("user-1");
        when(syncService.push(eq("user-1"), any())).thenReturn(
            new PushResponse(Instant.parse("2026-12-06T12:00:00Z"), new PushResponse.AcceptedCounts(1, 0, 0, 0, 0))
        );

        mockMvc.perform(post("/api/sync")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"profiles\":[],\"medicines\":[],\"doseLogs\":[]}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.serverTime").value("2026-12-06T12:00:00Z"))
            .andExpect(jsonPath("$.accepted.profiles").value(1));
    }

    @Test
    void pullWithoutTokenGives401() throws Exception {
        mockMvc.perform(get("/api/sync"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.message").value("Unauthorized"));
    }

    @Test
    void pullWithTokenWithoutSinceReturnsPullResponse() throws Exception {
        String token = jwtService.generateToken("user-1");
        when(syncService.pull(eq("user-1"), isNull())).thenReturn(
            new PullResponse(
                Instant.parse("2026-12-06T12:00:00Z"),
                List.of(), List.of(), List.of(), List.of(), List.of()
            )
        );

        mockMvc.perform(get("/api/sync")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.serverTime").value("2026-12-06T12:00:00Z"))
            .andExpect(jsonPath("$.profiles").isArray());
    }

    @Test
    void pullWithSincePassesParsedInstant() throws Exception {
        String token = jwtService.generateToken("user-1");
        Instant since = Instant.parse("2026-12-06T10:00:00Z");
        when(syncService.pull("user-1", since)).thenReturn(
            new PullResponse(
                Instant.parse("2026-12-06T12:00:00Z"),
                List.of(), List.of(), List.of(), List.of(), List.of()
            )
        );

        mockMvc.perform(get("/api/sync")
                .param("since", "2026-12-06T10:00:00Z")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.serverTime").value("2026-12-06T12:00:00Z"));
    }

    @Test
    void pushWithSixEmergencyContactsGives400() throws Exception {
        String token = jwtService.generateToken("user-1");
        String body = """
            {
              "profiles": [{
                "id": "p-1",
                "name": "Mom",
                "relation": "Mother",
                "color": "#0F766E",
                "emergencyContacts": [
                  {"name":"A","phone":"1","relation":"Sister"},
                  {"name":"B","phone":"2","relation":"Brother"},
                  {"name":"C","phone":"3","relation":"Father"},
                  {"name":"D","phone":"4","relation":"Mother"},
                  {"name":"E","phone":"5","relation":"Friend"},
                  {"name":"F","phone":"6","relation":"Neighbor"}
                ],
                "createdAt": "2026-12-06T10:00:00Z",
                "updatedAt": "2026-12-06T10:00:00Z"
              }],
              "medicines": [],
              "doseLogs": []
            }
            """;

        mockMvc.perform(post("/api/sync")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Please check the fields"));
    }
}
