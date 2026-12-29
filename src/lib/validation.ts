import { z } from "zod";

export const tableTokenSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{24,80}$/, "Invalid table token");

export const joinSessionSchema = z.object({
  tableToken: tableTokenSchema,
});

// Intentionally strict on known fields so any client-sent price/total fields are ignored cleanly.
export const cartItemInputSchema = z.object({
  dish_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(50),
  note: z.string().max(200).optional().default(""),
});

export const placeOrderSchema = z.object({
  sessionId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  items: z.array(cartItemInputSchema).min(1).max(40),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(["accepted", "preparing", "ready", "served"]),
});

export const createServiceRequestSchema = z.object({
  sessionId: z.string().uuid(),
  requestType: z.enum(["waiter", "water", "bill", "cleaning"]),
  note: z.string().max(120).optional().default(""),
});

export const confirmPaymentSchema = z.object({
  paymentMethod: z.enum(["upi", "cash"]),
});

export const updateDishSchema = z
  .object({
    is_available: z.boolean().optional(),
    name_en: z.string().trim().min(2).max(80).optional(),
    name_mr: z.string().trim().min(1).max(80).optional(),
    name_hi: z.string().trim().min(1).max(80).optional(),
    price_paise: z.number().int().min(100).max(5_000_000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "No changes provided",
  });

export const resetDemoSchema = z.object({
  confirmText: z.literal("RESET"),
});

export const uuidParamSchema = z.string().uuid();
