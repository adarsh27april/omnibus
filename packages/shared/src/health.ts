import { z } from "zod";

export const healthStatusSchema = z.enum(["ok", "degraded", "down"]);
export type HealthStatus = z.infer<typeof healthStatusSchema>;

export const healthSchema = z.object({
  status: healthStatusSchema,
  version: z.string(),
  checks: z.record(z.string()).optional(),
});

export type Health = z.infer<typeof healthSchema>;
