'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  getPaymentMethod,
  PAYMENT_METHODS,
  PaymentMethodId,
} from '@/lib/payment-methods';

interface PaymentMethodPickerProps {
  value: PaymentMethodId;
  onChange: (id: PaymentMethodId) => void;
  orderRef?: string | number | null;
  compact?: boolean;
}

export const PaymentMethodPicker: React.FC<PaymentMethodPickerProps> = ({
  value,
  onChange,
  orderRef,
  compact = false,
}) => {
  const selected = getPaymentMethod(value);
  const [copied, setCopied] = useState(false);

  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(selected.accountValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60 mb-3">
          Choose how you paid
        </p>
        <div className="grid grid-cols-2 gap-3">
          {PAYMENT_METHODS.map((method) => {
            const active = value === method.id;
            return (
              <button
                key={method.id}
                type="button"
                onClick={() => onChange(method.id)}
                className={`rounded-2xl border px-4 py-4 text-left transition-all ${
                  active
                    ? 'border-[#B85D43] bg-[#B85D43]/10 shadow-sm'
                    : 'border-[#2C302E]/10 bg-white/60 hover:border-[#D4A373]/50'
                }`}
              >
                <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
                  {method.id === 'telebirr' ? 'Mobile Money' : 'Bank Transfer'}
                </p>
                <p className="font-serif text-lg text-[#2C302E] mt-1">{method.shortLabel}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`rounded-2xl border border-[#2C302E]/10 bg-white/70 ${
          compact ? 'p-4 space-y-3' : 'p-6 space-y-4'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className={`font-serif text-[#2C302E] ${compact ? 'text-lg' : 'text-xl'}`}>
              {selected.label} details
            </h3>
            <p className="text-xs text-[#2C302E]/60 font-medium mt-1">{selected.hint}</p>
          </div>
        </div>

        <div className="space-y-2 text-sm font-mono text-[#2C302E]/80">
          <p>
            Provider:{' '}
            <span className="text-[#2C302E] font-bold">{selected.provider}</span>
          </p>
          <p>
            Account Name:{' '}
            <span className="text-[#2C302E] font-bold">{selected.accountName}</span>
          </p>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#EFEBE4]/70 px-3 py-2.5">
            <p>
              {selected.accountLabel}:{' '}
              <span className="text-[#B85D43] font-bold tracking-wide">
                {selected.accountValue}
              </span>
            </p>
            <button
              type="button"
              onClick={() => void copyAccount()}
              className="inline-flex items-center gap-1.5 shrink-0 rounded-full bg-white px-3 py-1.5 text-[10px] uppercase tracking-widest font-bold text-[#2C302E] border border-[#2C302E]/10 hover:border-[#B85D43]/40"
            >
              {copied ? <Check className="w-3 h-3 text-[#52796F]" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          {orderRef != null && (
            <p>
              Order Ref: <span className="text-[#B85D43] font-bold">#{orderRef}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
