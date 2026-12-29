export interface StaffProfile {
  user: { id: string; email: string };
  staff: {
    id: string;
    restaurant_id: string;
    role: "owner" | "kitchen";
    display_name: string;
  };
  restaurant: {
    id: string;
    slug: string;
    name: string;
    name_mr: string;
    name_hi: string;
    city: string;
    demo_upi_id: string;
  };
}

export interface KitchenOrderItem {
  id: string;
  dish_id: string;
  dish_name_en: string;
  dish_name_mr: string;
  dish_name_hi: string;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
  note: string;
}

export interface KitchenOrder {
  id: string;
  table_session_id: string;
  table_id: string;
  table_number: number;
  table_label: string;
  order_number: number;
  status: "awaiting_approval" | "accepted" | "preparing" | "ready" | "served" | "cancelled";
  is_first_order: boolean;
  total_paise: number;
  payment_status: "unpaid" | "paid";
  created_at: string;
  accepted_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  served_at: string | null;
  items: KitchenOrderItem[];
}

export interface KitchenServiceRequest {
  id: string;
  table_session_id: string;
  table_id: string;
  table_number: number;
  table_label: string;
  request_type: "waiter" | "water" | "bill" | "cleaning";
  note: string;
  status: "open" | "done";
  created_at: string;
}

export interface OpenTableBill {
  session_id: string;
  table_id: string;
  table_number: number;
  table_label: string;
  is_approved: boolean;
  order_count: number;
  unserved_count: number;
  total_paise: number;
  payment_status: "unpaid" | "paid";
  requested_payment_note: string | null;
  created_at: string;
}
