package com.medic.server.entity;

public record EmergencyContact(
    String name,
    String phone,
    String relation
) {
}
