package com.medic.server.exception;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

class ApiExceptionHandlerTest {

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new TestController())
            .setControllerAdvice(new ApiExceptionHandler())
            .build();
    }

    @Test
    void validationErrorReturns400WithFields() throws Exception {
        mockMvc.perform(post("/test/validate")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Please check the fields"))
            .andExpect(jsonPath("$.fields.name").value("must not be blank"));
    }

    @Test
    void notFoundExceptionReturns404() throws Exception {
        mockMvc.perform(get("/test/not-found"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.message").value("Profile not found"))
            .andExpect(jsonPath("$.fields").doesNotExist());
    }

    @Test
    void unknownExceptionReturns500() throws Exception {
        mockMvc.perform(get("/test/boom"))
            .andExpect(status().isInternalServerError())
            .andExpect(jsonPath("$.message").value("Something went wrong"));
    }

    @Test
    void wrongMethodReturns405() throws Exception {
        mockMvc.perform(get("/test/validate"))
            .andExpect(status().isMethodNotAllowed())
            .andExpect(jsonPath("$.message").value("Method not allowed"));
    }

    @Test
    void wrongContentTypeReturns415() throws Exception {
        mockMvc.perform(post("/test/validate")
                .contentType(MediaType.TEXT_PLAIN)
                .content("hello"))
            .andExpect(status().isUnsupportedMediaType())
            .andExpect(jsonPath("$.message").value("Unsupported content type"));
    }

    @RestController
    static class TestController {

        @PostMapping("/test/validate")
        public void validate(@Valid @RequestBody SamplePayload payload) {
        }

        @GetMapping("/test/not-found")
        public void notFound() {
            throw new NotFoundException("Profile not found");
        }

        @GetMapping("/test/boom")
        public void boom() {
            throw new RuntimeException("database exploded");
        }
    }

    static class SamplePayload {

        @NotBlank
        private String name;

        public String getName() {
            return name;
        }

        public void setName(String name) {
            this.name = name;
        }
    }
}
