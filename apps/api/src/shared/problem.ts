import { z } from "zod";

export const problemFieldErrorSchema = z.object({
  path: z.string(),
  message: z.string(),
});

export type ProblemFieldError = z.infer<typeof problemFieldErrorSchema>;

/** RFC 9457 Problem Details, as used by every API error response. */
export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  code: z.string().optional(),
  errors: z.array(problemFieldErrorSchema).optional(),
});

export type Problem = z.infer<typeof problemSchema>;
