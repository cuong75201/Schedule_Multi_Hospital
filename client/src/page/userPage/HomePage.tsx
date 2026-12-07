import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import HospitalSelector from "@/components/sections/HospitalSelector";
import { QuickBookingHero } from "@/components/sections/QuickBookingHero";
import ServiceCatalog from "@/components/sections/ServiceCatalog";
import { HospitalPartnershipSection } from "@/components/sections/HospitalPartnershipSection";
import useCallApi from "@/hook/useCallApi";
import type { Hospital } from "@/response/HospitalResponse";
import type { ReceptionWindow } from "@/response/ReceptionWindowResponse";
import type { Service } from "@/response/ServiceResponse";
import { getReceptionWindows } from "@/service/ReceptionWindowService";
import { getHospitalList, getServiceList, getServiceListByHospital } from "@/service/TenantService";

const HOSPITAL_PREVIEW_SIZE = 3;
const SERVICE_PREVIEW_SIZE = 4;
const HOSPITAL_SERVICE_PAGE_SIZE = 20;

type WindowsResult = { key: string; windows: ReceptionWindow[] | null };
type HospitalServicesResult = { hospitalId: string; attempt: number; services: Service[] | null };

async function fetchHospitalServices(hospitalId: string, signal: AbortSignal) {
  const services: Service[] = [];
  for (let page = 0; ; page++) {
    const response = await getServiceListByHospital(hospitalId, String(page), String(HOSPITAL_SERVICE_PAGE_SIZE), "id,asc", signal);
    const items = response.result ?? [];
    services.push(...items);
    if (items.length < HOSPITAL_SERVICE_PAGE_SIZE) return { ...response, result: services };
  }
}

function isBookingDate(value: string, minDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= minDate;
}

export default function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hash, state } = useLocation();
  const scrolledHash = useRef('');
  const directoryHospital = (state as { bookingHospital?: Hospital } | null)?.bookingHospital;
  const today = new Intl.DateTimeFormat('en-CA').format(new Date());
  const dateParam = searchParams.get('date');
  const bookingDate = dateParam && isBookingDate(dateParam, today) ? dateParam : today;
  const [hospitals, setHospitals] = useState<Hospital[] | null>(null);
  const [services, setServices] = useState<Service[] | null>(null);
  const [windowsResult, setWindowsResult] = useState<WindowsResult | null>(null);
  const [windowsAttempt, setWindowsAttempt] = useState(0);
  const [hospitalAttempt, setHospitalAttempt] = useState(0);
  const [serviceAttempt, setServiceAttempt] = useState(0);
  const [hospitalServicesResult, setHospitalServicesResult] = useState<HospitalServicesResult | null>(null);
  const [hospitalServicesAttempt, setHospitalServicesAttempt] = useState(0);
  const [hospitalId, setHospitalId] = useState<string | null>(() => searchParams.get('hospitalId'));
  const [catalogHospital, setCatalogHospital] = useState<Hospital | null>(() => directoryHospital ?? null);
  const [serviceId, setServiceId] = useState<string | null>(() => searchParams.get('serviceId'));
  const [doctorId, setDoctorId] = useState<string | null>(() => searchParams.get('doctorId'));
  const { execute: executeHospitals, loading: hospitalsLoading } = useCallApi();
  const { execute: executeServices, loading: servicesLoading } = useCallApi();
  const { execute: executeHospitalServices } = useCallApi();
  const { execute: executeWindows } = useCallApi();
  const visibleHospitals = hospitalsLoading ? null : hospitals;
  const visibleServices = servicesLoading ? null : services;
  const selectedHospital = hospitalId;
  const currentHospitalServices = hospitalServicesResult?.hospitalId === selectedHospital && hospitalServicesResult.attempt === hospitalServicesAttempt
    ? hospitalServicesResult
    : null;
  const hospitalServices = currentHospitalServices?.services?.filter(service => service.status === 'ACTIVE') ?? [];
  const selectedService = hospitalServices.find(service => service.id === serviceId) ?? hospitalServices[0];
  const selectedServiceId = selectedService?.id;
  const windowsKey = `${selectedHospital}:${selectedServiceId}:${bookingDate}:${windowsAttempt}`;
  const currentWindows = windowsResult?.key === windowsKey ? windowsResult : null;
  const previewHospitals = visibleHospitals ?? [];
  const serviceHospital = selectedService?.hospital ?? (catalogHospital?.id === selectedHospital ? catalogHospital : null);
  const bookingHospitals = serviceHospital && !previewHospitals.some(hospital => hospital.id === serviceHospital.id)
    ? [...previewHospitals, serviceHospital]
    : previewHospitals;

  const loadHospitals = useEffectEvent(async (signal: AbortSignal) => {
    const response = await executeHospitals(() => getHospitalList("0", String(HOSPITAL_PREVIEW_SIZE), undefined, signal), signal);
    if (signal.aborted) return;
    if (response && !("failed" in response)) setHospitals(response.result ?? []);
    else setHospitals([]);
  });

  const loadServices = useEffectEvent(async (signal: AbortSignal) => {
    const response = await executeServices(() => getServiceList("0", String(SERVICE_PREVIEW_SIZE), undefined, signal), signal);
    if (signal.aborted) return;
    if (response && !("failed" in response)) setServices(response.result ?? []);
    else setServices([]);
  });

  const loadWindows = useEffectEvent(async (hospital: string, service: string, date: string, key: string, signal: AbortSignal) => {
    const response = await executeWindows(() => getReceptionWindows(hospital, service, date, signal), signal);
    if (!signal.aborted) {
      setWindowsResult({ key, windows: response && !("failed" in response) ? response.result ?? [] : null });
    }
  });

  const loadHospitalServices = useEffectEvent(async (hospitalId: string, attempt: number, signal: AbortSignal) => {
    const response = await executeHospitalServices(() => fetchHospitalServices(hospitalId, signal), signal);
    if (!signal.aborted) {
      setHospitalServicesResult({ hospitalId, attempt, services: response && !("failed" in response) ? response.result ?? [] : null });
    }
  });

  const waitingForSections = hash !== '#booking-hero' && (hospitals === null || services === null);
  useEffect(() => {
    if (scrolledHash.current !== hash) scrolledHash.current = '';
    if (!hash || waitingForSections || scrolledHash.current === hash) return;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      target.scrollIntoView({ block: 'start' });
      scrolledHash.current = hash;
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, waitingForSections]);

  useEffect(() => {
    const controller = new AbortController();
    void loadHospitals(controller.signal);

    return () => controller.abort();
  }, [hospitalAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    void loadServices(controller.signal);

    return () => controller.abort();
  }, [serviceAttempt]);

  useEffect(() => {
    if (!selectedHospital) return;
    const controller = new AbortController();
    void loadHospitalServices(selectedHospital, hospitalServicesAttempt, controller.signal);
    return () => controller.abort();
  }, [selectedHospital, hospitalServicesAttempt]);

  useEffect(() => {
    if (!selectedHospital || !selectedServiceId || !bookingDate) return;
    const controller = new AbortController();
    void loadWindows(selectedHospital, selectedServiceId, bookingDate, windowsKey, controller.signal);
    return () => controller.abort();
  }, [bookingDate, selectedHospital, selectedServiceId, windowsKey]);

  const selectBookingDate = (date: string) => {
    const nextDate = isBookingDate(date, today) ? date : today;
    setSearchParams(params => {
      const next = new URLSearchParams(params);
      next.set('date', nextDate);
      return next;
    }, { replace: true });
  };

  const retryHospitals = () => {
    setHospitals(null);
    setHospitalAttempt(attempt => attempt + 1);
  };

  const retryServices = () => {
    setServices(null);
    setServiceAttempt(attempt => attempt + 1);
  };

  const retryBooking = () => {
    if (hospitals?.length === 0) retryHospitals();
    if (services?.length === 0) retryServices();
  };

  const selectHospital = (id: string) => {
    setHospitalId(id);
    setServiceId(null);
    setDoctorId(null);
  };

  const handleSelectService = (id: string) => {
    setServiceId(id);
    setDoctorId(null);
  };

  const handlePickService = (service: Service) => {
    setCatalogHospital(service.hospital);
    setHospitalId(service.hospitalId);
    setServiceId(service.id);
    setDoctorId(null);
    const bookingField = document.getElementById("booking-service");
    bookingField?.focus({ preventScroll: true });
    bookingField?.scrollIntoView({ block: "center" });
  };

  return (
    <div className="flex-1">
      <QuickBookingHero
        hospitals={bookingHospitals}
        selectedHospital={selectedHospital}
        onSelectHospital={selectHospital}
        services={hospitalServices}
        hospitalServicesLoading={!!selectedHospital && !currentHospitalServices}
        hospitalServicesFailed={currentHospitalServices?.services === null}
        onRetryHospitalServices={() => setHospitalServicesAttempt(attempt => attempt + 1)}
        service={selectedService}
        onSelectService={handleSelectService}
        selectedDoctorId={doctorId}
        onSelectDoctor={setDoctorId}
        bookingDate={bookingDate}
        minBookingDate={today}
        onSelectBookingDate={selectBookingDate}
        windows={currentWindows?.windows ?? []}
        windowsLoading={!!(selectedHospital && selectedServiceId && bookingDate) && !currentWindows}
        windowsFailed={currentWindows?.windows === null}
        onRetryWindows={() => setWindowsAttempt(attempt => attempt + 1)}
        isCatalogEmpty={visibleHospitals?.length === 0 && !serviceHospital && !visibleServices?.length}
        onRetry={retryBooking}
      />
      <HospitalSelector
        hospitals={visibleHospitals}
        selectedHospital={selectedHospital}
        onSelectHospital={selectHospital}
        onRetry={retryHospitals}
      />
      <ServiceCatalog
        services={visibleServices}
        onPickService={handlePickService}
        onRetry={retryServices}
      />
      <HospitalPartnershipSection />
    </div>
  );
}
