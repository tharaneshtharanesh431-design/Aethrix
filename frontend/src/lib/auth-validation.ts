import { z } from "zod";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MOBILE_REGEX = /^\+?[1-9]\d{6,14}$/;
export const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;

export function normalizeMobile(value: string): string {
  const compact = value.trim().replace(/[\s\-().]/g, "");
  if (compact && !compact.startsWith("+")) {
    return `+${compact}`;
  }
  return compact;
}

export function detectIdentifierKind(value: string): "email" | "mobile" | "unknown" {
  const trimmed = value.trim();
  if (!trimmed) return "unknown";
  if (trimmed.includes("@") || EMAIL_REGEX.test(trimmed)) return "email";
  const digits = normalizeMobile(trimmed);
  if (/^\+?\d{4,}$/.test(digits)) return "mobile";
  return "unknown";
}

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Enter your work email address or mobile number.")
    .refine(
      (val) => EMAIL_REGEX.test(val) || MOBILE_REGEX.test(normalizeMobile(val)),
      "Enter a valid email address or mobile number with country code."
    ),
  password: z.string().min(1, "Enter your password."),
});

export interface PasswordRuleResult {
  id: string;
  label: string;
  passed: boolean;
}

export interface PasswordStrengthSummary {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too Weak" | "Weak" | "Fair" | "Strong" | "Enterprise Ready";
  rules: PasswordRuleResult[];
}

export function evaluatePasswordStrength(password: string): PasswordStrengthSummary {
  const rules: PasswordRuleResult[] = [
    {
      id: "length",
      label: "At least 10 characters",
      passed: password.length >= 10,
    },
    {
      id: "case",
      label: "Uppercase & lowercase letters",
      passed: /[a-z]/.test(password) && /[A-Z]/.test(password),
    },
    {
      id: "number",
      label: "At least one digit (0-9)",
      passed: /\d/.test(password),
    },
    {
      id: "symbol",
      label: "Special character (!@#$...)",
      passed: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const passedCount = rules.filter((r) => r.passed).length as 0 | 1 | 2 | 3 | 4;

  if (!password) {
    return { score: 0, label: "Too Weak", rules };
  }
  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthSummary["label"]> = {
    0: "Too Weak",
    1: "Weak",
    2: "Fair",
    3: "Strong",
    4: "Enterprise Ready",
  };
  return { score: passedCount, label: labels[passedCount], rules };
}

export const signupSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, "Username must be at least 3 characters.")
      .regex(
        USERNAME_REGEX,
        "Use 3-32 letters, numbers, dots, underscores, or hyphens."
      ),
    email: z
      .string()
      .trim()
      .regex(EMAIL_REGEX, "Enter a valid enterprise email address."),
    mobile: z
      .string()
      .trim()
      .refine(
        (val) => MOBILE_REGEX.test(normalizeMobile(val)),
        "Enter a valid mobile number (e.g. +1 415 555 0198)."
      ),
    password: z
      .string()
      .min(10, "Password must contain at least 10 characters."),
    confirmPassword: z.string().min(1, "Confirm your password."),
    acceptTerms: z.boolean().refine((val) => val, {
      message: "Accept the Terms of Service and Privacy Policy to continue.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const resetPasswordSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(6, "Enter the 6-character verification code."),
    password: z
      .string()
      .min(10, "New password must contain at least 10 characters."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export function extractFieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!result[key]) {
      result[key] = issue.message;
    }
  }
  return result;
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.trim().split("@");
  if (!local || !domain) return "al***@argyron-enterprise.io";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function maskMobileNumber(mobile: string): string {
  const digits = normalizeMobile(mobile);
  if (digits.length < 6) return "+1 ••• ••• 0198";
  return `${digits.slice(0, 3)} ••• ••${digits.slice(-2)}`;
}
