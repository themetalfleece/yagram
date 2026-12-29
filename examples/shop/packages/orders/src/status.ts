/** Where an order can be. */
export const ORDER_STATUSES = ["waiting", "paid", "sent", "released"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Where an order can go from each. */
export const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  waiting: ["paid", "released"],
  paid: ["sent"],
  sent: [],
  released: [],
};
