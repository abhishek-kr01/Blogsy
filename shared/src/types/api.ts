import type { z } from "zod";
import type { apiErrorSchema, healthStatusSchema } from "../schemas/api.js";

export type ApiError = z.infer<typeof apiErrorSchema>;
export type HealthStatus = z.infer<typeof healthStatusSchema>;

export type ApiSuccess<Data, Meta = Record<string, unknown>> = {
  success: true;
  data: Data;
  meta?: Meta;
};

export type ApiResponse<Data, Meta = Record<string, unknown>> =
  ApiSuccess<Data, Meta> | ApiError;
