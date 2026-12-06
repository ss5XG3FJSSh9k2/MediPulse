package com.medic.server.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medic.server.config.SecurityConfig;
import com.medic.server.entity.User;
import com.medic.server.exception.ApiExceptionHandler;
import com.medic.server.repository.UserRepository;
import com.medic.server.security.JwtAuthFilter;
import com.medic.server.security.JwtService;
import com.medic.server.service.AuthService;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@WebMvcTest(AuthController.class)
@Import({SecurityConfig.class, JwtAuthFilter.class, JwtService.class, AuthService.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "app.jwt.secret=test-secret-key-at-least-32-bytes-long")
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @MockitoBean
    private UserRepository userRepository;

    private Map<String, User> usersById;
    private Map<String, User> usersByEmail;

    @BeforeEach
    void setUp() {
        usersById = new ConcurrentHashMap<>();
        usersByEmail = new ConcurrentHashMap<>();

        when(userRepository.existsByEmail(any())).thenAnswer(inv ->
            usersByEmail.containsKey(inv.getArgument(0, String.class))
        );
        when(userRepository.findByEmail(any())).thenAnswer(inv ->
            Optional.ofNullable(usersByEmail.get(inv.getArgument(0, String.class)))
        );
        when(userRepository.findById(any())).thenAnswer(inv ->
            Optional.ofNullable(usersById.get(inv.getArgument(0, String.class)))
        );
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User user = inv.getArgument(0, User.class);
            usersById.put(user.getId(), user);
            usersByEmail.put(user.getEmail(), user);
            return user;
        });
    }

    @Test
    void registerThenLoginAndMeWork() throws Exception {
        String registerBody = objectMapper.writeValueAsString(Map.of(
            "name", "Tasneem",
            "email", "tasneem@example.com",
            "password", "secret123"
        ));

        MvcResult registerResult = mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(registerBody))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andExpect(jsonPath("$.user.id").isNotEmpty())
            .andExpect(jsonPath("$.user.name").value("Tasneem"))
            .andExpect(jsonPath("$.user.email").value("tasneem@example.com"))
            .andReturn();

        JsonNode registerJson = objectMapper.readTree(registerResult.getResponse().getContentAsString());
        String userId = registerJson.get("user").get("id").asText();

        String loginBody = objectMapper.writeValueAsString(Map.of(
            "email", "tasneem@example.com",
            "password", "secret123"
        ));

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(loginBody))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andExpect(jsonPath("$.user.id").value(userId))
            .andReturn();

        String token = objectMapper.readTree(loginResult.getResponse().getContentAsString())
            .get("token").asText();

        mockMvc.perform(get("/api/me")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(userId))
            .andExpect(jsonPath("$.name").value("Tasneem"))
            .andExpect(jsonPath("$.email").value("tasneem@example.com"));
    }

    @Test
    void wrongPasswordGives401() throws Exception {
        String registerBody = objectMapper.writeValueAsString(Map.of(
            "name", "Tasneem",
            "email", "tasneem@example.com",
            "password", "secret123"
        ));
        mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(registerBody))
            .andExpect(status().isCreated());

        String badLogin = objectMapper.writeValueAsString(Map.of(
            "email", "tasneem@example.com",
            "password", "wrongpass"
        ));
        mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(badLogin))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.message").value("Wrong email or password"));
    }

    @Test
    void duplicateEmailGives409() throws Exception {
        String registerBody = objectMapper.writeValueAsString(Map.of(
            "name", "Tasneem",
            "email", "tasneem@example.com",
            "password", "secret123"
        ));
        mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(registerBody))
            .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(registerBody))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.message").value("Email already registered"));
    }

    @Test
    void meWithoutTokenGives401() throws Exception {
        mockMvc.perform(get("/api/me"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.message").value("Unauthorized"));
    }

    @Test
    void registerWithInvalidFieldsGives400WithFields() throws Exception {
        String invalidBody = objectMapper.writeValueAsString(Map.of(
            "name", "",
            "email", "",
            "password", "123"
        ));

        mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(invalidBody))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Please check the fields"))
            .andExpect(jsonPath("$.fields.name").isNotEmpty())
            .andExpect(jsonPath("$.fields.email").isNotEmpty())
            .andExpect(jsonPath("$.fields.password").isNotEmpty());
    }
}
