import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email().max(320);

export const emailRequestSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export type EmailRequest = z.infer<typeof emailRequestSchema>;

export const emailVerifySchema = z
  .object({
    email: emailSchema,
    code: z.string().regex(/^\d{6}$/, "Expected a six-digit code"),
  })
  .strict();

export type EmailVerify = z.infer<typeof emailVerifySchema>;

export const userSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    displayName: z.string().nullish(),
    avatarUrl: z.string().url().nullish(),
    emailVerifiedAt: z.string().nullish(),
    createdAt: z.string(),
  })
  .strict();

export type User = z.infer<typeof userSchema>;

export const authResultSchema = z
  .object({
    user: userSchema,
    isNewUser: z.boolean(),
  })
  .strict();

export type AuthResult = z.infer<typeof authResultSchema>;

export const emailRequestResultSchema = z
  .object({
    message: z.string(),
    retryAfterSeconds: z.number().int().positive().optional(),
  })
  .strict();

export type EmailRequestResult = z.infer<typeof emailRequestResultSchema>;
