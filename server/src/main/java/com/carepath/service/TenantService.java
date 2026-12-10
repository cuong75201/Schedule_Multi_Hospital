package com.carepath.service;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import com.carepath.contracts.ITenantService;
import com.carepath.entities.DepartmentEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.HospitalStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.mapper.DepartmentMapper;
import com.carepath.mapper.HospitalMapper;
import com.carepath.mapper.HospitalPolicyMapper;
import com.carepath.mapper.ServiceMapper;
import com.carepath.repository.DepartmentRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.ServiceRepository;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class TenantService implements ITenantService {
    private static final String VIETNAMESE_LETTERS = "àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ";
    private static final String PLAIN_LETTERS = normalizeSearch(VIETNAMESE_LETTERS);
	private final HospitalRepository hospitalRepository;
    private final DepartmentRepository departmentRepository;
    private final ServiceRepository serviceRepository;
    private final HospitalPolicyRepository hospitalPolicyRepository;
    private final HospitalMapper hospitalMapper;
    private final DepartmentMapper departmentMapper;
    private final ServiceMapper serviceMapper;
    private final HospitalPolicyMapper hospitalPolicyMapper;
    private final AdminAuditLogger adminAuditLogger;


	@Override
	public Hospital createHospital(String code, String name, String address, String phone, String timezone) {
		String effectiveTimezone = timezone == null ? "Asia/Ho_Chi_Minh" : timezone;

		HospitalEntity hospitalEntity = HospitalEntity.builder()
				.code(code)
				.name(name)
				.address(address)
				.phone(phone)
				.timezone(effectiveTimezone)
				.build();

		HospitalEntity savedHospital;
		try {
			savedHospital = hospitalRepository.save(hospitalEntity);
		} catch (DataIntegrityViolationException exception) {
			throw new AppException(ErrorCode.CONFLICT);
		}

		return hospitalMapper.toHospital(savedHospital);
	}

	@Override
	@Transactional
	public Hospital updateHospital(UUID hospitalId, String name, String address, String phone, String timezone, HospitalStatus status) {
		HospitalEntity hospitalEntity = hospitalRepository.findById(hospitalId)
				.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
		Map<String, Object> oldValue = Map.of(
				"name", hospitalEntity.getName(),
				"status", hospitalEntity.getStatus().name());

		if (name != null) {
			hospitalEntity.setName(name);
		}
		if (address != null) {
			hospitalEntity.setAddress(address);
		}
		if (phone != null) {
			hospitalEntity.setPhone(phone);
		}
		if (timezone != null) {
			hospitalEntity.setTimezone(timezone);
		}
		if (status != null) {
			hospitalEntity.setStatus(status);
		}

		HospitalEntity updated;
		try {
			updated = hospitalRepository.save(hospitalEntity);
		} catch (DataIntegrityViolationException exception) {
			throw new AppException(ErrorCode.CONFLICT);
		}

		adminAuditLogger.log(hospitalId, "UPDATE", "Hospital", hospitalId.toString(), oldValue,
				Map.of("name", updated.getName(), "status", updated.getStatus().name()));
		return hospitalMapper.toHospital(updated);
	}

	@Override
	public Hospital getHospitalScope(UUID hospitalId) {
		HospitalEntity hospitalEntity = hospitalRepository.findById(hospitalId)
				.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

		return hospitalMapper.toHospital(hospitalEntity);
	}

	@Override
	@Transactional
	public Department createDepartment(UUID hospitalId, String code, String name) {
        HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        DepartmentEntity department = DepartmentEntity.builder().hospital(hospital).code(code).name(name).build();

        DepartmentEntity savedDepartment;
        try {
            savedDepartment = departmentRepository.save(department);
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        adminAuditLogger.log(hospitalId, "CREATE", "Department", savedDepartment.getId().toString(), null,
                Map.of("code", savedDepartment.getCode(), "name", savedDepartment.getName()));
        return departmentMapper.toDepartment(savedDepartment);
	}

    @Override
    @Transactional
    public Department updateDepartment(UUID hospitalId, UUID departmentId, String code, String name) {
        DepartmentEntity department = departmentRepository.findByIdAndHospital_Id(departmentId, hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        Map<String, Object> oldValue = Map.of("code", department.getCode(), "name", department.getName());
        department.setCode(code);
        department.setName(name);

        try {
            DepartmentEntity updated = departmentRepository.save(department);
            adminAuditLogger.log(hospitalId, "UPDATE", "Department", updated.getId().toString(), oldValue,
                    Map.of("code", updated.getCode(), "name", updated.getName()));
            return departmentMapper.toDepartment(updated);
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }
    }

    @Override 
    public List<Department> getAllDepartments(UUID hospitalId) {
        if (!hospitalRepository.existsById(hospitalId)) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }

        List<DepartmentEntity> departments = departmentRepository.findAllByHospitalId(hospitalId);

        List<Department> list = new ArrayList<Department>();
        for(DepartmentEntity d: departments)
            list.add(departmentMapper.toDepartment(d));

        return list;
    }

	@Override
    @Transactional
	public Service createService(UUID hospitalId, UUID departmentId, String code, String name, Integer durationMin,
			BigDecimal price, boolean requiresDoctorSelection) {
        HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DepartmentEntity department = departmentId == null
                ? null
                : departmentRepository.findByIdAndHospital_Id(departmentId, hospitalId)
                        .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        ServiceEntity service = ServiceEntity.builder()
            .hospital(hospital)
            .department(department)
            .code(code)
            .name(name)
            .durationMin(durationMin)
            .price(price)
            .requiresDoctorSelection(requiresDoctorSelection)
            .build();

        ServiceEntity saved;
        try {
            saved = serviceRepository.save(service);
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        adminAuditLogger.log(hospitalId, "CREATE", "Service", saved.getId().toString(), null,
                Map.of("code", saved.getCode(), "name", saved.getName()));
        return serviceMapper.toService(saved);
	}

    @Override
    @Transactional
    public Service updateService(UUID hospitalId, UUID serviceId, UUID departmentId, String code, String name,
            Integer durationMin, BigDecimal price, boolean requiresDoctorSelection) {
        ServiceEntity service = serviceRepository.findById(serviceId)
                .filter(s -> s.getHospital().getId().equals(hospitalId))
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        Map<String, Object> oldValue = Map.of("code", service.getCode(), "name", service.getName());
        DepartmentEntity department = departmentId == null
                ? null
                : departmentRepository.findByIdAndHospital_Id(departmentId, hospitalId)
                        .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        service.setDepartment(department);
        service.setCode(code);
        service.setName(name);
        service.setDurationMin(durationMin);
        service.setPrice(price);
        service.setRequiresDoctorSelection(requiresDoctorSelection);

        try {
            ServiceEntity updated = serviceRepository.save(service);
            adminAuditLogger.log(hospitalId, "UPDATE", "Service", updated.getId().toString(), oldValue,
                    Map.of("code", updated.getCode(), "name", updated.getName()));
            return serviceMapper.toService(updated);
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }
    }

	@Override
	public List<Service> getListService(UUID hospitalId, Pageable pageable) {
		if (!hospitalRepository.existsById(hospitalId)) {
			throw new AppException(ErrorCode.NOT_FOUND);
		}
		return serviceRepository.findAllByHospital_Id(hospitalId, pageable)
				.map(serviceMapper::toService)
				.getContent();
	}

	@Override
	public List<Service> getAllServices(Pageable pageable) {
		return serviceRepository.findAll(pageable)
				.map(serviceMapper::toService)
				.getContent();
	}

	@Override
	public Service getService(UUID serviceId) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'getService'");
	}

	@Override
    @Transactional
	public Service setServiceDoctorSelection(UUID hospitalId, UUID serviceId, boolean requiresDoctorSelection) {
		ServiceEntity service = serviceRepository.findById(serviceId)
				.filter(s -> s.getHospital().getId().equals(hospitalId))
				.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

		boolean previousValue = service.isRequiresDoctorSelection();
		service.setRequiresDoctorSelection(requiresDoctorSelection);

		ServiceEntity saved;
		try {
			saved = serviceRepository.save(service);
		} catch (DataIntegrityViolationException e) {
			throw new AppException(ErrorCode.CONFLICT);
		}

		adminAuditLogger.log(hospitalId, "UPDATE", "Service", saved.getId().toString(),
				Map.of("requiresDoctorSelection", previousValue),
				Map.of("requiresDoctorSelection", saved.isRequiresDoctorSelection()));
		return serviceMapper.toService(saved);
	}

	@Override
	@Transactional
	public HospitalPolicy upsertHospitalPolicy(UUID hospitalId, UUID serviceId, int bookingAdvanceDays,
			boolean allowOverbooking, BigDecimal overbookingLimitPct, boolean preventDuplicateBooking,
			int checkinEarlyMin, int checkinLateMin, int cancelCutoffMin, boolean allowSelfCancelAfterCutoff,
			int noShowAfterMin) {
		HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

		ServiceEntity service = null;
		if (serviceId != null) {
			service = serviceRepository.findById(serviceId)
					.filter(s -> s.getHospital().getId().equals(hospital.getId()))
					.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
		}

		ServiceEntity policyService = service;
		HospitalPolicyEntity policy = (policyService == null
				? hospitalPolicyRepository.findFirstByHospital_IdAndServiceIsNull(hospitalId)
				: hospitalPolicyRepository.findByHospital_IdAndService_Id(hospitalId, policyService.getId()))
				.orElseGet(() -> HospitalPolicyEntity.builder()
						.hospital(hospital)
						.service(policyService)
						.build());
		boolean isNewPolicy = policy.getId() == null;

		policy.setBookingAdvanceDays(bookingAdvanceDays);
		policy.setAllowOverbooking(allowOverbooking);
		policy.setOverbookingLimitPct(overbookingLimitPct == null ? BigDecimal.ZERO : overbookingLimitPct);
		policy.setPreventDuplicateBooking(preventDuplicateBooking);
		policy.setCheckinEarlyMin(checkinEarlyMin);
		policy.setCheckinLateMin(checkinLateMin);
		policy.setCancelCutoffMin(cancelCutoffMin);
		policy.setAllowSelfCancelAfterCutoff(allowSelfCancelAfterCutoff);
		policy.setNoShowAfterMin(noShowAfterMin);

		HospitalPolicyEntity saved;
		try {
			saved = hospitalPolicyRepository.saveAndFlush(policy);
		} catch (DataIntegrityViolationException e) {
			throw new AppException(ErrorCode.CONFLICT);
		}

		adminAuditLogger.log(hospitalId, isNewPolicy ? "CREATE" : "UPDATE", "HospitalPolicy",
				saved.getId().toString(), null,
				Map.of("bookingAdvanceDays", saved.getBookingAdvanceDays(),
						"allowOverbooking", saved.isAllowOverbooking(),
						"checkinLateMin", saved.getCheckinLateMin()));
		return hospitalPolicyMapper.toHospitalPolicy(saved);
	}

	@Override
	public List<HospitalPolicy> getAllPoliciesByHospital(UUID hospitalId) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'getAllPoliciesByHospital'");
	}

	@Override
	public HospitalPolicy resolvePolicy(UUID hospitalId, UUID serviceId) {
		if (!hospitalRepository.existsById(hospitalId)) {
			throw new AppException(ErrorCode.NOT_FOUND);
		}

		HospitalPolicyEntity policy = null;
		if (serviceId != null) {
			policy = hospitalPolicyRepository.findByHospital_IdAndService_Id(hospitalId, serviceId)
					.orElse(null);
		}

		if (policy == null) {
			policy = hospitalPolicyRepository.findFirstByHospital_IdAndServiceIsNull(hospitalId)
					.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
		}

		return hospitalPolicyMapper.toHospitalPolicy(policy);
	}

	@Override
	public void deleteServicePolicyOverride(UUID hospitalId, UUID serviceId) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'deleteServicePolicyOverride'");
	}

	@Override
	public PolicyCheckResult validatePolicyRule(UUID hospitalId, UUID serviceId, String actionType,
			ZonedDateTime actionTime) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'validatePolicyRule'");
	}

	@Override
	public List<Hospital> getListHospital(Pageable pageable) {
		return hospitalRepository.findAll(pageable)
				.map(hospitalMapper::toHospital)
				.getContent();
	}

    @Override
    public HospitalDirectoryPage searchHospitals(String query, HospitalStatus status, Pageable pageable) {
        String keyword = normalizeSearch(query == null ? "" : query.strip());
        var page = hospitalRepository.findAll((hospital, unused, builder) -> {
            var predicate = status == null ? builder.conjunction() : builder.equal(hospital.get("status"), status);
            if (keyword.isEmpty()) return predicate;

            var searchableText = builder.concat(hospital.<String>get("name"),
                    builder.concat(" ", builder.concat(hospital.<String>get("code"),
                            builder.concat(" ", builder.coalesce(hospital.<String>get("address"), "")))));
            var folded = builder.function("translate", String.class, builder.lower(searchableText),
                    builder.literal(VIETNAMESE_LETTERS), builder.literal(PLAIN_LETTERS));
            return builder.and(predicate, builder.gt(builder.locate(folded, keyword), 0));
        }, pageable).map(hospitalMapper::toHospital);
        return new HospitalDirectoryPage(page.getContent(), page.getTotalElements(), page.getTotalPages(), page.getNumber());
    }

    @Override
    public ServiceDirectoryPage getServicesByHospital(UUID hospitalId, Pageable pageable) {
        var page = serviceRepository.findAllByHospital_Id(hospitalId, pageable)
                .map(serviceMapper::toService);
        return new ServiceDirectoryPage(page.getContent(), page.getTotalElements(), page.getTotalPages(), page.getNumber());
    }

    @Override
    public ServiceDirectoryPage getServicesByDepartment(String departmentCode, UUID hospitalId, Pageable pageable) {
        String code = departmentCode == null ? "" : departmentCode.strip();
        var page = (hospitalId == null
                ? serviceRepository.findAllByDepartment_Code(code, pageable)
                : serviceRepository.findAllByHospital_IdAndDepartment_Code(hospitalId, code, pageable))
                .map(serviceMapper::toService);
        return new ServiceDirectoryPage(page.getContent(), page.getTotalElements(), page.getTotalPages(), page.getNumber());
    }

    @Override
    public ServiceDirectoryPage searchServices(String query, UUID hospitalId, String departmentCode, Pageable pageable) {
        String keyword = normalizeSearch(query == null ? "" : query.strip());
        String deptCode = departmentCode == null ? "" : departmentCode.strip();
        var page = serviceRepository.findAll((service, unused, builder) -> {
            var predicate = builder.conjunction();
            if (hospitalId != null) {
                predicate = builder.and(predicate, builder.equal(service.get("hospital").get("id"), hospitalId));
            }
            if (!deptCode.isEmpty()) {
                var department = service.join("department");
                predicate = builder.and(predicate, builder.equal(department.get("code"), deptCode));
            }
            if (keyword.isEmpty()) return predicate;

            var hospital = service.join("hospital");
            var searchableText = builder.concat(service.<String>get("name"),
                    builder.concat(" ", builder.concat(service.<String>get("code"),
                            builder.concat(" ", builder.concat(hospital.<String>get("name"),
                                    builder.concat(" ", hospital.<String>get("code")))))));
            var folded = builder.function("translate", String.class, builder.lower(searchableText),
                    builder.literal(VIETNAMESE_LETTERS), builder.literal(PLAIN_LETTERS));
            return builder.and(predicate, builder.gt(builder.locate(folded, keyword), 0));
        }, pageable).map(serviceMapper::toService);
        return new ServiceDirectoryPage(page.getContent(), page.getTotalElements(), page.getTotalPages(), page.getNumber());
    }

    private static String normalizeSearch(String value) {
        return Normalizer.normalize(value.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replace('đ', 'd');
    }

}
