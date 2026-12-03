import { z } from "zod";

export const apiErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.unknown()),
  }),
  requestId: z.uuid(),
});

export const healthStatusSchema = z.object({
  status: z.enum(["ok", "unavailable"]),
});
