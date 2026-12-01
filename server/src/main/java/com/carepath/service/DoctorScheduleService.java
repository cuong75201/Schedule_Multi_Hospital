package com.carepath.service;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.contracts.IDoctorSchedulingService;
import com.carepath.entities.AuditLogEntity;
import com.carepath.entities.DepartmentEntity;
import com.carepath.entities.DoctorEntity;
import com.carepath.entities.DoctorHospitalEntity;
import com.carepath.entities.DoctorHospitalId;
import com.carepath.entities.DoctorScheduleEntity;
import com.carepath.entities.DoctorServiceEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.ScheduleStatus;
import com.carepath.entities.enums.Shift;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.mapper.DoctorHospitalMapper;
import com.carepath.mapper.DoctorMapper;
import com.carepath.mapper.DoctorScheduleMapper;
import com.carepath.mapper.DoctorServiceMapper;
import com.carepath.repository.AuditLogRepository;
import com.carepath.repository.DepartmentRepository;
import com.carepath.repository.DoctorHospitalRepository;
import com.carepath.repository.DoctorRepository;
import com.carepath.repository.DoctorScheduleRepository;
import com.carepath.repository.DoctorServiceRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.ServiceRepository;

import lombok.RequiredArgsConstructor;

@Service 
@RequiredArgsConstructor 
public class DoctorScheduleService implements IDoctorSchedulingService {

    private final DoctorRepository doctorRepository;
    private final HospitalRepository hospitalRepository;
    private final DoctorHospitalRepository doctorHospitalRepository;
    private final DoctorServiceRepository doctorServiceRepository;
    private final ServiceRepository serviceRepository;
    private final DepartmentRepository departmentRepository;
    private final DoctorScheduleRepository doctorScheduleRepository;
    private final AuditLogRepository auditLogRepository;
    private final DoctorMapper doctorMapper;
    private final DoctorHospitalMapper doctorHospitalMapper;
    private final DoctorServiceMapper doctorServiceMapper;
    private final DoctorScheduleMapper doctorScheduleMapper;

    @Override
    public Doctor createDoctor(String fullName, String licenseNo, String phone, String email) {
        DoctorEntity entity = DoctorEntity.builder()
            .fullName(fullName)
            .licenseNo(licenseNo)
            .phone(phone)
            .email(email)
            .build();

        DoctorEntity saved;
        try {
            saved = doctorRepository.save(entity);
        } catch (Exception e) {
            throw new AppException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }

        return doctorMapper.toDoctor(saved);
    }

    @Override
    public DoctorHospital attachDoctorToHospital(String doctorId, String hospitalId) {
        if(doctorId == null || doctorId.isBlank() || hospitalId == null || hospitalId.isBlank())
            throw new AppException(ErrorCode.INVALID_KEY);

        UUID dId, hId;
        try {
            dId = UUID.fromString(doctorId);
            hId = UUID.fromString(hospitalId);
        } catch (Exception e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        DoctorEntity doctor = doctorRepository.findById(dId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        HospitalEntity hospital = hospitalRepository.findById(hId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        DoctorHospitalId id = new DoctorHospitalId(dId, hId);

        DoctorHospitalEntity entity = DoctorHospitalEntity.builder()
            .id(id)
            .doctor(doctor)
            .hospital(hospital)
            .build();

        DoctorHospitalEntity saved;
        try {
            saved = doctorHospitalRepository.save(entity);
        } catch (Exception e) {
            throw new AppException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }

        return doctorHospitalMapper.toDoctorHospital(saved);

    }

    @Override
    public List<DoctorService> assignDoctorServices(String doctorId, String hospitalId, List<String> serviceIds) {
        if(doctorId == null || doctorId.isBlank() || hospitalId == null || hospitalId.isBlank()
                || serviceIds == null || serviceIds.isEmpty())
            throw new AppException(ErrorCode.INVALID_KEY);

        UUID dId, hId;
        Set<UUID> serviceUUIDs = new LinkedHashSet<UUID>();
        try {
            dId = UUID.fromString(doctorId);
            hId = UUID.fromString(hospitalId);
            for(String sId: serviceIds) {
                if(sId == null || sId.isBlank()) throw new AppException(ErrorCode.INVALID_KEY);
                serviceUUIDs.add(UUID.fromString(sId));
            }
        } catch (Exception e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        DoctorEntity doctor = doctorRepository.findById(dId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        HospitalEntity hospital = hospitalRepository.findById(hId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DoctorHospitalId doctorHospitalId = new DoctorHospitalId(dId, hId);
        if(!doctorHospitalRepository.existsById(doctorHospitalId)) throw new AppException(ErrorCode.NOT_FOUND);

        List<UUID> serviceListUUID = new ArrayList<UUID>(serviceUUIDs);
        List<ServiceEntity> services = serviceRepository.findAllByIdInAndHospital_Id(serviceListUUID, hId);
        if(services.size() != serviceUUIDs.size()) throw new AppException(ErrorCode.NOT_FOUND);

        List<DoctorServiceEntity> existingAssignments = doctorServiceRepository.findAllByDoctor_IdAndHospital_Id(dId, hId);
        Set<UUID> existingServiceIds = new LinkedHashSet<UUID>();
        for(DoctorServiceEntity assignment: existingAssignments) {
            existingServiceIds.add(assignment.getService().getId());
        }

        List<DoctorServiceEntity> newAssignments = new ArrayList<DoctorServiceEntity>();
        for(ServiceEntity service: services) {
            if(!existingServiceIds.contains(service.getId())) {
                newAssignments.add(DoctorServiceEntity.builder()
                        .doctor(doctor)
                        .service(service)
                        .build());
            }
        }

        List<DoctorServiceEntity> savedAssignments;
        try {
            savedAssignments = doctorServiceRepository.saveAll(newAssignments);
        } catch (Exception e) {
            throw new AppException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }

        List<DoctorServiceEntity> allAssignments = new ArrayList<DoctorServiceEntity>(existingAssignments);
        allAssignments.addAll(savedAssignments);

        List<DoctorService> list = new ArrayList<DoctorService>();
        for (DoctorServiceEntity entity: allAssignments)
            list.add(doctorServiceMapper.toDoctorService(entity));

        return list;
    }

    @Override
    public DoctorSchedule createDoctorSchedule(String doctorId, String hospitalId, String departmentId,
            ZonedDateTime scheduleDate, Shift shift, ZonedDateTime startTime, ZonedDateTime endTime) {
        if(doctorId == null || doctorId.isBlank() || hospitalId == null || hospitalId.isBlank() || 
            scheduleDate == null || shift == null || startTime == null || endTime == null)
                throw new AppException(ErrorCode.INVALID_KEY);

        UUID dId, hId;
        try {
            dId = UUID.fromString(doctorId);
            hId = UUID.fromString(hospitalId);
        } catch (Exception e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        DoctorEntity doctor = doctorRepository.findById(dId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        HospitalEntity hospital = hospitalRepository.findById(hId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DoctorHospitalId doctorHospitalId = new DoctorHospitalId(dId, hId);
        if(!doctorHospitalRepository.existsById(doctorHospitalId)) throw new AppException(ErrorCode.NOT_FOUND);

        DepartmentEntity department = null;
        if(departmentId != null && !departmentId.isBlank()) {
            UUID dpId;
            try {
                dpId = UUID.fromString(departmentId);
            } catch (Exception e) {
                throw new AppException(ErrorCode.INVALID_KEY);
            }
            department = departmentRepository.findByIdAndHospital_Id(dpId, hId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        }

        ZoneId zone = ZoneId.of(hospital.getTimezone());
        LocalDate localScheduleDate = scheduleDate.withZoneSameInstant(zone).toLocalDate();

        ZonedDateTime localStart = startTime.withZoneSameInstant(zone);
        ZonedDateTime localEnd = endTime.withZoneSameInstant(zone);
        if(!localStart.toLocalDate().equals(localScheduleDate) || !localEnd.toLocalDate().equals(localScheduleDate))
            throw new AppException(ErrorCode.INVALID_KEY);

        LocalTime start = localStart.toLocalTime();
        LocalTime end = localEnd.toLocalTime();
        if(!start.isBefore(end)) throw new AppException(ErrorCode.INVALID_KEY);

        if(doctorScheduleRepository.existsByDoctor_IdAndHospital_IdAndScheduleDateAndShift(dId, hId, localScheduleDate, shift))
            throw new AppException(ErrorCode.CONFLICT);

        List<DoctorScheduleEntity> sameDaySchedules = doctorScheduleRepository.findAllByDoctor_IdAndHospital_IdAndScheduleDate(dId, hId, localScheduleDate);
        for(DoctorScheduleEntity existing: sameDaySchedules) {
            if(start.isBefore(existing.getEndTime()) && end.isAfter(existing.getStartTime()))
                throw new AppException(ErrorCode.CONFLICT);
        }

        DoctorScheduleEntity entity = DoctorScheduleEntity.builder()
                .doctor(doctor)
                .hospital(hospital)
                .department(department)
                .scheduleDate(localScheduleDate)
                .shift(shift)
                .startTime(start)
                .endTime(end)
                .build();

        DoctorScheduleEntity saved;
        try {
            saved = doctorScheduleRepository.save(entity);
        } catch (Exception e) {
            throw new AppException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }

        return doctorScheduleMapper.toDoctorSchedule(saved);
    }

    @Override
    @Transactional
    public DoctorSchedule setScheduleLeave(String scheduleId, String reason) {
        if(scheduleId == null || scheduleId.isBlank() || reason == null || reason.isBlank())
            throw new AppException(ErrorCode.INVALID_KEY);

        UUID id;
        try {
            id = UUID.fromString(scheduleId);
        } catch (Exception e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        DoctorScheduleEntity entity = doctorScheduleRepository.findById(id).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        if(entity.getStatus() == ScheduleStatus.LEAVE)
            throw new AppException(ErrorCode.CONFLICT);

        ScheduleStatus oldStatus = entity.getStatus();
        entity.setStatus(ScheduleStatus.LEAVE);

        DoctorScheduleEntity saved;
        try {
            saved = doctorScheduleRepository.save(entity);
        } catch (Exception e) {
            throw new AppException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }

        AuditLogEntity auditLog = AuditLogEntity.builder()
                .hospital(saved.getHospital())
                .actorId("SYSTEM")
                .actorType("SYSTEM")
                .action("UPDATE")
                .entityType("DoctorSchedule")
                .entityId(saved.getId().toString())
                .oldValue(Map.<String, Object>of("status", oldStatus.name()))
                .newValue(Map.<String, Object>of(
                        "status", saved.getStatus().name(),
                        "reason", reason
                ))
                .build();

        try {
            auditLogRepository.save(auditLog);
        } catch (Exception e) {
            throw new AppException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }

        return doctorScheduleMapper.toDoctorSchedule(saved);
    }

    @Override
    public List<DoctorSchedule> getSchedulesByHospitalDate(String hospitalId, ZonedDateTime date) {
        if(hospitalId == null || hospitalId.isBlank() || date == null)
            throw new AppException(ErrorCode.INVALID_KEY);

        UUID hId;
        try {
            hId = UUID.fromString(hospitalId);
        } catch (Exception e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        HospitalEntity hospital = hospitalRepository.findById(hId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        LocalDate localDate = date.withZoneSameInstant(ZoneId.of(hospital.getTimezone())).toLocalDate();

        List<DoctorScheduleEntity> entities = doctorScheduleRepository.findAllByHospital_IdAndScheduleDate(hId, localDate);

        List<DoctorSchedule> schedules = new ArrayList<DoctorSchedule>();
        for(DoctorScheduleEntity entity: entities)
            schedules.add(doctorScheduleMapper.toDoctorSchedule(entity));

        return schedules;
    }

    @Override
    public boolean isDoctorAvailableForService(String doctorId, String hospitalId, String serviceId) {
        if(doctorId == null || doctorId.isBlank() || hospitalId == null || hospitalId.isBlank()
                || serviceId == null || serviceId.isBlank())
            throw new AppException(ErrorCode.INVALID_KEY);

        UUID dId, hId, sId;
        try {
            dId = UUID.fromString(doctorId);
            hId = UUID.fromString(hospitalId);
            sId = UUID.fromString(serviceId);
        } catch (Exception e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        DoctorHospitalId doctorHospitalId = new DoctorHospitalId(dId, hId);
        DoctorHospitalEntity doctorHospital = doctorHospitalRepository.findById(doctorHospitalId).orElse(null);
        if(doctorHospital == null || doctorHospital.getStatus() != EntityStatus.ACTIVE)
            return false;

        if(!doctorServiceRepository.existsByDoctor_IdAndHospital_IdAndService_Id(dId, hId, sId))
            return false;

        return doctorScheduleRepository.existsByDoctor_IdAndHospital_IdAndStatus(dId, hId, ScheduleStatus.ACTIVE);
    }

}
