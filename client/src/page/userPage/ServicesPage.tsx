import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { DetailSection } from '@/components/hospital/HospitalDetailPanel';
import {
  ServiceDetailPanel,
  type DoctorScheduleItem,
  type ServiceDetails,
  type WindowWithCapacity,
} from '@/components/services/ServiceDetailPanel';
import { ServiceDirectoryList } from '@/components/services/ServiceDirectoryList';
import { ServiceFilterBar, type DepartmentOption } from '@/components/services/ServiceFilterBar';
import useCallApi, { type ApiCallResult } from '@/hook/useCallApi';
import type { Response } from '@/response/ApiResponse';
import type { Department } from '@/response/HospitalDetailResponse';
import type { Hospital } from '@/response/HospitalResponse';
import type { Service } from '@/response/ServiceResponse';
import { getDoctorServiceAvailability, getHospitalSchedules } from '@/service/DoctorScheduleService';
import { getReceptionWindows, getWindowAvailableCapacity } from '@/service/ReceptionWindowService';
import {
  getEffectiveHospitalPolicy,
  getHospitalDepartments,
  getHospitalList,
  getServiceList,
  getServicesByDepartmentPage,
  getServicesByHospitalPage,
  searchServicesPage,
} from '@/service/TenantService';

const pageSize = 20;
const fetchBatchSize = 50;

function getTodayDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function loadPages<T>(getPage: (page: string) => Promise<Response<T[]>>, signal: AbortSignal) {
  const items: T[] = [];
  for (let page = 0; ; page++) {
    signal.throwIfAborted();
    const response = await getPage(String(page));
    const rows = response.result ?? [];
    items.push(...rows);
    if (rows.length < fetchBatchSize) return { ...response, result: items };
  }
}

const NOT_FOUND_CODES = new Set([404, 1009, 1010, 1011, 1012, 1013, 1018, 1035]);

function toSection<T>(response: ApiCallResult<T>, allowNotFound = false): DetailSection<T> {
  if (response && !('failed' in response)) return { data: response.result, failed: false };
  const isNotFound = response?.status_code !== undefined && NOT_FOUND_CODES.has(response.status_code);
  return { data: null, failed: !(allowNotFound && isNotFound) };
}

export default function ServicesPage() {
  const [searchParams] = useSearchParams();
  const today = useMemo(() => getTodayDate(), []);

  const [query, setQuery] = useState('');
  const [hospitalFilter, setHospitalFilter] = useState<string>(() => searchParams.get('hospitalId') ?? 'ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [page, setPage] = useState(0);
  const [requestedId, setRequestedId] = useState<string | undefined>(() => searchParams.get('serviceId') ?? undefined);
  const [selectedDate, setSelectedDate] = useState<string>(today);

  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [detailAttempt, setDetailAttempt] = useState(0);

  const [services, setServices] = useState<Service[] | null>(null);
  const [serverTotalPages, setServerTotalPages] = useState<number | null>(null);
  const [serverTotalElements, setServerTotalElements] = useState<number | null>(null);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [departmentById, setDepartmentById] = useState<Record<string, Department>>({});
  const [detailResult, setDetailResult] = useState<{
    key: string;
    details: ServiceDetails;
  } | null>(null);

  const { execute: executeCatalog, loading: catalogLoading } = useCallApi({ showErrorToast: false });
  const { execute: executeDetails } = useCallApi({ showErrorToast: false });

  const loadHospitals = useEffectEvent(async (signal: AbortSignal) => {
    const hospitalsRes = await executeCatalog(
      () => loadPages((p) => getHospitalList(p, String(fetchBatchSize), 'id,asc', signal), signal),
      signal,
    );
    if (signal.aborted || !hospitalsRes || 'failed' in hospitalsRes || !hospitalsRes.result) return;

    const loadedHospitals = hospitalsRes.result;
    setHospitals(loadedHospitals);

    const deptResponses = await Promise.all(
      loadedHospitals.map((hospital) => executeCatalog(() => getHospitalDepartments(hospital.id, signal), signal)),
    );
    if (signal.aborted) return;

    const deptMap: Record<string, Department> = {};
    for (const res of deptResponses) {
      if (res && !('failed' in res) && res.result) {
        for (const dept of res.result) {
          deptMap[dept.id] = dept;
        }
      }
    }
    setDepartmentById(deptMap);
  });

  useEffect(() => {
    const controller = new AbortController();
    void loadHospitals(controller.signal);
    return () => controller.abort();
  }, []);

  const loadCatalog = useEffectEvent(
    async (targetPage: number, q: string, hospitalId: string, deptCode: string, signal: AbortSignal) => {
      const trimmedQuery = q.trim();
      if (trimmedQuery !== '') {
        const res = await executeCatalog(
          () =>
            searchServicesPage(
              trimmedQuery,
              targetPage,
              hospitalId === 'ALL' ? undefined : hospitalId,
              deptCode === 'ALL' ? undefined : deptCode,
              signal,
            ),
          signal,
        );
        if (signal.aborted) return;
        if (!res || 'failed' in res || !res.result) {
          setCatalogFailed(true);
          setServices([]);
          setServerTotalPages(null);
          setServerTotalElements(null);
          return;
        }
        setCatalogFailed(false);
        setServices(res.result.items);
        setServerTotalPages(res.result.totalPages);
        setServerTotalElements(res.result.totalElements);
        return;
      }

      if (deptCode !== 'ALL') {
        const res = await executeCatalog(
          () =>
            getServicesByDepartmentPage(
              deptCode,
              targetPage,
              hospitalId === 'ALL' ? undefined : hospitalId,
              signal,
            ),
          signal,
        );
        if (signal.aborted) return;
        if (!res || 'failed' in res || !res.result) {
          setCatalogFailed(true);
          setServices([]);
          setServerTotalPages(null);
          setServerTotalElements(null);
          return;
        }
        setCatalogFailed(false);
        setServices(res.result.items);
        setServerTotalPages(res.result.totalPages);
        setServerTotalElements(res.result.totalElements);
        return;
      }

      if (hospitalId !== 'ALL') {
        const res = await executeCatalog(() => getServicesByHospitalPage(hospitalId, targetPage, signal), signal);
        if (signal.aborted) return;
        if (!res || 'failed' in res || !res.result) {
          setCatalogFailed(true);
          setServices([]);
          setServerTotalPages(null);
          setServerTotalElements(null);
          return;
        }
        setCatalogFailed(false);
        setServices(res.result.items);
        setServerTotalPages(res.result.totalPages);
        setServerTotalElements(res.result.totalElements);
        return;
      }

      const servicesRes = await executeCatalog(
        () => loadPages((p) => getServiceList(p, String(fetchBatchSize), 'id,asc', signal), signal),
        signal,
      );
      if (signal.aborted) return;

      if (!servicesRes || 'failed' in servicesRes || !servicesRes.result) {
        setCatalogFailed(true);
        setServices([]);
        setServerTotalPages(null);
        setServerTotalElements(null);
        return;
      }

      setCatalogFailed(false);
      setServices(servicesRes.result);
      setServerTotalPages(null);
      setServerTotalElements(null);
    },
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCatalog(page, query, hospitalFilter, deptFilter, controller.signal);
    return () => controller.abort();
  }, [page, query, hospitalFilter, deptFilter, catalogAttempt]);

  const departmentOptions = useMemo<DepartmentOption[]>(() => {
    const map = new Map<string, string>();
    for (const dept of Object.values(departmentById)) {
      if (hospitalFilter !== 'ALL' && dept.hospitalId !== hospitalFilter) continue;
      if (dept.status === 'ACTIVE' && !map.has(dept.code)) {
        map.set(dept.code, dept.name);
      }
    }
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [departmentById, hospitalFilter]);

  const keyword = query.trim().toLowerCase();
  const filtered = keyword !== '' || hospitalFilter !== 'ALL' || deptFilter !== 'ALL';
  const isServerPaged = serverTotalPages !== null;

  const filteredServices = useMemo(() => {
    if (!services) return [];
    if (isServerPaged) return services;
    return services.filter((service) => {
      if (hospitalFilter !== 'ALL' && service.hospitalId !== hospitalFilter) return false;
      const dept = service.departmentId ? departmentById[service.departmentId] : undefined;
      if (deptFilter !== 'ALL' && dept?.code !== deptFilter) return false;
      if (!keyword) return true;
      const searchable = [
        service.name,
        service.code,
        service.hospital.name,
        service.hospital.code,
        dept?.name ?? '',
        dept?.code ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return searchable.includes(keyword);
    });
  }, [services, isServerPaged, hospitalFilter, deptFilter, keyword, departmentById]);

  const totalPages = isServerPaged ? serverTotalPages : Math.ceil(filteredServices.length / pageSize);
  const safePage = totalPages > 0 ? Math.min(page, totalPages - 1) : 0;
  const visibleServices = useMemo(
    () =>
      isServerPaged
        ? filteredServices
        : filteredServices.slice(safePage * pageSize, (safePage + 1) * pageSize),
    [isServerPaged, filteredServices, safePage],
  );
  const displayCount = isServerPaged && serverTotalElements !== null ? serverTotalElements : filteredServices.length;

  const selected = visibleServices.find((service) => service.id === requestedId) ?? visibleServices[0];
  const selectedId = selected?.id;
  const detailKey = selected ? `${selected.id}:${selectedDate}:${detailAttempt}` : '';
  const details = detailResult && detailResult.key === detailKey ? detailResult.details : null;

  const loadDetails = useEffectEvent(async (service: Service, date: string, key: string, signal: AbortSignal) => {
    const scheduleDateIso = `${date}T00:00:00Z`;
    const [policyRes, windowsRes, schedulesRes] = await Promise.all([
      executeDetails(() => getEffectiveHospitalPolicy(service.hospitalId, signal, service.id), signal),
      executeDetails(() => getReceptionWindows(service.hospitalId, service.id, date, signal), signal),
      executeDetails(() => getHospitalSchedules(service.hospitalId, scheduleDateIso, signal), signal),
    ]);

    if (signal.aborted) return;

    let windowsSection: DetailSection<WindowWithCapacity[]>;
    if (windowsRes && !('failed' in windowsRes) && windowsRes.result) {
      const capacities = await Promise.all(
        windowsRes.result.map((win) => executeDetails(() => getWindowAvailableCapacity(win.id, signal), signal)),
      );
      if (signal.aborted) return;
      windowsSection = {
        failed: false,
        data: windowsRes.result.map((win, index) => {
          const capRes = capacities[index];
          return {
            window: win,
            capacity: capRes && !('failed' in capRes) ? capRes.result : null,
          };
        }),
      };
    } else {
      windowsSection = toSection<WindowWithCapacity[]>(
        windowsRes as ApiCallResult<WindowWithCapacity[]>,
        true,
      );
    }

    let schedulesSection: DetailSection<DoctorScheduleItem[]>;
    if (schedulesRes && !('failed' in schedulesRes) && schedulesRes.result) {
      const relevantSchedules = service.departmentId
        ? schedulesRes.result.filter((item) => item.departmentId === service.departmentId)
        : schedulesRes.result;

      const uniqueDoctorIds = Array.from(new Set(relevantSchedules.map((item) => item.doctorId)));
      const availabilityList = await Promise.all(
        uniqueDoctorIds.map((doctorId) =>
          executeDetails(() => getDoctorServiceAvailability(service.hospitalId, doctorId, service.id, signal), signal),
        ),
      );
      if (signal.aborted) return;

      const availabilityByDoctor = new Map<string, boolean | null>();
      uniqueDoctorIds.forEach((doctorId, index) => {
        const res = availabilityList[index];
        availabilityByDoctor.set(
          doctorId,
          res && !('failed' in res) ? res.result : null,
        );
      });

      schedulesSection = {
        failed: false,
        data: relevantSchedules.map((schedule) => ({
          schedule,
          availableForService: availabilityByDoctor.get(schedule.doctorId) ?? null,
        })),
      };
    } else {
      schedulesSection = toSection<DoctorScheduleItem[]>(
        schedulesRes as ApiCallResult<DoctorScheduleItem[]>,
        true,
      );
    }

    setDetailResult({
      key,
      details: {
        policy: toSection(policyRes, true),
        windows: windowsSection,
        schedules: schedulesSection,
      },
    });
  });

  useEffect(() => {
    if (!selected || !detailKey) return;
    const controller = new AbortController();
    void loadDetails(selected, selectedDate, detailKey, controller.signal);
    return () => controller.abort();
  }, [detailKey, selected, selectedDate]);

  const selectService = (id: string) => {
    setRequestedId(id);
    if (!window.matchMedia('(min-width: 64rem)').matches) {
      const panel = document.getElementById('service-detail-panel');
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: 'start' });
    }
  };

  const resetFilters = () => {
    setQuery('');
    setHospitalFilter('ALL');
    setDeptFilter('ALL');
    setPage(0);
    setRequestedId(undefined);
  };

  const listPending = catalogLoading && services === null;
  const hasNoMatches = !listPending && !catalogFailed && filtered && visibleServices.length === 0;

  return (
    <main id="top" className="flex-1">
      <section className="border-b border-surface-container bg-surface-container-low py-section">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-gutter-md px-page-margin">
          <div className="flex flex-col justify-between gap-gutter-md md:flex-row md:items-end">
            <div className="flex flex-col gap-gutter-xs">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 self-start font-label text-label-md text-primary no-underline hover:underline"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                Quay lại trang chủ
              </Link>
              <h1 className="font-headline text-headline-lg text-on-surface">
                Danh mục Dịch vụ khám &amp; Lịch trực
              </h1>
              <p className="max-w-2xl font-body text-body-md text-on-surface-variant">
                Chọn dịch vụ ở danh sách bên trái để xem chi tiết mức phí, khung giờ tiếp nhận, quy định và lịch trực bác sĩ tương ứng.
              </p>
            </div>

            {services !== null && (
              <span role="status" className="shrink-0 font-body text-body-sm text-on-surface-variant">
                {displayCount} dịch vụ{filtered ? ' phù hợp' : ' khả dụng'}
              </span>
            )}
          </div>

          <ServiceFilterBar
            query={query}
            hospitalId={hospitalFilter}
            deptCode={deptFilter}
            hospitals={hospitals}
            departments={departmentOptions}
            onQueryChange={(val) => {
              setQuery(val);
              setPage(0);
            }}
            onHospitalChange={(val) => {
              setHospitalFilter(val);
              setDeptFilter('ALL');
              setPage(0);
            }}
            onDeptChange={(val) => {
              setDeptFilter(val);
              setPage(0);
            }}
          />

          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
              <button
                type="button"
                disabled={listPending || safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3 font-label text-label-md text-primary enabled:hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <ChevronLeft size={16} aria-hidden="true" />
                Trang trước
              </button>
              <span role="status" className="font-body text-body-sm text-on-surface-variant">
                Trang {safePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={listPending || safePage + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3 font-label text-label-md text-primary enabled:hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                Trang sau
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </section>

      <section
        id="service-master-detail"
        className="scroll-mt-16 bg-surface py-section"
        aria-label="Danh sách và chi tiết dịch vụ khám"
      >
        <div className="mx-auto grid max-w-[1240px] items-start gap-gutter-lg px-page-margin lg:grid-cols-12">
          <div className={hasNoMatches ? 'col-span-full' : 'lg:col-span-5'}>
            <ServiceDirectoryList
              services={visibleServices}
              selectedId={selectedId}
              departmentById={departmentById}
              loading={listPending}
              failed={catalogFailed}
              filtered={filtered}
              onSelect={selectService}
              onRetry={() => {
                setServices(null);
                setCatalogFailed(false);
                setCatalogAttempt((attempt) => attempt + 1);
              }}
              onReset={resetFilters}
            />
          </div>

          {selected && (
            <div className="min-w-0 lg:sticky lg:top-24 lg:col-span-7">
              <ServiceDetailPanel
                service={selected}
                department={selected.departmentId ? departmentById[selected.departmentId] : undefined}
                selectedDate={selectedDate}
                minDate={today}
                details={details}
                onDateChange={setSelectedDate}
                onRetry={() => setDetailAttempt((attempt) => attempt + 1)}
              />
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
