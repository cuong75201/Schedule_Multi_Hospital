import { type LucideIcon, X } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router';

export type AdminNavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  end: boolean;
};

interface AdminNavPopupProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  ariaLabel: string;
  items: readonly AdminNavItem[];
  footer?: ReactNode;
}

export function AdminNavPopup({
  open,
  onClose,
  title = 'Danh mục chức năng',
  subtitle,
  ariaLabel,
  items,
  footer,
}: AdminNavPopupProps) {
  const { pathname } = useLocation();

  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-start bg-black/45 p-3 sm:p-4 lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[calc(100vh-1.5rem)] sm:max-h-[calc(100vh-2rem)] w-full max-w-xs flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-outline-variant px-4 py-3">
          <div className="min-w-0">
            <h2 className="font-headline text-title-md text-on-surface truncate">{title}</h2>
            {subtitle && (
              <p className="font-body text-body-sm text-on-surface-variant truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh mục chức năng"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label={ariaLabel} className="flex-1 overflow-y-auto p-3 flex flex-col gap-1">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to || label}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left font-label text-label-md no-underline transition-colors duration-state-change ${
                  isActive
                    ? 'bg-primary-soft text-on-primary-soft'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`
              }
            >
              <Icon size={18} aria-hidden="true" className="shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {footer && (
          <div className="border-t border-outline-variant bg-surface-container-low p-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
