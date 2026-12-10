import { api } from "@/libs/api"
import type { Hospital, HospitalDirectoryPage } from "@/response/HospitalResponse"
import type { Service, ServiceDirectoryPage } from "@/response/ServiceResponse"
import type { Department, HospitalPolicy, UpsertHospitalPolicyPayload } from "@/response/HospitalDetailResponse"

export const getHospitalList = (page: string, size: string, sort?: string, signal?: AbortSignal) =>
    api.get<Hospital[]>("/hospitals", { params: { page, size, sort }, signal });

export const getHospitalDirectory = (page: number, q: string, status?: Hospital['status'], signal?: AbortSignal) =>
    api.get<HospitalDirectoryPage>("/hospitals", { params: { view: 'directory', page, q: q || undefined, status }, signal });

export const getServiceListByHospital = (hospitalId: string, page: string, size: string, sort?: string, signal?: AbortSignal) =>
    api.get<Service[]>(`/hospitals/${encodeURIComponent(hospitalId)}/services`, { params: { page, size, sort }, signal });

export type CreateServicePayload = {
    departmentId: string | null;
    code: string;
    name: string;
    durationMin: number | null;
    price: number | null;
    requiresDoctorSelection: boolean;
};

export type UpdateServicePayload = CreateServicePayload;

export const createService = (
    hospitalId: string,
    payload: CreateServicePayload,
    signal?: AbortSignal,
) =>
    api.post<Service, CreateServicePayload>(
        `/hospitals/${encodeURIComponent(hospitalId)}/services`,
        payload,
        { signal },
    );

export const updateService = (
    hospitalId: string,
    serviceId: string,
    payload: UpdateServicePayload,
    signal?: AbortSignal,
) =>
    api.patch<Service>(
        `/hospitals/${encodeURIComponent(hospitalId)}/services/${encodeURIComponent(serviceId)}`,
        payload,
        { signal },
    );

export const setServiceDoctorSelection = (
    hospitalId: string,
    serviceId: string,
    requiresDoctorSelection: boolean,
    signal?: AbortSignal,
) =>
    api.patch<Service, { requiresDoctorSelection: boolean }>(
        `/hospitals/${encodeURIComponent(hospitalId)}/services/${encodeURIComponent(serviceId)}/doctor-selection`,
        { requiresDoctorSelection },
        { signal },
    );

export const getServiceList = (page = "0", size = "20", sort?: string, signal?: AbortSignal) =>
    api.get<Service[]>("/services", { params: { page, size, sort }, signal });

export const getServicesByHospitalPage = (hospitalId: string, page: number, signal?: AbortSignal) =>
    api.get<ServiceDirectoryPage>(`/services/by-hospital/${encodeURIComponent(hospitalId)}`, {
        params: { page },
        signal,
    });

export const getServicesByDepartmentPage = (
    departmentCode: string,
    page: number,
    hospitalId?: string,
    signal?: AbortSignal,
) =>
    api.get<ServiceDirectoryPage>(`/services/by-department/${encodeURIComponent(departmentCode)}`, {
        params: {
            page,
            hospitalId: hospitalId || undefined,
        },
        signal,
    });

export const searchServicesPage = (
    q: string,
    page: number,
    hospitalId?: string,
    departmentCode?: string,
    signal?: AbortSignal,
) =>
    api.get<ServiceDirectoryPage>("/services/search", {
        params: {
            q: q || undefined,
            page,
            hospitalId: hospitalId || undefined,
            departmentCode: departmentCode || undefined,
        },
        signal,
    });

export const getHospitalById = (hospitalId: string, signal?: AbortSignal) =>
    api.get<Hospital>(`/hospitals/${encodeURIComponent(hospitalId)}`, { signal });

export type UpdateHospitalPayload = {
    name?: string | null;
    address?: string | null;
    phone?: string | null;
    timezone?: string | null;
    status?: Hospital['status'] | null;
};

export const updateHospital = (hospitalId: string, payload: UpdateHospitalPayload, signal?: AbortSignal) =>
    api.patch<Hospital>(`/hospitals/${encodeURIComponent(hospitalId)}`, payload, { signal });

export const getHospitalDepartments = (hospitalId: string, signal?: AbortSignal) =>
    api.get<Department[]>(`/hospitals/${encodeURIComponent(hospitalId)}/departments`, { signal });

export const createDepartment = (
    hospitalId: string,
    payload: { code: string; name: string },
    signal?: AbortSignal,
) => api.post<Department>(`/hospitals/${encodeURIComponent(hospitalId)}/departments`, payload, { signal });

export const updateDepartment = (
    hospitalId: string,
    departmentId: string,
    payload: { code: string; name: string },
    signal?: AbortSignal,
) =>
    api.patch<Department>(
        `/hospitals/${encodeURIComponent(hospitalId)}/departments/${encodeURIComponent(departmentId)}`,
        payload,
        { signal },
    );

export const getEffectiveHospitalPolicy = (hospitalId: string, signal?: AbortSignal, serviceId?: string) =>
    api.get<HospitalPolicy>(`/hospitals/${encodeURIComponent(hospitalId)}/policies/effective`, {
        params: serviceId ? { serviceId } : undefined,
        signal,
    });

export const upsertHospitalPolicy = (hospitalId: string, payload: UpsertHospitalPolicyPayload, signal?: AbortSignal) =>
    api.put<HospitalPolicy>(`/hospitals/${encodeURIComponent(hospitalId)}/policies`, payload, { signal });

export const upsertServicePolicy = (
    hospitalId: string,
    serviceId: string,
    payload: UpsertHospitalPolicyPayload,
    signal?: AbortSignal,
) =>
    api.put<HospitalPolicy>(
        `/hospitals/${encodeURIComponent(hospitalId)}/services/${encodeURIComponent(serviceId)}/policy`,
        payload,
        { signal },
    );
