import type { ApiOrder, ApiOrderItem, OrderChannel, PaymentMethod } from '@/types/orders';

export const CHANNEL_LABELS: Record<OrderChannel, string> = {
  online: 'Online',
  phone: 'Phone',
  instagram: 'Instagram',
  telegram: 'Telegram',
  tiktok: 'TikTok',
  walk_in: 'Walk-in',
  other: 'Other',
};

/** Channels an admin can pick when entering an order (online = self-checkout only). */
export const ADMIN_ORDER_CHANNELS: Exclude<OrderChannel, 'online'>[] = [
  'phone',
  'instagram',
  'telegram',
  'tiktok',
  'walk_in',
  'other',
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  receipt: 'Receipt upload',
  bank_transfer: 'Bank transfer',
  mobile_money: 'Mobile money',
  cash: 'Cash',
  other: 'Other',
};

/** Methods for payments an admin records directly (receipts come from customers). */
export const ADMIN_PAYMENT_METHODS: Exclude<PaymentMethod, 'receipt'>[] = [
  'cash',
  'bank_transfer',
  'mobile_money',
  'other',
];

export interface AdminOrderPaymentInput {
  amount: string;
  method: Exclude<PaymentMethod, 'receipt'>;
  note?: string;
}

export interface AdminCreateOrderPayload {
  customer_id?: number;
  new_customer?: { full_name: string; phone?: string; email?: string };
  items: { product_id: number; size?: string; quantity: number }[];
  channel: Exclude<OrderChannel, 'online'>;
  shipping_address?: string;
  notes?: string;
  payment?: AdminOrderPaymentInput;
}

export interface OrderAction {
  label: string;
  status: string;
  tone: 'go' | 'danger';
  /** Ask before running: these are hard to undo. */
  confirm?: string;
}

/** Status moves an admin can make next, mirroring the backend's transition rules. */
export function nextOrderActions(order: ApiOrder): OrderAction[] {
  const actions: OrderAction[] = [];
  if (order.status === 'payment_verified' && order.has_minimum_deposit) {
    actions.push({ label: 'Start production', status: 'in_progress', tone: 'go' });
  }
  if (order.status === 'in_progress') {
    actions.push({ label: 'Mark delivered', status: 'delivered', tone: 'go' });
  }
  if (order.status === 'delivered' && order.is_fully_paid) {
    actions.push({ label: 'Complete order', status: 'completed', tone: 'go' });
  }
  if (['pending_payment', 'payment_submitted', 'payment_verified', 'in_progress'].includes(order.status)) {
    actions.push({
      label: 'Cancel order',
      status: 'cancelled',
      tone: 'danger',
      confirm: 'Cancelling releases any reserved stock and removes its lines from expert queues. This cannot be undone.',
    });
  }
  return actions;
}

export const ORDER_STEPS = ['Placed', 'Deposit paid', 'In production', 'Delivered', 'Completed'] as const;

/** Index into ORDER_STEPS of the last reached step, or -1 when cancelled. */
export function orderStepIndex(status: ApiOrder['status']): number {
  switch (status) {
    case 'pending_payment':
    case 'payment_submitted':
      return 0;
    case 'payment_verified':
      return 1;
    case 'in_progress':
      return 2;
    case 'delivered':
      return 3;
    case 'completed':
      return 4;
    default:
      return -1;
  }
}

export function lineNeedsExpert(order: ApiOrder, item: ApiOrderItem): boolean {
  return (
    !item.assigned_expert &&
    item.production_status !== 'completed' &&
    !['delivered', 'completed', 'cancelled'].includes(order.status)
  );
}

export function orderNumber(id: number): string {
  return `#ORD-KAKU-${id}`;
}