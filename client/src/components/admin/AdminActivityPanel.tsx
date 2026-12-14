import { Bell, History } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import useCallApi from '@/hook/useCallApi';
import type { AuditEntry, NotificationEntry } from '@/response/AdminActivityResponse';
import { getHospitalAuditLogs, getHospitalNotifications } from '@/service/AdminActivityService';

type AdminActivityPanelProps = {
  hospitalId: string;
};

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}

export default function AdminActivityPanel({ hospitalId }: AdminActivityPanelProps) {
  const { execute } = useCallApi({ showErrorToast: true });
  const executeRef = useRef(execute);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    executeRef.current = execute;
  }, [execute]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void Promise.all([
      executeRef.current(() => getHospitalAuditLogs(hospitalId, controller.signal), controller.signal),
      executeRef.current(() => getHospitalNotifications(hospitalId, controller.signal), controller.signal),
    ])
      .then(([auditResponse, notificationResponse]) => {
        if (controller.signal.aborted) return;
        if (auditResponse && !('failed' in auditResponse) && auditResponse.result) {
          setAuditLogs(auditResponse.result);
        }
        if (notificationResponse && !('failed' in notificationResponse) && notificationResponse.result) {
          setNotifications(notificationResponse.result);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [hospitalId]);

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-md text-on-surface">Kiểm toán &amp; Thông báo</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Nhật ký hoạt động và trạng thái thông báo đã được ghi nhận cho bệnh viện.
        </p>
      </div>

      <section className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center gap-2 text-on-surface font-headline text-title-md">
          <History size={18} className="text-primary" aria-hidden="true" />
          <h2>Nhật ký hệ thống</h2>
        </div>
        {loading ? (
          <p className="font-body text-body-md text-on-surface-variant">Đang tải nhật ký...</p>
        ) : auditLogs.length === 0 ? (
          <p className="rounded-[8px] border border-outline-variant bg-surface-container-low p-gutter-md font-body text-body-md text-on-surface-variant">
            Chưa có bản ghi kiểm toán cho bệnh viện này.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-md text-center">
                  <th className="py-2.5 px-4 text-center">Thời gian</th>
                  <th className="py-2.5 px-4 text-center">Thao tác</th>
                  <th className="py-2.5 px-4 text-center">Đối tượng</th>
                  <th className="py-2.5 px-4 text-center">Mã đối tượng</th>
                  <th className="py-2.5 text-center">Người thực hiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {auditLogs.map((entry) => (
                  <tr key={entry.id} className="font-body text-body-sm">
                    <td className="py-3 pr-4 whitespace-nowrap">{formatDateTime(entry.createdAt)}</td>
                    <td className="py-3 pr-4 font-label text-label-md">{entry.action}</td>
                    <td className="py-3 pr-4">{entry.entityType}</td>
                    <td className="py-3 pr-4 font-mono text-mono-sm">{entry.entityId ?? '—'}</td>
                    <td className="py-3">{entry.actorId ?? entry.actorType ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center gap-2 text-on-surface font-headline text-title-md">
          <Bell size={18} className="text-primary" aria-hidden="true" />
          <h2>Trạng thái thông báo</h2>
        </div>
        {loading ? (
          <p className="font-body text-body-md text-on-surface-variant">Đang tải trạng thái thông báo...</p>
        ) : notifications.length === 0 ? (
          <p className="rounded-[8px] border border-outline-variant bg-surface-container-low p-gutter-md font-body text-body-md text-on-surface-variant">
            Chưa có thông báo nào được đưa vào hàng đợi cho bệnh viện này.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-md text-center">
                  <th className="py-2.5 px-4 text-center">Thời điểm</th>
                  <th className="py-2.5 px-4 text-center">Mẫu</th>
                  <th className="py-2.5 px-4 text-center">Kênh</th>
                  <th className="py-2.5 px-4 text-center">Trạng thái</th>
                  <th className="py-2.5 px-4 text-center">Thử lại</th>
                  <th className="py-2.5 text-center">Đã gửi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {notifications.map((entry) => (
                  <tr key={entry.id} className="font-body text-body-sm">
                    <td className="py-3 pr-4 whitespace-nowrap">{formatDateTime(entry.createdAt)}</td>
                    <td className="py-3 pr-4 font-mono text-mono-sm">{entry.templateCode}</td>
                    <td className="py-3 pr-4">{entry.channel}</td>
                    <td className="py-3 pr-4">{entry.status}</td>
                    <td className="py-3 pr-4">{entry.retryCount}</td>
                    <td className="py-3 whitespace-nowrap">{entry.sentAt ? formatDateTime(entry.sentAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
