package com.carepath.service;

import java.math.BigDecimal;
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
	private final HospitalRepository hospitalRepository;
    private final DepartmentRepository departmentRepository;
    private final ServiceRepository serviceRepository;
    private final HospitalPolicyRepository hospitalPolicyRepository;
    private final HospitalMapper hospitalMapper;
    private final DepartmentMapper departmentMapper;
    private final ServiceMapper serviceMapper;
    private final HospitalPolicyMapper hospitalPolicyMapper;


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
	public Hospital updateHospital(UUID hospitalId, String name, String address, String phone, String timezone, HospitalStatus status) {
		HospitalEntity hospitalEntity = hospitalRepository.findById(hospitalId)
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

		return hospitalMapper.toHospital(updated);
	}

	@Override
	public Hospital getHospitalScope(UUID hospitalId) {
		HospitalEntity hospitalEntity = hospitalRepository.findById(hospitalId)
				.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

		return hospitalMapper.toHospital(hospitalEntity);
	}

	@Override
	public Department createDepartment(UUID hospitalId, String code, String name) {
        HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        DepartmentEntity department = DepartmentEntity.builder().hospital(hospital).code(code).name(name).build();

        DepartmentEntity savedDepartment;
        try {
            savedDepartment = departmentRepository.save(department);
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.CONFLICT);
        }

        return departmentMapper.toDepartment(savedDepartment);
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
	public Service createService(UUID hospitalId, UUID departmentId, String code, String name, Integer durationMin,
			BigDecimal price, boolean requiresDoctorSelection) {
        HospitalEntity hospital = hospitalRepository.findById(hospitalId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        DepartmentEntity department = departmentRepository.findById(departmentId).orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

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

        return serviceMapper.toService(saved);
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
	public Service setServiceDoctorSelection(UUID hospitalId, UUID serviceId, boolean requiresDoctorSelection) {
		ServiceEntity service = serviceRepository.findById(serviceId)
				.filter(s -> s.getHospital().getId().equals(hospitalId))
				.orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

		service.setRequiresDoctorSelection(requiresDoctorSelection);

		ServiceEntity saved;
		try {
			saved = serviceRepository.save(service);
		} catch (DataIntegrityViolationException e) {
			throw new AppException(ErrorCode.CONFLICT);
		}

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

}
