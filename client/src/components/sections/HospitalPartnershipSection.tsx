import { Building2, CalendarDays, Handshake, ListOrdered, Send } from 'lucide-react';
import { useState, type SubmitEventHandler } from 'react';

const benefits = [
  {
    icon: Building2,
    title: 'Cấu hình đa khoa, dịch vụ & chính sách riêng',
    description: 'Tùy chỉnh thời lượng khám, mức phí, hạn mức đặt bù (overbooking) và quy tắc hủy lịch theo từng chuyên khoa.',
  },
  {
    icon: ListOrdered,
    title: 'Điều phối hàng đợi & xử lý đến trễ',
    description: 'Cấp số thứ tự khi check-in, gọi số theo lượt, gắn cờ ưu tiên và sắp xếp lại hàng chờ.',
  },
  {
    icon: CalendarDays,
    title: 'Quản lý ca trực bác sĩ theo múi giờ chuẩn',
    description: 'Phân công ca Sáng / Chiều / Tối và cập nhật trạng thái nghỉ phép.',
  },
];

const fieldClass = 'w-full rounded-md border border-outline-variant bg-surface-container-lowest px-gutter-md py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-soft';
const labelClass = 'font-label text-label-md text-on-surface';

export function HospitalPartnershipSection() {
  const [feedback, setFeedback] = useState('');

  const handlePartnerSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    setFeedback('Yêu cầu chưa được gửi vì chức năng tiếp nhận trực tuyến chưa hoạt động.');
  };

  return (
    <section id="hospital-partnership" aria-labelledby="partnership-title" className="scroll-mt-16 py-section-lg bg-surface">
      <div className="max-w-310 mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm">
            <h2 id="partnership-title" className="font-headline text-headline-lg text-on-surface text-balance">
              Số hóa quy trình đặt lịch và điều phối tiếp nhận tại bệnh viện của bạn.
            </h2>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              CarePath cung cấp hạ tầng API để kết nối cổng đặt lịch bệnh nhân, bàn check-in cho nhân viên (STAFF) và hệ thống cấu hình cho quản trị viên (ADMIN).
            </p>
            <span className="inline-flex items-center gap-gutter-sm self-start rounded-full bg-primary-soft px-3 py-1 font-label text-label-md text-on-primary-soft">
              <Handshake size={16} className="shrink-0" aria-hidden="true" />
              Dành cho bệnh viện &amp; cơ sở y tế
            </span>
          </div>

          <ul className="flex flex-col gap-gutter-md">
            {benefits.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex items-start gap-gutter-md rounded-lg bg-surface-container-lowest p-gutter-md">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-on-primary-soft">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <h3 className="font-headline text-title-md text-on-surface">{title}</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">{description}</p>
                </div>
              </li>
            ))}
          </ul>

          <p className="font-body text-body-sm text-on-surface-variant">
            Email dành cho đối tác:{' '}
            <a href="mailto:cuong75201@gmail.com" className="text-primary underline underline-offset-4 hover:text-primary-container">
              cuong75201@gmail.com
            </a>
          </p>
        </div>

        <article className="lg:col-span-6 flex min-w-0 flex-col gap-gutter-md rounded-xl bg-surface-container-lowest p-gutter-lg shadow-sm sm:p-gutter-xl">
          <header className="flex flex-col gap-1">
            <h3 className="font-headline text-headline-sm text-on-surface">Liên hệ hợp tác triển khai</h3>
            <p id="partnership-form-description" className="font-body text-body-sm text-on-surface-variant">
              Kênh gửi yêu cầu hợp tác trực tuyến chưa hoạt động. Vui lòng không nhập thông tin cá nhân.
            </p>
          </header>

          <form id="partnership-form" onSubmit={handlePartnerSubmit} onChange={() => setFeedback('')} aria-describedby="partnership-form-description" className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>Tên bệnh viện / Cơ sở y tế</span>
              <input id="partner-hospital" type="text" autoComplete="organization" required placeholder="Ví dụ: Bệnh viện Đa khoa Khu vực A" className={fieldClass} />
            </label>

            <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className={labelClass}>Người liên hệ</span>
                <input id="partner-contact" type="text" required placeholder="Họ tên & chức vụ" className={fieldClass} />
              </label>
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className={labelClass}>Số điện thoại / Email</span>
                <input id="partner-phone" type="text" required placeholder="0912 345 678" className={fieldClass} />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>Nhu cầu triển khai</span>
              <textarea id="partner-notes" rows={3} placeholder="Số lượng chuyên khoa, số quầy tiếp nhận hoặc nhu cầu tích hợp hệ thống..." className={fieldClass} />
            </label>

            <button type="submit" className="inline-flex w-full items-center justify-center gap-gutter-sm rounded-md bg-primary px-gutter-lg py-3 font-label text-label-lg text-on-primary transition-colors duration-state-change hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <Send size={20} className="shrink-0" aria-hidden="true" />
              Gửi yêu cầu hợp tác
            </button>

            <p id="partner-feedback" role="status" className={feedback ? 'rounded-md bg-surface-container-low p-3 font-body text-body-sm text-on-surface' : 'sr-only'}>{feedback}</p>
          </form>
        </article>
      </div>
    </section>
  );
}
