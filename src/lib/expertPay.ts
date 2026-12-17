import type { QueryClient } from '@tanstack/react-query';
import type { ExpertPaymentMethod, ExpertPayoutStatus } from '@/types/orders';

export const PAYOUT_STATUS_LABELS: Record<ExpertPayoutStatus, string> = {
  unset: 'No fee set',
  pending: 'In production',
  due: 'Due',
  paid: 'Paid',
};

/** Same words from the expert's side of the ledger. */
export const EXPERT_PAYOUT_STATUS_LABELS: Record<ExpertPayoutStatus, string> = {
  unset: 'Fee pending',
  pending: 'Upcoming',
  due: 'Owed to you',
  paid: 'Paid',
};

export const PAYOUT_STATUS_STYLES: Record<ExpertPayoutStatus, string> = {
  unset: 'bg-[#2C302E]/5 text-[#2C302E]/55',
  pending: 'bg-[#D4A373]/20 text-[#9c6a3c]',
  due: 'bg-[#B85D43]/12 text-[#B85D43]',
  paid: 'bg-[#52796F]/15 text-[#52796F]',
};

export const EXPERT_PAYMENT_METHODS: ExpertPaymentMethod[] = ['cash', 'mobile_money', 'bank_transfer', 'other'];

export const EXPERT_PAYMENT_METHOD_LABELS: Record<ExpertPaymentMethod, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile money (telebirr, M-Pesa)',
  bank_transfer: 'Bank transfer',
  other: 'Other',
};

export function invalidateExpertPay(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['expert-payouts'] });
  void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
  void queryClient.invalidateQueries({ queryKey: ['admin-order'] });
  void queryClient.invalidateQueries({ queryKey: ['expert-jobs'] });
}
