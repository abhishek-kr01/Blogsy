import { z } from "zod";

export const emailAddress = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((email) => email.toLowerCase());
const boundedPassword = z
  .string()
  .max(256)
  .refine(
    (value) => !/\p{Surrogate}/u.test(value),
    "Use valid Unicode characters.",
  )
  .refine(
    (value) => new TextEncoder().encode(value).length <= 512,
    "Password is too large.",
  );
export const newPassword = boundedPassword.refine((value) => {
  const length = Array.from(value).length;
  return length >= 12 && length <= 128;
}, "Use 12 to 128 characters.");
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const verificationToken = token;
export const registerInput = z
  .object({
    displayName: z.string().trim().min(1).max(80),
    email: emailAddress,
    password: newPassword,
  })
  .strict();
export const emailInput = z.object({ email: emailAddress }).strict();
export const verifyInput = z.object({ token, password: newPassword }).strict();
export const resetInput = z.object({ token, newPassword }).strict();
export const loginInput = z
  .object({
    email: emailAddress,
    password: boundedPassword.min(1),
    returnTo: z.string().max(512).optional(),
    intent: z.literal("studio").optional(),
  })
  .strict();

export function safeReaderReturn(value: string | undefined) {
  // Only released same-origin reader destinations are eligible.
  if (
    value === "/my-library" ||
    value === "/my-library/settings" ||
    value === "/articles" ||
    value === "/"
  )
    return value;
  return "/my-library";
}

export type ReaderAccount = {
  id: string;
  displayName: string;
  email: string;
  emailVerified: true;
  role: "READER";
  status: "ACTIVE";
  assurance: "VERIFIED_READER";
  notificationPreferences: { replies: boolean };
  bio?: string;
  avatarAssetId?: string;
};
