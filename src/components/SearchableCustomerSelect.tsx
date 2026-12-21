import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ChevronDown, Search, X, Check } from 'lucide-react';
import type { SampleCustomer } from '../types/sampleDelivery';

interface SearchableCustomerSelectProps {
  id?: string;
  customers: SampleCustomer[];
  value: string;
  onChange: (customerId: string) => void;
  disabled?: boolean;
  hasError?: boolean;
}

export const SearchableCustomerSelect: React.FC<SearchableCustomerSelectProps> = ({
  id = 'si-customer',
  customers,
  value,
  onChange,
  disabled = false,
  hasError = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === value) || null,
    [customers, value]
  );

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      [c.company, c.contactPerson, c.designation, c.country, c.email, c.phone, c.mobile, c.address]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [customers, query]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => searchInputRef.current?.focus(), 20);
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen]);

  const handleToggle = () => {
    if (disabled) return;
    setIsOpen((prev) => {
      const next = !prev;
      if (next) setQuery('');
      return next;
    });
  };

  const handleSelect = (customerId: string) => {
    onChange(customerId);
    setIsOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-stretch">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={handleToggle}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`w-full px-2.5 py-2 text-xs text-left bg-white border rounded-sm flex items-center justify-between gap-2 transition-colors focus:outline-none focus:ring-1 ${
            hasError
              ? 'border-red-400 bg-red-50/40 focus:ring-red-500'
              : isOpen
              ? 'border-[#0b1b3d] ring-1 ring-[#0b1b3d]'
              : 'border-slate-300 hover:border-slate-400 focus:ring-[#0b1b3d]'
          } ${disabled ? 'opacity-60 cursor-not-allowed bg-slate-50' : 'cursor-pointer'}`}
        >
          <span className="truncate flex-1">
            {selectedCustomer ? (
              <span className="text-slate-900 font-semibold">
                {selectedCustomer.company}
                {selectedCustomer.country ? (
                  <span className="text-slate-500 font-normal"> ({selectedCustomer.country})</span>
                ) : null}
                {selectedCustomer.contactPerson ? (
                  <span className="text-slate-500 font-normal"> — {selectedCustomer.contactPerson}</span>
                ) : null}
              </span>
            ) : (
              <span className="text-slate-400">&nbsp;</span>
            )}
          </span>
          <span className="flex items-center gap-1 shrink-0">
            {selectedCustomer && !disabled && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear selected customer"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    handleSelect('');
                  }
                }}
                className="p-0.5 text-slate-400 hover:text-slate-700 rounded-sm"
              >
                <X className="w-3.5 h-3.5" />
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </span>
        </button>
      </div>

      {isOpen && (
        <div
          className="absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-300 rounded-sm shadow-xl overflow-hidden"
          role="listbox"
          aria-label="Customer options"
        >
          <div className="p-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Search customer"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredCustomers.length === 1) {
                  e.preventDefault();
                  handleSelect(filteredCustomers[0].id);
                }
              }}
              className="w-full text-xs bg-white border border-slate-300 rounded-sm px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                aria-label="Clear customer search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {customers.length === 0 ? (
              <div className="px-3 py-4 text-xs text-slate-500 text-center">
                No customers available yet.
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="px-3 py-4 text-xs text-slate-500 text-center">
                No matching customers found.
              </div>
            ) : (
              filteredCustomers.map((c) => {
                const isSelected = c.id === value;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(c.id)}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                      isSelected ? 'bg-blue-50 text-[#0b1b3d]' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#0b1b3d] truncate">
                        {c.company}
                        {c.country ? (
                          <span className="ml-1.5 font-normal text-[11px] text-slate-500">
                            ({c.country})
                          </span>
                        ) : null}
                      </div>
                      {(c.contactPerson || c.designation || c.mobile || c.email) && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {[c.contactPerson, c.designation, c.mobile || c.phone, c.email]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#0b1b3d] shrink-0 mt-0.5" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
