import type { ProductSizeType } from "@/types/product";

export type OrderStatus =
  | "AWAITING_VALIDATION"
  | "AWAITING_PAYMENT"
  | "PAYMENT_CONFIRMED"
  | "PREPARING"
  | "AWAITING_PICKUP"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderItem {
  id: string;
  productSizeId: string;
  productName: string;
  size: ProductSizeType;
  unitPriceCents: number;
  quantity: number;
  imageUrl: string | null;
  imageAlt: string | null;
}

export interface OrderEvent {
  toStatus: OrderStatus;
  createdAt: string;
}

export interface Order {
  id: string;
  number: number;
  status: OrderStatus;
  totalCents: number;
  items: OrderItem[];
  createdAt: string;
  paidAt: string | null;
  events: OrderEvent[];
  cancellation: {
    by: "CUSTOMER" | "ADMIN";
    reason: string;
    at: string;
    refundedAt: string | null;
  } | null;
}

export interface AdminOrder extends Order {
  customerName: string;
  customerPhone: string;
  events: Array<OrderEvent & { fromStatus: OrderStatus | null; actorName: string }>;
}
