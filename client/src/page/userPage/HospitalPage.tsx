import { ArrowLeft, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { HospitalDirectoryList } from '@/components/hospital/HospitalDirectoryList';
import { HospitalDetailPanel, type DetailSection, type HospitalDetails } from '@/components/hospital/HospitalDetailPanel';
import useCallApi, { type ApiCallResult } from '@/hook/useCallApi';
import type { Response } from '@/response/ApiResponse';
import type { Hospital, HospitalDirectoryPage } from '@/response/HospitalResponse';
import { getEffectiveHospitalPolicy, getHospitalDepartments, getHospitalDirectory, getServiceListByHospital } from '@/service/TenantService';

const pageSize = 20;
const statuses = [
  ['ALL', 'Tất cả'],
  ['ACTIVE', 'Đang hoạt động'],
  ['INACTIVE', 'Ngừng hoạt động'],
  ['SUSPENDED', 'Tạm ngưng'],
] as const;
type StatusFilter = (typeof statuses)[number][0];

async function loadPages<T>(getPage: (page: string) => Promise<Response<T[]>>, signal: AbortSignal) {
  const items: T[] = [];
  for (let page = 0; ; page++) {
    signal.throwIfAborted();
    const response = await getPage(String(page));
    const rows = response.result ?? [];
    items.push(...rows);
    if (rows.length < pageSize) return { ...response, result: items };
  }
}

const NOT_FOUND_CODES = new Set([404, 1009, 1010, 1011, 1012, 1013, 1018, 1035]);

function toSection<T>(response: ApiCallResult<T>, allowNotFound = false): DetailSection<T> {
  if (response && !('failed' in response)) return { data: response.result, failed: false };
  const isNotFound = response?.status_code !== undefined && NOT_FOUND_CODES.has(response.status_code);
  return { data: null, failed: !(allowNotFound && isNotFound) };
}

export default function HospitalPage() {
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const linkedHospital = (state as { selectedHospital?: Hospital } | null)?.selectedHospital;
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(0);
  const [requestedId, setRequestedId] = useState<string | undefined>(() => searchParams.get('hospitalId') ?? undefined);
  const [listAttempt, setListAttempt] = useState(0);
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [directory, setDirectory] = useState<DetailSection<HospitalDirectoryPage> | null>(null);
  const [detailResult, setDetailResult] = useState<{ hospitalId: string; attempt: number; details: HospitalDetails } | null>(null);
  const { execute, loading: directoryLoading } = useCallApi({ showErrorToast: false });
  const { execute: executeDetails } = useCallApi({ showErrorToast: false });

  const keyword = query.trim();
  const filtered = keyword !== '' || status !== 'ALL';
  const pageData = directory?.data;
  const pagePending = directoryLoading || !directory || (!!pageData && pageData.page !== page);
  const hospitals = pagePending ? [] : pageData?.items ?? [];
  const selected =
    hospitals.find(hospital => hospital.id === requestedId) ??
    (requestedId && linkedHospital?.id === requestedId ? linkedHospital : undefined) ??
    hospitals[0];
  const selectedId = selected?.id;
  const details = detailResult && detailResult.hospitalId === selectedId && detailResult.attempt === detailAttempt ? detailResult.details : null;
  const hasNoMatches = !pagePending && !!pageData && filtered && hospitals.length === 0;

  const loadDirectory = useEffectEvent(async (page: number, keyword: string, status: StatusFilter, signal: AbortSignal) => {
    const response = await execute(() => getHospitalDirectory(page, keyword, status === 'ALL' ? undefined : status, signal), signal);
    if (!signal.aborted) {
      const section = toSection(response);
      if (section.data && page > 0 && page >= section.data.totalPages) {
        setDirectory(null);
        setPage(Math.max(0, section.data.totalPages - 1));
      } else {
        setDirectory(section);
      }
    }
  });

  const loadDetails = useEffectEvent(async (hospitalId: string, attempt: number, signal: AbortSignal) => {
    const [policy, departments, services] = await Promise.all([
      executeDetails(() => getEffectiveHospitalPolicy(hospitalId, signal), signal),
      executeDetails(() => getHospitalDepartments(hospitalId, signal), signal),
      executeDetails(() => loadPages(page => getServiceListByHospital(hospitalId, page, String(pageSize), 'id,asc', signal), signal), signal),
    ]);
    if (!signal.aborted) {
      setDetailResult({
        hospitalId,
        attempt,
        details: { policy: toSection(policy, true), departments: toSection(departments), services: toSection(services) },
      });
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void loadDirectory(page, keyword, status, controller.signal), keyword ? 200 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [keyword, status, page, listAttempt]);

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    void loadDetails(selectedId, detailAttempt, controller.signal);
    return () => controller.abort();
  }, [selectedId, detailAttempt]);

  const selectHospital = (id: string) => {
    setRequestedId(id);
    if (!window.matchMedia('(min-width: 64rem)').matches) {
      const panel = document.getElementById('hospital-detail-panel');
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: 'start' });
    }
  };

  const updateFilter = (nextQuery: string, nextStatus: StatusFilter) => {
    setQuery(nextQuery);
    setStatus(nextStatus);
    if (nextQuery.trim() === keyword && nextStatus === status) return;
    setDirectory(null);
    setRequestedId(undefined);
    setPage(0);
  };

  const changePage = (nextPage: number) => {
    setRequestedId(undefined);
    setPage(nextPage);
    document.getElementById('hospital-master-detail')?.scrollIntoView({ block: 'start' });
  };

  return (
    <main id="top" className="flex-1">
      <section className="border-b border-surface-container bg-surface-container-low py-section">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-gutter-md px-page-margin">
          <div className="flex flex-col justify-between gap-gutter-md md:flex-row md:items-end">
            <div className="flex flex-col gap-gutter-xs">
              <Link to="/" className="inline-flex items-center gap-1.5 self-start font-label text-label-md text-primary no-underline hover:underline"><ArrowLeft size={16} aria-hidden="true" />Quay lại trang chủ</Link>
              <h1 className="font-headline text-headline-lg text-on-surface">Mạng lưới bệnh viện đối tác</h1>
              <p className="max-w-2xl font-body text-body-md text-on-surface-variant">Chọn bệnh viện để xem chuyên khoa, dịch vụ và chính sách đặt lịch.</p>
            </div>
            {pageData && <span role="status" className="shrink-0 font-body text-body-sm text-on-surface-variant">{pageData.totalElements} bệnh viện{filtered ? ' phù hợp' : ''}</span>}
          </div>
          <div className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md md:flex-row md:items-center md:justify-between">
            <label className="relative flex w-full items-center md:max-w-md">
              <span className="sr-only">Tìm bệnh viện đối tác</span>
              <Search size={20} className="pointer-events-none absolute left-3 text-on-surface-variant" aria-hidden="true" />
              <input type="search" value={query} maxLength={120} onChange={event => updateFilter(event.currentTarget.value, status)} placeholder="Tìm tên bệnh viện, mã BV hoặc địa chỉ…" className="min-h-11 w-full rounded-md border border-outline-variant bg-surface-container-lowest pr-gutter-md pl-10 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none" />
            </label>
            <div role="group" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
              {statuses.map(([value, label]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => updateFilter(query, value)} className={`min-h-9 rounded-full px-3 font-label text-label-md transition-colors ${status === value ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface hover:bg-surface-container'}`}>{label}</button>)}
            </div>
          </div>
        </div>
      </section>

      <section id="hospital-master-detail" className="scroll-mt-16 bg-surface py-section" aria-label="Danh sách và chi tiết bệnh viện">
        <div className="mx-auto grid max-w-[1240px] items-start gap-gutter-lg px-page-margin lg:grid-cols-12">
          <div className={hasNoMatches ? 'col-span-full' : 'lg:col-span-5'}>
            <HospitalDirectoryList hospitals={hospitals} selectedId={selectedId} loading={pagePending} failed={!!directory?.failed} filtered={filtered} onSelect={selectHospital} onRetry={() => { setDirectory(null); setListAttempt(attempt => attempt + 1); }} onReset={() => updateFilter('', 'ALL')} />
            {pageData && pageData.totalPages > 1 && (
              <nav aria-label="Phân trang bệnh viện" className="mt-gutter-md flex flex-wrap items-center justify-between gap-2">
                <button type="button" disabled={pagePending || page === 0} onClick={() => changePage(page - 1)} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3 font-label text-label-md text-primary enabled:hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60"><ChevronLeft size={16} aria-hidden="true" />Trang trước</button>
                <span role="status" className="font-body text-body-sm text-on-surface-variant">Trang {page + 1} / {pageData.totalPages}</span>
                <button type="button" disabled={pagePending || page + 1 >= pageData.totalPages} onClick={() => changePage(page + 1)} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3 font-label text-label-md text-primary enabled:hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60">Trang sau<ChevronRight size={16} aria-hidden="true" /></button>
              </nav>
            )}
          </div>
          {selected && <div className="min-w-0 lg:sticky lg:top-24 lg:col-span-7">
            <HospitalDetailPanel hospital={selected} details={details} onRetry={() => setDetailAttempt(attempt => attempt + 1)} />
          </div>}
        </div>
      </section>
    </main>
  );
}
