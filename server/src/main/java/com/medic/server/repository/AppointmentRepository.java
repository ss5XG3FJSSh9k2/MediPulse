package com.medic.server.repository;

import com.medic.server.entity.AppointmentEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppointmentRepository extends JpaRepository<AppointmentEntity, String> {

    Optional<AppointmentEntity> findByIdAndUserId(String id, String userId);

    boolean existsByIdAndUserIdNot(String id, String userId);

    List<AppointmentEntity> findByUserId(String userId);

    List<AppointmentEntity> findByUserIdAndServerUpdatedAtAfter(String userId, Instant since);
}
