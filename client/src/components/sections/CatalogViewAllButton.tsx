import { ArrowRight } from "lucide-react";
import { Link } from "react-router";

interface CatalogViewAllButtonProps {
  label: string;
  to: string;
}

export function CatalogViewAllButton({ label, to }: CatalogViewAllButtonProps) {
  return (
    <div className="flex justify-center">
      <Link
        to={to}
        className="inline-flex min-h-11 items-center justify-center gap-gutter-sm rounded-md border border-outline-variant bg-surface-container-low px-gutter-lg font-label text-label-md text-on-surface no-underline transition-colors duration-state-change hover:bg-surface-container"
      >
        {label}
        <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </div>
  );
}
