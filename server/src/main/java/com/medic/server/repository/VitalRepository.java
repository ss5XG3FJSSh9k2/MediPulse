package com.medic.server.repository;

import com.medic.server.entity.VitalEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VitalRepository extends JpaRepository<VitalEntity, String> {

    Optional<VitalEntity> findByIdAndUserId(String id, String userId);

    boolean existsByIdAndUserIdNot(String id, String userId);

    List<VitalEntity> findByUserId(String userId);

    List<VitalEntity> findByUserIdAndServerUpdatedAtAfter(String userId, Instant since);
}
