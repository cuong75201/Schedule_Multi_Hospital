package com.carepath.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.carepath.entities.ServiceEntity;

public interface ServiceRepository extends JpaRepository<ServiceEntity, UUID> {

}
