import { Hospital, House, SearchX } from "lucide-react";
import { Link } from "react-router";

const NotFound = () => {
  return (
      <main className="flex-1 flex items-center justify-center px-page-margin py-section-lg bg-surface-container-low">
    <section aria-labelledby="not-found-title" className="w-full max-w-2xl bg-surface-container-lowest rounded-xl p-gutter-xl border border-outline-variant shadow-sm flex flex-col items-center text-center gap-gutter-md">
      <span className="px-3 py-1 rounded-full bg-primary-soft text-on-primary-soft font-mono text-mono-sm" data-design-text-token="mono-sm">
        404 · KHÔNG TÌM THẤY TRANG
      </span>

      <div className="w-16 h-16 rounded-full bg-primary-soft text-primary flex items-center justify-center">
        <SearchX size={32} aria-hidden="true" />
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <h1 id="not-found-title" className="font-headline text-headline-md text-on-surface" data-design-text-token="headline-md">
          Không tìm thấy trang bạn yêu cầu
        </h1>
        <p className="font-body text-body-md text-on-surface-variant max-w-md mx-auto" data-design-text-token="body-md">
          Đường dẫn có thể đã thay đổi, mã lịch hẹn không còn tồn tại hoặc bạn không có quyền truy cập vào nội dung này.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-gutter-xs">
        <Link to="/" data-component-id="button-primary" data-component-type="button" data-component-variant="primary" className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-state-change">
          <House size={18} aria-hidden="true" />
          <span data-design-text-token="label-lg">Về trang chủ đặt lịch</span>
        </Link>

        <a href="../hospitals/HospitalDirectory.html" data-component-id="button-secondary" data-component-type="button" data-component-variant="secondary" className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded-md bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container transition-colors duration-state-change">
          <Hospital size={18} className="text-primary" aria-hidden="true" />
          <span data-design-text-token="label-lg">Xem tất cả bệnh viện</span>
        </a>
      </div>

      <div className="w-full pt-gutter-md mt-gutter-xs border-t border-surface-container flex flex-wrap items-center justify-center gap-gutter-md font-label text-label-md text-primary">
        <a href="../catalog/ServiceDoctorDirectory.html" className="hover:underline" data-design-text-token="label-md">Danh mục dịch vụ khám</a>
        <span className="text-outline-variant" aria-hidden="true">·</span>
        <a href="../patient-portal/PatientPortal.html" className="hover:underline" data-design-text-token="label-md">Lịch hẹn của tôi</a>
        <span className="text-outline-variant" aria-hidden="true">·</span>
        <a href="../home/CarePathHome.html#hospital-partnership" className="hover:underline" data-design-text-token="label-md">Hỗ trợ kỹ thuật 1900 1234</a>
      </div>
    </section>
  </main>
  )
}

export default NotFound
