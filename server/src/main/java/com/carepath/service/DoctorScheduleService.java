package com.carepath.service;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.dao.DataIntegrityViolationException;

import com.carepath.contracts.IDoctorSchedulingService;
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
    private final AdminAuditLogger adminAuditLogger;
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
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        return doctorMapper.toDoctor(saved);
    }

    @Override
    @Transactional
    public Doctor createDoctorForHospital(UUID hospitalId, String fullName, String licenseNo, String phone,
            String email) {
        HospitalEntity hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DoctorEntity doctor = DoctorEntity.builder()
                .fullName(fullName)
                .licenseNo(licenseNo)
                .phone(phone)
                .email(email)
                .build();

        try {
            DoctorEntity savedDoctor = doctorRepository.saveAndFlush(doctor);
            DoctorHospitalEntity assignment = DoctorHospitalEntity.builder()
                    .id(new DoctorHospitalId(savedDoctor.getId(), hospitalId))
                    .doctor(savedDoctor)
                    .hospital(hospital)
                    .build();
            doctorHospitalRepository.saveAndFlush(assignment);
            adminAuditLogger.log(hospitalId, "CREATE", "Doctor", savedDoctor.getId().toString(), null,
                    Map.of("fullName", savedDoctor.getFullName()));
            return doctorMapper.toDoctor(savedDoctor);
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<Doctor> getDoctorsByHospital(UUID hospitalId) {
        return getDoctorsByHospital(hospitalId, false);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Doctor> getDoctorsByHospital(UUID hospitalId, boolean includeInactive) {
        if (!hospitalRepository.existsById(hospitalId)) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        List<DoctorHospitalEntity> assignments = includeInactive
                ? doctorHospitalRepository.findAllByHospital_Id(hospitalId)
                : doctorHospitalRepository.findAllByHospital_IdAndStatus(hospitalId, EntityStatus.ACTIVE);
        return assignments
                .stream()
                .map(assignment -> {
                    Doctor doctor = doctorMapper.toDoctor(assignment.getDoctor());
                    return new Doctor(
                            doctor.id(),
                            doctor.fullName(),
                            doctor.licenseNo(),
                            doctor.phone(),
                            doctor.email(),
                            assignment.getStatus(),
                            doctor.createdAt());
                })
                .toList();
    }

    @Override
    @Transactional
    public Doctor updateDoctorForHospital(UUID hospitalId, UUID doctorId, String fullName, String licenseNo,
            String phone, String email) {
        DoctorHospitalId assignmentId = new DoctorHospitalId(doctorId, hospitalId);
        doctorHospitalRepository.findById(assignmentId)
                .filter(assignment -> assignment.getStatus() == EntityStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DoctorEntity doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        Map<String, Object> oldValue = new HashMap<>();
        oldValue.put("fullName", doctor.getFullName());
        oldValue.put("licenseNo", doctor.getLicenseNo());
        oldValue.put("phone", doctor.getPhone());
        oldValue.put("email", doctor.getEmail());
        doctor.setFullName(fullName.strip());
        doctor.setLicenseNo(licenseNo);
        doctor.setPhone(phone);
        doctor.setEmail(email);
        DoctorEntity updated = doctorRepository.save(doctor);
        Map<String, Object> newValue = new HashMap<>();
        newValue.put("fullName", updated.getFullName());
        newValue.put("licenseNo", updated.getLicenseNo());
        newValue.put("phone", updated.getPhone());
        newValue.put("email", updated.getEmail());
        adminAuditLogger.log(hospitalId, "UPDATE", "Doctor", doctorId.toString(), oldValue, newValue);
        return doctorMapper.toDoctor(updated);
    }

    @Override
    @Transactional
    public void deactivateDoctorForHospital(UUID hospitalId, UUID doctorId) {
        DoctorHospitalEntity assignment = doctorHospitalRepository
                .findById(new DoctorHospitalId(doctorId, hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        if (assignment.getStatus() == EntityStatus.INACTIVE) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        String oldStatus = assignment.getStatus().name();
        assignment.setStatus(EntityStatus.INACTIVE);
        doctorHospitalRepository.save(assignment);
        adminAuditLogger.log(hospitalId, "DEACTIVATE", "DoctorHospital", doctorId.toString(),
                Map.of("status", oldStatus),
                Map.of("status", EntityStatus.INACTIVE.name()));
    }

    @Override
    @Transactional
    public void activateDoctorForHospital(UUID hospitalId, UUID doctorId) {
        DoctorHospitalEntity assignment = doctorHospitalRepository
                .findById(new DoctorHospitalId(doctorId, hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        if (assignment.getStatus() != EntityStatus.INACTIVE) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        String oldStatus = assignment.getStatus().name();
        assignment.setStatus(EntityStatus.ACTIVE);
        doctorHospitalRepository.save(assignment);
        adminAuditLogger.log(hospitalId, "ACTIVATE", "DoctorHospital", doctorId.toString(),
                Map.of("status", oldStatus), Map.of("status", assignment.getStatus().name()));
    }

    @Override
    public DoctorHospital attachDoctorToHospital(UUID doctorId, UUID hospitalId) {
        DoctorEntity doctor = doctorRepository.findById(doctorId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        DoctorHospitalId id = new DoctorHospitalId(doctorId, hospitalId);

        if (doctorHospitalRepository.existsById(id)) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        DoctorHospitalEntity entity = DoctorHospitalEntity.builder()
            .id(id)
            .doctor(doctor)
            .hospital(hospital)
            .build();

        DoctorHospitalEntity saved;
        try {
            saved = doctorHospitalRepository.saveAndFlush(entity);
        } catch (Exception e) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        return doctorHospitalMapper.toDoctorHospital(saved);

    }

    @Override
    public List<DoctorService> assignDoctorServices(UUID doctorId, UUID hospitalId, List<UUID> serviceIds) {
        Set<UUID> serviceUUIDs = new LinkedHashSet<UUID>(serviceIds);

        DoctorEntity doctor = doctorRepository.findById(doctorId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DoctorHospitalId doctorHospitalId = new DoctorHospitalId(doctorId, hospitalId);
        if(!doctorHospitalRepository.existsById(doctorHospitalId)) throw new AppException(ErrorCode.NOT_FOUND);

        List<UUID> serviceListUUID = new ArrayList<UUID>(serviceUUIDs);
        List<ServiceEntity> services = serviceRepository.findAllByIdInAndHospital_Id(serviceListUUID, hospitalId);
        if(services.size() != serviceUUIDs.size()) throw new AppException(ErrorCode.NOT_FOUND);

        List<DoctorServiceEntity> existingAssignments = doctorServiceRepository.findAllByDoctor_IdAndHospital_Id(doctorId, hospitalId);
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
            throw new AppException(ErrorCode.CONFLICT);
        }

        List<DoctorServiceEntity> allAssignments = new ArrayList<DoctorServiceEntity>(existingAssignments);
        allAssignments.addAll(savedAssignments);

        List<DoctorService> list = new ArrayList<DoctorService>();
        for (DoctorServiceEntity entity: allAssignments)
            list.add(doctorServiceMapper.toDoctorService(entity));

        return list;
    }

    @Override
    @Transactional
    public DoctorSchedule createDoctorSchedule(UUID doctorId, UUID hospitalId, UUID departmentId,
            ZonedDateTime scheduleDate, Shift shift, ZonedDateTime startTime, ZonedDateTime endTime) {
        DoctorEntity doctor = doctorRepository.findById(doctorId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DoctorHospitalId doctorHospitalId = new DoctorHospitalId(doctorId, hospitalId);
        if(!doctorHospitalRepository.existsById(doctorHospitalId)) throw new AppException(ErrorCode.NOT_FOUND);

        DepartmentEntity department = null;
        if(departmentId != null) {
            department = departmentRepository.findByIdAndHospital_Id(departmentId, hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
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

        if(doctorScheduleRepository.existsByDoctor_IdAndHospital_IdAndScheduleDateAndShift(doctorId, hospitalId, localScheduleDate, shift))
            throw new AppException(ErrorCode.CONFLICT);

        List<DoctorScheduleEntity> sameDaySchedules = doctorScheduleRepository.findAllByDoctor_IdAndHospital_IdAndScheduleDate(doctorId, hospitalId, localScheduleDate);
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
            throw new AppException(ErrorCode.CONFLICT);
        }

        adminAuditLogger.log(hospitalId, "CREATE", "DoctorSchedule", saved.getId().toString(), null,
                Map.of("doctorId", doctorId.toString(), "scheduleDate", localScheduleDate.toString(),
                        "shift", shift.name()));
        return doctorScheduleMapper.toDoctorSchedule(saved);
    }

    @Override
    @Transactional
    public DoctorSchedule updateDoctorSchedule(UUID hospitalId, UUID scheduleId, UUID departmentId,
            ZonedDateTime scheduleDate, Shift shift, ZonedDateTime startTime, ZonedDateTime endTime) {
        DoctorScheduleEntity entity = doctorScheduleRepository.findByIdAndHospital_Id(scheduleId, hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        if (entity.getStatus() == ScheduleStatus.LEAVE) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        HospitalEntity hospital = entity.getHospital();
        ZoneId zone = ZoneId.of(hospital.getTimezone());
        LocalDate localScheduleDate = scheduleDate.withZoneSameInstant(zone).toLocalDate();
        ZonedDateTime localStart = startTime.withZoneSameInstant(zone);
        ZonedDateTime localEnd = endTime.withZoneSameInstant(zone);
        if (!localStart.toLocalDate().equals(localScheduleDate) || !localEnd.toLocalDate().equals(localScheduleDate)) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        LocalTime start = localStart.toLocalTime();
        LocalTime end = localEnd.toLocalTime();
        if (!start.isBefore(end)) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        DepartmentEntity department = departmentId == null
                ? null
                : departmentRepository.findByIdAndHospital_Id(departmentId, hospitalId)
                        .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        List<DoctorScheduleEntity> sameDaySchedules = doctorScheduleRepository.findAllByDoctor_IdAndHospital_IdAndScheduleDate(
                entity.getDoctor().getId(), hospitalId, localScheduleDate);
        for (DoctorScheduleEntity existing : sameDaySchedules) {
            if (existing.getId().equals(entity.getId())) continue;
            if (existing.getShift() == shift
                    || (start.isBefore(existing.getEndTime()) && end.isAfter(existing.getStartTime()))) {
                throw new AppException(ErrorCode.CONFLICT);
            }
        }

        Map<String, Object> oldValue = Map.of(
                "scheduleDate", entity.getScheduleDate().toString(),
                "shift", entity.getShift().name(),
                "startTime", entity.getStartTime().toString(),
                "endTime", entity.getEndTime().toString());
        entity.setDepartment(department);
        entity.setScheduleDate(localScheduleDate);
        entity.setShift(shift);
        entity.setStartTime(start);
        entity.setEndTime(end);
        DoctorScheduleEntity updated;
        try {
            updated = doctorScheduleRepository.save(entity);
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        adminAuditLogger.log(hospitalId, "UPDATE", "DoctorSchedule", updated.getId().toString(), oldValue,
                Map.of("scheduleDate", localScheduleDate.toString(), "shift", shift.name(),
                        "startTime", start.toString(), "endTime", end.toString()));
        return doctorScheduleMapper.toDoctorSchedule(updated);
    }

    @Override
    @Transactional
    public DoctorSchedule setScheduleLeave(UUID hospitalId, UUID scheduleId, String reason) {
        DoctorScheduleEntity entity = doctorScheduleRepository.findByIdAndHospital_Id(scheduleId, hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        if(entity.getStatus() == ScheduleStatus.LEAVE)
            throw new AppException(ErrorCode.CONFLICT);

        String oldStatus = entity.getStatus().name();
        entity.setStatus(ScheduleStatus.LEAVE);

        DoctorScheduleEntity saved;
        try {
            saved = doctorScheduleRepository.save(entity);
        } catch (Exception e) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        adminAuditLogger.log(hospitalId, "LEAVE", "DoctorSchedule", saved.getId().toString(),
                Map.of("status", oldStatus), Map.of("status", saved.getStatus().name(), "reason", reason.strip()));
        return doctorScheduleMapper.toDoctorSchedule(saved);
    }

    @Override
    public List<DoctorSchedule> getSchedulesByHospitalDate(UUID hospitalId, ZonedDateTime date) {
        HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        LocalDate localDate = date.withZoneSameInstant(ZoneId.of(hospital.getTimezone())).toLocalDate();

        List<DoctorScheduleEntity> entities = doctorScheduleRepository.findAllByHospital_IdAndScheduleDate(hospitalId, localDate);

        List<DoctorSchedule> schedules = new ArrayList<DoctorSchedule>();
        for(DoctorScheduleEntity entity: entities)
            schedules.add(doctorScheduleMapper.toDoctorSchedule(entity));

        return schedules;
    }

    @Override
    public boolean isDoctorAvailableForService(UUID doctorId, UUID hospitalId, UUID serviceId) {
        DoctorHospitalId doctorHospitalId = new DoctorHospitalId(doctorId, hospitalId);
        DoctorHospitalEntity doctorHospital = doctorHospitalRepository.findById(doctorHospitalId).orElse(null);
        if(doctorHospital == null || doctorHospital.getStatus() != EntityStatus.ACTIVE)
            return false;

        if(!doctorServiceRepository.existsByDoctor_IdAndHospital_IdAndService_Id(doctorId, hospitalId, serviceId))
            return false;

        return doctorScheduleRepository.existsByDoctor_IdAndHospital_IdAndStatus(doctorId, hospitalId, ScheduleStatus.ACTIVE);
    }

}
