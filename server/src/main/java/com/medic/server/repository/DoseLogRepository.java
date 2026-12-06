package com.medic.server.repository;

import com.medic.server.entity.DoseLogEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DoseLogRepository extends JpaRepository<DoseLogEntity, String> {

    Optional<DoseLogEntity> findByIdAndUserId(String id, String userId);

    boolean existsByIdAndUserIdNot(String id, String userId);

    Optional<DoseLogEntity> findByUserIdAndMedicineIdAndScheduledForAndDeletedAtIsNull(
        String userId,
        String medicineId,
        String scheduledFor
    );

    List<DoseLogEntity> findByUserId(String userId);

    List<DoseLogEntity> findByUserIdAndProfileIdAndDeletedAtIsNullAndLoggedAtBetween(
        String userId,
        String profileId,
        Instant from,
        Instant to
    );

    List<DoseLogEntity> findByUserIdAndServerUpdatedAtAfter(String userId, Instant since);
}
