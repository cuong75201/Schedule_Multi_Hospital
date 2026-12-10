import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import StaffManagementPanel from '@/components/admin/StaffManagementPanel';
import { useLoad } from '@/components/platform/common';
import { getPlatformHospitals } from '@/service/PlatformAdminService';

export default function PlatformHospitalStaffPage() {
  const { hospitalId = '' } = useParams<{ hospitalId: string }>();
  const hospitals = useLoad((s) => getPlatformHospitals(s), 'hospitals');
  const name = hospitals.data?.find((h) => h.id === hospitalId)?.name ?? '';

  return (
    <section className="flex flex-col gap-gutter-md">
      <Link to="/platform-admin/hospitals" className="inline-flex items-center gap-1.5 self-start font-label text-label-md text-primary no-underline hover:underline">
        <ArrowLeft size={16} aria-hidden="true" /> Về danh sách bệnh viện
      </Link>
      <StaffManagementPanel hospitalId={hospitalId} hospitalName={name || 'Bệnh viện'} />
    </section>
  );
}
