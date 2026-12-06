package com.medic.server.repository;

import com.medic.server.entity.MedicineEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MedicineRepository extends JpaRepository<MedicineEntity, String> {

    Optional<MedicineEntity> findByIdAndUserId(String id, String userId);

    boolean existsByIdAndUserIdNot(String id, String userId);

    List<MedicineEntity> findByUserId(String userId);

    List<MedicineEntity> findByUserIdAndProfileIdAndDeletedAtIsNull(String userId, String profileId);

    List<MedicineEntity> findByUserIdAndServerUpdatedAtAfter(String userId, Instant since);
}
