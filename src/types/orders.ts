export interface ApiCartItem {
  id: number;
  product: number;
  product_name: string;
  product_slug: string;
  product_image?: string;
  size?: string;
  stock_quantity?: number;
  production_days?: number;
  quantity: number;
  /** Price before any running sale. */
  list_price?: string;
  unit_price: string;
  discount_percent?: string;
  subtotal: string;
}

export interface ApiCart {
  id: number;
  items: ApiCartItem[];
  total_price: string;
  item_count: number;
  updated_at?: string;
}

export interface ApiOrderItem {
  id: number;
  product: number;
  product_name: string;
  size?: string;
  unit_price: string;
  list_price?: string | null;
  discount_percent?: string;
  discount_name?: string;
  quantity: number;
  line_total: string;
  assigned_expert?: number | null;
  assigned_expert_name?: string | null;
  assigned_at?: string | null;
  queue_entered_at?: string | null;
  production_days_base?: number | null;
  production_days_override?: number | null;
  effective_production_days?: number | null;
  estimated_ready_at?: string | null;
  queue_position?: number | null;
  estimated_days_remaining?: number | null;
  estimated_completion_days?: number | null;
  expert_started_at?: string | null;
  expert_completed_at?: string | null;
  production_status?: 'not_started' | 'in_progress' | 'completed';
  /** Admin-only; absent for customers. */
  expert_fee?: string | null;
  expert_payout_status?: ExpertPayoutStatus;
  expert_paid_at?: string | null;
  expert_payment_method?: string;
  expert_payment_note?: string;
}

/** Expert desk job = one order line with parent order context. */
export interface ApiExpertJob {
  id: number;
  order_id: number;
  order_status: ApiOrder['status'];
  product: number;
  product_name: string;
  size?: string;
  quantity: number;
  unit_price: string;
  line_total: string;
  shipping_address: string;
  notes: string;
  has_minimum_deposit: boolean;
  assigned_expert?: number | null;
  assigned_expert_name?: string | null;
  assigned_at?: string | null;
  queue_entered_at?: string | null;
  production_days_base?: number | null;
  production_days_override?: number | null;
  effective_production_days?: number | null;
  estimated_ready_at?: string | null;
  queue_position?: number | null;
  estimated_days_remaining?: number | null;
  estimated_completion_days?: number | null;
  expert_started_at?: string | null;
  expert_completed_at?: string | null;
  production_status?: 'not_started' | 'in_progress' | 'completed';
  created_at: string;
  expert_fee?: string | null;
  expert_payout_status?: ExpertPayoutStatus;
  expert_paid_at?: string | null;
  expert_payment_method?: string;
  expert_payment_note?: string;
}

export type PaymentMethod = 'receipt' | 'bank_transfer' | 'mobile_money' | 'cash' | 'other';

export type OrderChannel =
  | 'online'
  | 'phone'
  | 'instagram'
  | 'telegram'
  | 'tiktok'
  | 'walk_in'
  | 'other';

export interface ApiOrderCustomer {
  id: number;
  full_name: string;
  /** Empty for offline customers created without a real email. */
  email: string;
  phone: string;
}

export interface ApiPaymentProof {
  id: number;
  order: number;
  /** Null for payments an admin recorded without a receipt. */
  image: string | null;
  amount: string;
  kind: 'deposit' | 'remaining' | 'full';
  method?: PaymentMethod;
  status: 'pending' | 'approved' | 'rejected';
  customer_note?: string;
  admin_note?: string;
  reviewed_at?: string | null;
  created_at: string;
}

export interface ApiOrder {
  id: number;
  status:
    | 'pending_payment'
    | 'payment_submitted'
    | 'payment_verified'
    | 'in_progress'
    | 'delivered'
    | 'completed'
    | 'cancelled';
  total_price: string;
  amount_paid: string;
  remaining_amount: string;
  deposit_required: string;
  has_minimum_deposit: boolean;
  is_fully_paid: boolean;
  shipping_address: string;
  notes: string;
  channel?: OrderChannel;
  customer?: ApiOrderCustomer;
  placed_by_name?: string | null;
  items: ApiOrderItem[];
  payment_proofs: ApiPaymentProof[];
  production_status?: 'not_started' | 'in_progress' | 'completed';
  created_at: string;
  updated_at: string;
}

export interface ApiExpertWorkload {
  expert_id: number;
  expert_name: string;
  expert_email: string;
  open_jobs: number;
  projected_clear_date: string | null;
  total_production_days: number;
}

export interface ApiCustomOrderPaymentProof {
  id: number;
  custom_order: number;
  image: string;
  amount: string;
  status: 'pending' | 'approved' | 'rejected';
  customer_note?: string;
  admin_note?: string;
  reviewed_at?: string | null;
  created_at: string;
}

export interface ApiCustomOrder {
  id: number;
  customer_id?: number;
  customer_email?: string;
  customer_name?: string;
  reference_image?: string | null;
  description: string;
  quoted_price?: string | null;
  amount_paid: string;
  remaining_amount: string;
  deposit_required: string;
  has_minimum_deposit: boolean;
  status:
    | 'pending_review'
    | 'approved'
    | 'rejected'
    | 'awaiting_payment'
    | 'payment_submitted'
    | 'in_progress'
    | 'completed';
  admin_note?: string;
  customer_confirmed: boolean;
  payment_proofs: ApiCustomOrderPaymentProof[];
  created_at: string;
  updated_at: string;
}

export type ExpertPayoutStatus = 'unset' | 'pending' | 'due' | 'paid';
export type ExpertPaymentMethod = 'cash' | 'bank_transfer' | 'mobile_money' | 'other';

export interface ApiExpertPayout {
  id: number;
  order_id: number;
  order_status: ApiOrder['status'];
  product_name: string;
  size?: string;
  quantity: number;
  expert_id: number;
  expert_name: string | null;
  assigned_at: string | null;
  expert_completed_at: string | null;
  production_status: 'not_started' | 'in_progress' | 'completed';
  expert_fee: string | null;
  expert_payout_status: ExpertPayoutStatus;
  expert_paid_at: string | null;
  paid_by_name: string | null;
  expert_payment_method: ExpertPaymentMethod | '';
  expert_payment_note: string;
}

export interface ApiPayoutTotals {
  due_total: string;
  due_count: number;
  paid_total: string;
  paid_count: number;
  pending_total: string;
  pending_count: number;
  unset_count: number;
}

export interface ApiPayoutLedger {
  summary: ApiPayoutTotals;
  results: ApiExpertPayout[];
  /** Admin only: one row per expert. */
  experts?: (ApiPayoutTotals & { expert_id: number; expert_name: string })[];
}