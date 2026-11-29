import { z } from "zod";
import { RequestValidationSchema } from "../../middleware/validate.middleware";

export const quoteItemsSchema = z
  .array(
    z
      .object({
        variantId: z.string().uuid("Invalid variant ID format"),
        quantity: z.number().int().min(1, "Quantity must be at least 1").max(50, "Maximum quantity per item is 50"),
      })
      .strict()
  )
  .min(1, "At least one item is required")
  .max(50, "Too many line items")
  .refine((items) => new Set(items.map((i) => i.variantId)).size === items.length, {
    message: "Each variant may appear only once; combine quantities instead",
  });

export const pincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, "Destination pincode must be a valid 6-digit Indian postal code");

export const deliveryQuoteSchema: RequestValidationSchema = {
  body: z
    .object({
      items: quoteItemsSchema,
      destinationPincode: pincodeSchema,
    })
    .strict(),
};
