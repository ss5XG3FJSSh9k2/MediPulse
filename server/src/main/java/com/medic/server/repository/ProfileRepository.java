package com.medic.server.repository;

import com.medic.server.entity.ProfileEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProfileRepository extends JpaRepository<ProfileEntity, String> {

    Optional<ProfileEntity> findByIdAndUserId(String id, String userId);

    boolean existsByIdAndUserIdNot(String id, String userId);

    List<ProfileEntity> findByUserId(String userId);

    List<ProfileEntity> findByUserIdAndDeletedAtIsNull(String userId);

    List<ProfileEntity> findByUserIdAndServerUpdatedAtAfter(String userId, Instant since);
}
