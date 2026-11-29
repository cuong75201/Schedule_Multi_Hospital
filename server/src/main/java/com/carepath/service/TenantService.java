package com.carepath.service;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.carepath.contracts.ITenantService;
import com.carepath.entities.DepartmentEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalPolicyEntity;
import com.carepath.entities.ServiceEntity;
import com.carepath.entities.enums.HospitalStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.DepartmentRepository;
import com.carepath.repository.HospitalPolicyRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.ServiceRepository;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class TenantService implements ITenantService {
	private final HospitalRepository hospitalRepository;
    private final DepartmentRepository departmentRepository;
    private final ServiceRepository serviceRepository;
    private final HospitalPolicyRepository hospitalPolicyRepository;

	@Override
	public Hospital createHospital(String code, String name, String address, String phone, String timezone) {
		String effectiveTimezone = timezone == null ? "Asia/Ho_Chi_Minh" : timezone;
		ZoneId.of(effectiveTimezone);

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

		return toHospital(savedHospital);
	}

	@Override
	public Hospital updateHospital(String hospitalId, String name, String address, String phone, String timezone, HospitalStatus status) {
		if (hospitalId == null || hospitalId.isBlank()) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		UUID id;
		try {
			id = UUID.fromString(hospitalId);
		} catch (IllegalArgumentException exception) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		if (name == null && address == null && phone == null && timezone == null && status == null) {
			throw new AppException(ErrorCode.INVALID_HOSPITAL_DATA);
		}

		if (name != null && name.isBlank()) {
			throw new AppException(ErrorCode.INVALID_HOSPITAL_DATA);
		}
		if (address != null && address.length() > 500) {
			throw new AppException(ErrorCode.INVALID_HOSPITAL_DATA);
		}
		if (phone != null && phone.length() > 20) {
			throw new AppException(ErrorCode.INVALID_HOSPITAL_DATA);
		}
		if (timezone != null) {
			if (timezone.length() > 50) {
				throw new AppException(ErrorCode.INVALID_HOSPITAL_DATA);
			}
			try {
				ZoneId.of(timezone);
			} catch (DateTimeException exception) {
				throw new AppException(ErrorCode.INVALID_HOSPITAL_DATA);
			}
		}

		HospitalEntity hospitalEntity = hospitalRepository.findById(id)
				.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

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

		return toHospital(updated);
	}

	@Override
	public Hospital getHospitalScope(String hospitalId) {
		if (hospitalId == null || hospitalId.isBlank()) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		UUID id;
		try {
			id = UUID.fromString(hospitalId);
		} catch (IllegalArgumentException exception) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		HospitalEntity hospitalEntity = hospitalRepository.findById(id)
				.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

		return toHospital(hospitalEntity);
	}

	@Override
	public Department createDepartment(String hospitalId, String code, String name) {
        if(hospitalId == null || hospitalId.isBlank())
            throw new AppException(ErrorCode.INVALID_KEY);

        UUID id;
        try {
            id = UUID.fromString(hospitalId);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        HospitalEntity hospital = hospitalRepository.findById(id).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        DepartmentEntity department = DepartmentEntity.builder().hospital(hospital).code(code).name(name).build();

        DepartmentEntity savedDepartment;
        try {
            savedDepartment = departmentRepository.save(department);
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        return toDepartment(savedDepartment);
	}

    @Override 
    public List<Department> getAllDepartments(String hospitalId) {
        if(hospitalId == null || hospitalId.isBlank())
            throw new AppException(ErrorCode.INVALID_KEY);

        UUID id;
        try {
            id = UUID.fromString(hospitalId);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        if (!hospitalRepository.existsById(id)) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }

        List<DepartmentEntity> departments = departmentRepository.findAllByHospitalId(id);

        List<Department> list = new ArrayList<Department>();
        for(DepartmentEntity d: departments)
            list.add(toDepartment(d));

        return list;
    }

	@Override
	public Service createService(String hospitalId, String departmentId, String code, String name, Integer durationMin,
			BigDecimal price, boolean requiresDoctorSelection) {
		if(hospitalId == null || hospitalId.isBlank() || departmentId == null || departmentId.isBlank())
            throw new AppException(ErrorCode.INVALID_KEY);

        UUID hId, dId;
        try {
            hId = UUID.fromString(hospitalId);
            dId = UUID.fromString(departmentId);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        HospitalEntity hospital = hospitalRepository.findById(hId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DepartmentEntity department = departmentRepository.findById(dId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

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

        return toService(saved);
	}

	@Override
	public List<Service> getAllServicesByHospital(String hospitalId) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'getAllServicesByHospital'");
	}

	@Override
	public Service getService(String serviceId) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'getService'");
	}

	@Override
	public Service setServiceDoctorSelection(String hospitalId, String serviceId, boolean requiresDoctorSelection) {
		if (hospitalId == null || hospitalId.isBlank() || serviceId == null || serviceId.isBlank()) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		UUID hId, sId;
		try {
			hId = UUID.fromString(hospitalId);
			sId = UUID.fromString(serviceId);
		} catch (IllegalArgumentException e) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		ServiceEntity service = serviceRepository.findById(sId)
				.filter(s -> s.getHospital().getId().equals(hId))
				.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

		service.setRequiresDoctorSelection(requiresDoctorSelection);

		ServiceEntity saved;
		try {
			saved = serviceRepository.save(service);
		} catch (DataIntegrityViolationException e) {
			throw new AppException(ErrorCode.CONFLICT);
		}

		return toService(saved);
	}

	@Override
	public HospitalPolicy upsertHospitalPolicy(String hospitalId, String serviceId, int bookingAdvanceDays,
			boolean allowOverbooking, BigDecimal overbookingLimitPct, boolean preventDuplicateBooking,
			int checkinEarlyMin, int checkinLateMin, int cancelCutoffMin, boolean allowSelfCancelAfterCutoff,
			int noShowAfterMin) {
		if (hospitalId == null || hospitalId.isBlank()) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		UUID hId;
		try {
			hId = UUID.fromString(hospitalId);
		} catch (IllegalArgumentException e) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		HospitalEntity hospital = hospitalRepository.findById(hId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

		ServiceEntity service = null;
		if (serviceId != null) {
			if (serviceId.isBlank()) {
				throw new AppException(ErrorCode.INVALID_KEY);
			}

			UUID sId;
			try {
				sId = UUID.fromString(serviceId);
			} catch (IllegalArgumentException e) {
				throw new AppException(ErrorCode.INVALID_KEY);
			}

			service = serviceRepository.findById(sId)
					.filter(s -> s.getHospital().getId().equals(hospital.getId()))
					.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
		}

		ServiceEntity policyService = service;
		HospitalPolicyEntity policy = (policyService == null
				? hospitalPolicyRepository.findFirstByHospital_IdAndServiceIsNull(hId)
				: hospitalPolicyRepository.findByHospital_IdAndService_Id(hId, policyService.getId()))
				.orElseGet(() -> HospitalPolicyEntity.builder()
						.hospital(hospital)
						.service(policyService)
						.build());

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
			saved = hospitalPolicyRepository.save(policy);
		} catch (DataIntegrityViolationException e) {
			throw new AppException(ErrorCode.CONFLICT);
		}

		return toHospitalPolicy(saved);
	}

	@Override
	public List<HospitalPolicy> getAllPoliciesByHospital(String hospitalId) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'getAllPoliciesByHospital'");
	}

	@Override
	public HospitalPolicy resolvePolicy(String hospitalId, String serviceId) {
		if (hospitalId == null || hospitalId.isBlank()) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		UUID hId;
		try {
			hId = UUID.fromString(hospitalId);
		} catch (IllegalArgumentException e) {
			throw new AppException(ErrorCode.INVALID_KEY);
		}

		if (!hospitalRepository.existsById(hId)) {
			throw new AppException(ErrorCode.NOT_FOUND);
		}

		HospitalPolicyEntity policy = null;
		if (serviceId != null && !serviceId.isBlank()) {
			UUID sId;
			try {
				sId = UUID.fromString(serviceId);
			} catch (IllegalArgumentException e) {
				throw new AppException(ErrorCode.INVALID_KEY);
			}

			policy = hospitalPolicyRepository.findByHospital_IdAndService_Id(hId, sId)
					.orElse(null);
		}

		if (policy == null) {
			policy = hospitalPolicyRepository.findFirstByHospital_IdAndServiceIsNull(hId)
					.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
		}

		return toHospitalPolicy(policy);
	}

	@Override
	public void deleteServicePolicyOverride(String hospitalId, String serviceId) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'deleteServicePolicyOverride'");
	}

	@Override
	public PolicyCheckResult validatePolicyRule(String hospitalId, String serviceId, String actionType,
			ZonedDateTime actionTime) {
		// TODO Auto-generated method stub
		throw new UnsupportedOperationException("Unimplemented method 'validatePolicyRule'");
	}

    private HospitalPolicy toHospitalPolicy(HospitalPolicyEntity policy) {
        ZoneId zoneId = ZoneId.of(policy.getHospital().getTimezone());
        return new HospitalPolicy(
                policy.getId().toString(),
                policy.getHospital().getId().toString(),
                policy.getService() == null ? null : policy.getService().getId().toString(),
                policy.getBookingAdvanceDays(),
                policy.isAllowOverbooking(),
                policy.getOverbookingLimitPct(),
                policy.isPreventDuplicateBooking(),
                policy.getCheckinEarlyMin(),
                policy.getCheckinLateMin(),
                policy.getCancelCutoffMin(),
                policy.isAllowSelfCancelAfterCutoff(),
                policy.getNoShowAfterMin(),
                policy.isPriorityPolicyEnabled(),
                policy.getCreatedAt().atZone(zoneId));
    }

    private Hospital toHospital(HospitalEntity hospitalEntity) {
		ZoneId zoneId = ZoneId.of(hospitalEntity.getTimezone());
		return new Hospital(
				hospitalEntity.getId().toString(),
				hospitalEntity.getCode(),
				hospitalEntity.getName(),
				hospitalEntity.getAddress(),
				hospitalEntity.getPhone(),
				hospitalEntity.getTimezone(),
				hospitalEntity.getStatus(),
				hospitalEntity.getCreatedAt().atZone(zoneId),
				hospitalEntity.getUpdatedAt().atZone(zoneId));
	}

    private Department toDepartment(DepartmentEntity department) {
        return new Department(department.getId().toString(), department.getHospital().getId().toString(), department.getCode(), department.getName(), department.getStatus());
    }

    private Service toService(ServiceEntity service) {
        return new Service(
            service.getId().toString(),
            service.getHospital().getId().toString(),
            service.getDepartment().getId().toString(),
            service.getCode(),
            service.getName(),
            service.getDurationMin(),
            service.getPrice(),
            service.isRequiresDoctorSelection(),
            service.getStatus()
        );
    }

}
