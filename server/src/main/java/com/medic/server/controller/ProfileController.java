package com.medic.server.controller;

import com.medic.server.dto.AdherenceSummaryDto;
import com.medic.server.dto.DoseLogDto;
import com.medic.server.dto.MedicineDto;
import com.medic.server.dto.ProfileDto;
import com.medic.server.service.ProfileService;
import java.time.LocalDate;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/profiles")
public class ProfileController {

    private final ProfileService profileService;

    public ProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    @GetMapping
    public List<ProfileDto> listProfiles(Authentication authentication) {
        return profileService.listProfiles(authentication.getName());
    }

    @GetMapping("/{id}/medicines")
    public List<MedicineDto> listMedicines(@PathVariable String id, Authentication authentication) {
        return profileService.listMedicines(authentication.getName(), id);
    }

    @GetMapping("/{id}/dose-logs")
    public List<DoseLogDto> listDoseLogs(
        @PathVariable String id,
        @RequestParam LocalDate from,
        @RequestParam LocalDate to,
        Authentication authentication
    ) {
        return profileService.listDoseLogs(authentication.getName(), id, from, to);
    }

    @GetMapping("/{id}/adherence")
    public AdherenceSummaryDto getAdherence(
        @PathVariable String id,
        @RequestParam(defaultValue = "30") int days,
        Authentication authentication
    ) {
        return profileService.getAdherence(authentication.getName(), id, days);
    }
}
