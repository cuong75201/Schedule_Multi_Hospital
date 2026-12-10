import { X } from 'lucide-react';
import type { HospitalDispatchItem } from '@/response/AppointmentResponse';
import type { AppointmentStatusHistoryItem } from '@/service/AppointmentService';

interface CancelAppointmentModalProps {
  target: HospitalDispatchItem | null;
  reason: string;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function CancelAppointmentModal({
  target,
  reason,
  onReasonChange,
  onClose,
  onConfirm,
}: CancelAppointmentModalProps) {
  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg w-full max-w-md flex flex-col gap-gutter-md shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-title-md text-on-surface">Hủy lịch khám {target.bookingCode}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-on-surface-variant hover:bg-surface-container"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>
        <p className="font-body text-body-sm text-on-surface-variant">
          Bệnh nhân: <strong className="text-on-surface">{target.patientName}</strong>. Theo quy định BR-1104, hủy lịch
          bởi bệnh viện cần ghi rõ lý do.
        </p>
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => onReasonChange(e.currentTarget.value)}
          placeholder="VD: Bác sĩ nghỉ đột xuất / Đổi lịch theo yêu cầu bệnh nhân..."
          className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-gutter-md py-2 rounded-md bg-error text-on-error font-label text-label-md cursor-pointer"
          >
            Xác nhận hủy
          </button>
        </div>
      </div>
    </div>
  );
}

interface AppointmentHistoryModalProps {
  target: HospitalDispatchItem | null;
  items: AppointmentStatusHistoryItem[];
  loading: boolean;
  onClose: () => void;
}

export function AppointmentHistoryModal({ target, items, loading, onClose }: AppointmentHistoryModalProps) {
  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg w-full max-w-lg flex flex-col gap-gutter-md shadow-lg max-h-[80vh]">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-title-md text-on-surface">Lịch sử trạng thái · {target.bookingCode}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-on-surface-variant hover:bg-surface-container"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto flex flex-col gap-2">
          {loading ? (
            <p className="font-body text-body-sm text-on-surface-variant">Đang tải lịch sử...</p>
          ) : items.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">Chưa có bản ghi thay đổi trạng thái.</p>
          ) : (
            items.map((h) => (
              <div
                key={h.id}
                className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md text-on-surface">
                    {h.fromStatus ?? 'MỚI'} → {h.toStatus}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    {new Date(h.changedAt).toLocaleString('vi-VN')}
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Người thực hiện: <span className="font-medium text-on-surface">{h.changedBy}</span>
                </span>
                {h.note && <span className="font-body text-body-sm text-on-surface">Ghi chú: {h.note}</span>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
