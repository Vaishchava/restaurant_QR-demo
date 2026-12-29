export type Language = "en" | "mr" | "hi";

export type StaffRole = "owner" | "kitchen";
export type ServingVessel = "plate" | "bowl" | "glass";
export type OrderStatus =
  | "awaiting_approval"
  | "accepted"
  | "preparing"
  | "ready"
  | "served"
  | "cancelled";
export type ServiceRequestType = "waiter" | "water" | "bill" | "cleaning";
export type PaymentMethod = "upi" | "cash";

export interface RestaurantInfo {
  id: string;
  slug: string;
  name: string;
  name_mr: string;
  name_hi: string;
  city: string;
  demo_upi_id: string;
}

export interface TableInfo {
  id: string;
  table_number: number;
  label: string;
}

export interface MenuCategory {
  id: string;
  slug: string;
  name_en: string;
  name_mr: string;
  name_hi: string;
  sort_order: number;
}

export interface MenuDish {
  id: string;
  category_id: string;
  slug: string;
  name_en: string;
  name_mr: string;
  name_hi: string;
  description_en: string;
  description_mr: string;
  description_hi: string;
  price_paise: number;
  is_veg: boolean;
  serving_vessel: ServingVessel;
  portion_size: string;
  serves_label: string;
  image_url: string;
  is_sample_photo: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface GuestMenuData {
  restaurant: RestaurantInfo;
  table: TableInfo;
  categories: MenuCategory[];
  dishes: MenuDish[];
}

export interface CartItem {
  dish_id: string;
  quantity: number;
  note: string;
}

export interface GuestOrderItem {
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

export interface GuestOrder {
  id: string;
  order_number: number;
  status: OrderStatus;
  is_first_order: boolean;
  total_paise: number;
  payment_status: "unpaid" | "paid";
  created_at: string;
  accepted_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  served_at: string | null;
  items: GuestOrderItem[];
}

export interface GuestSessionState {
  session_id: string;
  restaurant_id: string;
  table_id: string;
  status: "open" | "closed";
  is_approved: boolean;
  payment_status: "unpaid" | "paid";
  payment_method: PaymentMethod | null;
}

export interface GuestServiceRequest {
  id: string;
  request_type: ServiceRequestType;
  note: string;
  status: "open" | "done";
  created_at: string;
  resolved_at: string | null;
}

export interface PlaceOrderResult {
  order_id: string;
  order_number: number;
  status: OrderStatus;
  is_first_order: boolean;
  total_paise: number;
  duplicate: boolean;
}
