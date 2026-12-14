import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type SelectDropdownProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaBusy?: boolean;
  ariaLabel?: string;
  className?: string;
  menuMaxHeightClass?: string;
};

export function SelectDropdown({
  id,
  value,
  onChange,
  options,
  placeholder = 'Chọn...',
  disabled = false,
  ariaBusy,
  ariaLabel,
  className = '',
  menuMaxHeightClass = 'max-h-60',
}: SelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === value);
  const showSearch = options.length > 8;
  const filteredOptions =
    showSearch && search.trim()
      ? options.filter((opt) => opt.label.toLowerCase().includes(search.trim().toLowerCase()))
      : options;

  useEffect(() => {
    if (!open) {
      setSearch('');
      return;
    }

    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-busy={ariaBusy}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-left font-body text-body-md text-on-surface transition-colors focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-on-surface-variant cursor-pointer ${className}`}
      >
        <span className={`truncate ${!selectedOption ? 'text-on-surface-variant' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-on-surface-variant transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && !disabled && (
        <div
          className={`absolute left-0 right-0 z-50 mt-1 rounded-[8px] border border-outline-variant bg-surface-container-lowest shadow-lg`}
        >
          {showSearch && (
            <div className="border-b border-surface-container p-1.5">
              <div className="relative flex items-center">
                <Search size={14} className="pointer-events-none absolute left-2.5 text-on-surface-variant" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm nhanh..."
                  className="w-full rounded border border-outline-variant bg-surface-container-low py-1 pr-2 pl-7 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          )}
          <ul
            id={listboxId}
            role="listbox"
            className={`overflow-y-auto py-1 ${menuMaxHeightClass}`}
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2 font-body text-body-sm text-on-surface-variant">Không có lựa chọn</li>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = option.value === value;
                return (
                  <li
                    key={option.value}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={option.disabled}
                  >
                    <button
                      type="button"
                      disabled={option.disabled}
                      onClick={() => {
                        if (option.disabled) return;
                        onChange(option.value);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-body text-body-sm transition-colors ${
                        option.disabled
                          ? 'cursor-not-allowed text-on-surface-variant opacity-50'
                          : isSelected
                            ? 'bg-primary-soft font-medium text-on-primary-soft cursor-pointer'
                            : 'text-on-surface hover:bg-surface-container-low cursor-pointer'
                      }`}
                    >
                      <span className="truncate">{option.label}</span>
                      {isSelected && <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
