export type PaymentMethodId = 'telebirr' | 'cbe';

export interface PaymentMethod {
  id: PaymentMethodId;
  label: string;
  shortLabel: string;
  provider: string;
  accountLabel: string;
  accountValue: string;
  accountName: string;
  hint: string;
}

/** Studio deposit destinations shown at checkout / account proof upload. */
export const PAYMENT_METHODS: PaymentMethod[] = [
  {
    id: 'telebirr',
    label: 'Telebirr',
    shortLabel: 'Telebirr',
    provider: 'Ethio Telecom Telebirr',
    accountLabel: 'Telebirr Number',
    accountValue: '0922346150',
    accountName: 'Kaku Craft Studio',
    hint: 'Send the deposit via Telebirr, then upload the SMS or app screenshot.',
  },
  {
    id: 'cbe',
    label: 'CBE Bank Transfer',
    shortLabel: 'CBE',
    provider: 'Commercial Bank of Ethiopia',
    accountLabel: 'Account Number',
    // Placeholder 13-digit CBE account until real studio account is wired.
    accountValue: '1000123456789',
    accountName: 'Kaku Craft Studio',
    hint: 'Transfer the deposit from CBE Birr, then upload the receipt screenshot.',
  },
];

export function getPaymentMethod(id: PaymentMethodId | null | undefined): PaymentMethod {
  return PAYMENT_METHODS.find((m) => m.id === id) || PAYMENT_METHODS[0];
}
