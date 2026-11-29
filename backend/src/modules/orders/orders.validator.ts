import { z } from "zod";
import { RequestValidationSchema } from "../../middleware/validate.middleware";
import { pincodeSchema, quoteItemsSchema } from "../delivery/delivery.validator";

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === "" ? undefined : v));

const moneyAmount = z.number().nonnegative().finite();

export const createOrderBodySchema = z
  .object({
    customer: z
      .object({
        fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
        phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit Indian mobile number"),
        email: z.string().trim().email("Please enter a valid email address").max(255),
      })
      .strict(),
    shippingAddress: z
      .object({
        addressLine1: z.string().trim().min(3, "House number and street address are required").max(255),
        addressLine2: optionalTrimmed(255),
        landmark: optionalTrimmed(150),
        city: z.string().trim().min(2, "City is required").max(100),
        state: z.string().trim().min(2, "State is required").max(100),
        postalCode: pincodeSchema,
      })
      .strict(),
    paymentMethod: z.enum(["UPI_MANUAL", "COD"], {
      errorMap: () => ({ message: "Payment method must be UPI_MANUAL or COD" }),
    }),
    items: quoteItemsSchema,
    idempotencyKey: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{16,128}$/, "idempotencyKey must be 16-128 URL-safe characters"),
    expectedTotals: z
      .object({ subtotal: moneyAmount, deliveryCharge: moneyAmount, totalAmount: moneyAmount })
      .strict(),
    notes: optionalTrimmed(500),
  })
  .strict();

export const createOrderSchema: RequestValidationSchema = { body: createOrderBodySchema };

const orderNumberParam = z.object({ orderNumber: z.string().trim().regex(/^TNL-[A-Z0-9-]{6,40}$/, "Invalid order number") }).strict();
const tokenQuery = z.object({ token: z.string().uuid("Invalid order access token") }).strict();

export const submitUtrSchema: RequestValidationSchema = {
  params: orderNumberParam,
  query: tokenQuery,
  body: z
    .object({
      utr: z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9]{6,30}$/, "UTR / transaction reference must be 6-30 letters or digits"),
    })
    .strict(),
};

export const getOrderSchema: RequestValidationSchema = {
  params: orderNumberParam,
  query: tokenQuery,
};

export const checkoutPreviewSchema: RequestValidationSchema = {
  body: z.object({ items: quoteItemsSchema, destinationPincode: pincodeSchema.optional() }).strict(),
};
