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
  unit_price: string;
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
}

export interface ApiPaymentProof {
  id: number;
  order: number;
  image: string;
  amount: string;
  kind: 'deposit' | 'remaining' | 'full';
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
