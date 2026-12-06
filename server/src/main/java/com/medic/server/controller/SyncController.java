package com.medic.server.controller;

import com.medic.server.dto.PullResponse;
import com.medic.server.dto.PushResponse;
import com.medic.server.dto.SyncPayload;
import com.medic.server.service.SyncService;
import jakarta.validation.Valid;
import java.time.Instant;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/sync")
public class SyncController {

    private final SyncService syncService;

    public SyncController(SyncService syncService) {
        this.syncService = syncService;
    }

    @GetMapping
    public PullResponse pull(
        @RequestParam(required = false) Instant since,
        Authentication authentication
    ) {
        return syncService.pull(authentication.getName(), since);
    }

    @PostMapping
    public PushResponse push(@Valid @RequestBody SyncPayload payload, Authentication authentication) {
        return syncService.push(authentication.getName(), payload);
    }
}
