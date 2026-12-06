package com.medic.server.controller;

import com.medic.server.dto.PushResponse;
import com.medic.server.dto.SyncPayload;
import com.medic.server.service.SyncService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/sync")
public class SyncController {

    private final SyncService syncService;

    public SyncController(SyncService syncService) {
        this.syncService = syncService;
    }

    @PostMapping
    public PushResponse push(@Valid @RequestBody SyncPayload payload, Authentication authentication) {
        return syncService.push(authentication.getName(), payload);
    }
}
