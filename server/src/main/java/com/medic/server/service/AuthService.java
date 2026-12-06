package com.medic.server.service;

import com.medic.server.dto.AuthResponse;
import com.medic.server.dto.LoginRequest;
import com.medic.server.dto.RegisterRequest;
import com.medic.server.dto.UserResponse;
import com.medic.server.entity.User;
import com.medic.server.exception.ConflictException;
import com.medic.server.exception.UnauthorizedException;
import com.medic.server.repository.UserRepository;
import com.medic.server.security.JwtService;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    public AuthResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.getEmail());
        if (userRepository.existsByEmail(email)) {
            throw new ConflictException("Email already registered");
        }

        User user = new User(
            UUID.randomUUID().toString(),
            request.getName().trim(),
            email,
            passwordEncoder.encode(request.getPassword()),
            Instant.now()
        );
        userRepository.save(user);

        String token = jwtService.generateToken(user.getId());
        return new AuthResponse(token, toUserResponse(user));
    }

    public AuthResponse login(LoginRequest request) {
        String email = normalizeEmail(request.getEmail());
        User user = userRepository.findByEmail(email)
            .orElseThrow(() -> new UnauthorizedException("Wrong email or password"));

        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new UnauthorizedException("Wrong email or password");
        }

        String token = jwtService.generateToken(user.getId());
        return new AuthResponse(token, toUserResponse(user));
    }

    public UserResponse getCurrentUser(String userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new UnauthorizedException("Unauthorized"));
        return toUserResponse(user);
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static UserResponse toUserResponse(User user) {
        return new UserResponse(user.getId(), user.getName(), user.getEmail());
    }
}
