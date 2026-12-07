import { useEffect, useEffectEvent, useState } from 'react';
import { Navigate } from 'react-router';
import Loading from '@/components/fallback/Loading';
import { MyAppointmentsSection } from '@/components/portal/MyAppointmentsSection';
import { PatientOverviewSection } from '@/components/portal/PatientOverviewSection';
import { PatientProfileSection } from '@/components/portal/PatientProfileSection';
import { useAuth } from '@/context/Auth.context';
import useCallApi from '@/hook/useCallApi';
import type { Appointment } from '@/response/AppointmentResponse';
import type { Response } from '@/response/ApiResponse';
import type { Hospital } from '@/response/HospitalResponse';
import type { Service } from '@/response/ServiceResponse';
import { getMyAppointments } from '@/service/AppointmentService';
import { getHospitalList, getServiceList } from '@/service/TenantService';

const pageSize = 50;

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

export default function PatientPortalPage() {
  const { user, loading: authLoading } = useAuth();
  const { execute } = useCallApi({ showErrorToast: false });

  const [attempt, setAttempt] = useState(0);
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [hospitalById, setHospitalById] = useState<Record<string, Hospital>>({});
  const [serviceById, setServiceById] = useState<Record<string, Service>>({});

  const loadPortalData = useEffectEvent(async (signal: AbortSignal) => {
    const [apptsRes, hospitalsRes, servicesRes] = await Promise.all([
      execute(() => getMyAppointments(signal), signal),
      execute(() => loadPages((page) => getHospitalList(page, String(pageSize), 'id,asc', signal), signal), signal),
      execute(() => loadPages((page) => getServiceList(page, String(pageSize), 'id,asc', signal), signal), signal),
    ]);

    if (signal.aborted) return;

    if (hospitalsRes && !('failed' in hospitalsRes) && hospitalsRes.result) {
      const hMap: Record<string, Hospital> = {};
      for (const h of hospitalsRes.result) hMap[h.id] = h;
      setHospitalById(hMap);
    }

    if (servicesRes && !('failed' in servicesRes) && servicesRes.result) {
      const sMap: Record<string, Service> = {};
      for (const s of servicesRes.result) sMap[s.id] = s;
      setServiceById(sMap);
    }

    if (!apptsRes || 'failed' in apptsRes) {
      setFailed(true);
      setAppointments([]);
      return;
    }

    setFailed(false);
    setAppointments(apptsRes.result ?? []);
  });

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    void loadPortalData(controller.signal);
    return () => controller.abort();
  }, [user, attempt]);

  if (authLoading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;

  const refreshAppointments = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  return (
    <main id="top" className="flex-1">
      <PatientOverviewSection
        user={user}
        appointments={appointments}
        hospitalById={hospitalById}
        serviceById={serviceById}
      />
      <MyAppointmentsSection
        appointments={appointments}
        failed={failed}
        hospitalById={hospitalById}
        serviceById={serviceById}
        onRetry={() => {
          setAppointments(null);
          refreshAppointments();
        }}
        onRefresh={refreshAppointments}
      />
      <PatientProfileSection user={user} />
    </main>
  );
}
