export interface DeliveryChannelStatus {
  channel: "email" | "sms";
  provider: string;
  dispatched: boolean;
  development_mode: boolean;
  development_preview_code: string | null;
  message: string;
}

export interface UserPublic {
  id: string;
  username: string;
  email: string;
  mobile_number: string;
  status: string;
  email_verified: boolean;
  mobile_verified: boolean;
  created_at: string;
}

export interface SessionInfo {
  session_id: string;
  remember_me: boolean;
  expires_at: string;
  last_seen_at: string;
}

export interface RegisterResponse {
  user: UserPublic;
  verification_ticket: string;
  masked_email: string;
  masked_mobile: string;
  email_delivery: DeliveryChannelStatus;
  mobile_delivery: DeliveryChannelStatus;
  next_step: string;
  message: string;
}

export interface VerificationActionResponse {
  status: string;
  email_verified: boolean;
  mobile_verified: boolean;
  account_status: string;
  next_step: string;
  message: string;
  delivery?: DeliveryChannelStatus | null;
}

export interface VerificationStatusResponse {
  username: string;
  masked_email: string;
  masked_mobile: string;
  email_verified: boolean;
  mobile_verified: boolean;
  account_status: string;
  next_step: string;
}

export interface LoginResponse {
  authenticated: boolean;
  user: UserPublic;
  session: SessionInfo;
  csrf_token: string;
  message: string;
}

export interface MeResponse {
  user: UserPublic;
  session: SessionInfo;
}

export interface ForgotPasswordResponse {
  accepted: boolean;
  channel: "email" | "mobile";
  message: string;
  delivery?: DeliveryChannelStatus | null;
}

export interface ResetPasswordResponse {
  reset: boolean;
  sessions_revoked: number;
  message: string;
}

export interface OAuthProviderStatus {
  provider: "google" | "github" | "microsoft" | "aws";
  display_name: string;
  configured: boolean;
  missing_env_vars: string[];
  authorization_ready: boolean;
  message: string;
}

export interface PendingVerificationContext {
  username?: string;
  email?: string;
  mobile_number?: string;
  masked_email?: string;
  masked_mobile?: string;
  verification_ticket?: string;
  email_verified?: boolean;
  mobile_verified?: boolean;
  email_preview_code?: string | null;
  mobile_preview_code?: string | null;
  email_provider?: string;
  sms_provider?: string;
}

export class AuthApiError extends Error {
  status: number;
  code: string;
  field?: string | null;
  extra: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    field?: string | null,
    extra: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
    this.code = code;
    this.field = field;
    this.extra = extra;
  }
}

export function isUnauthenticatedSessionError(err: unknown): boolean {
  if (!(err instanceof AuthApiError)) {
    return false;
  }
  return (
    err.status === 401 ||
    err.status === 403 ||
    err.code === "AUTHENTICATION_REQUIRED" ||
    err.code === "SESSION_REVOKED" ||
    err.code === "SESSION_EXPIRED" ||
    err.code === "VERIFICATION_REQUIRED"
  );
}

const PENDING_STORAGE_KEY = "argyron_pending_verification";
const RECOVERY_STORAGE_KEY = "argyron_pending_recovery";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }
  const encodedName = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(encodedName)) {
      return decodeURIComponent(trimmed.slice(encodedName.length));
    }
  }
  return null;
}

export function hasClientSessionHint(): boolean {
  return Boolean(readCookie("argyron_csrf"));
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { requireCsrf?: boolean; csrfOverride?: string | null } = {}
): Promise<T> {
  const { requireCsrf = false, csrfOverride = null, headers, ...init } = options;
  const requestHeaders = new Headers(headers);

  if (init.body && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (requireCsrf) {
    const csrfToken = csrfOverride || readCookie("argyron_csrf");
    if (csrfToken) {
      requestHeaders.set("X-CSRF-Token", csrfToken);
    }
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      credentials: "include",
      headers: requestHeaders,
      cache: "no-store",
    });
  } catch {
    throw new AuthApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the ARGYRON authentication service. Verify the backend server is running."
    );
  }

  const rawText = await response.text();
  let parsed: Record<string, unknown> = {};
  let parsedJson = false;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
      parsedJson = true;
    } catch {
      parsed = { message: rawText };
    }
  }

  if (!response.ok) {
    const code =
      typeof parsed.code === "string" ? parsed.code : `HTTP_${response.status}`;
    const fallbackMessage =
      response.status >= 500
        ? "Authentication service is temporarily unavailable. Verify that the FastAPI backend and PostgreSQL database are running."
        : `Request failed with status ${response.status}.`;
    const message =
      parsedJson && typeof parsed.message === "string"
        ? parsed.message
        : fallbackMessage;
    const field =
      typeof parsed.field === "string" || parsed.field === null
        ? parsed.field
        : undefined;
    throw new AuthApiError(response.status, code, message, field, parsed);
  }

  return parsed as unknown as T;
}

export function savePendingVerification(ctx: PendingVerificationContext): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const existing = loadPendingVerification();
    const merged = { ...existing, ...ctx };
    window.sessionStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function loadPendingVerification(): PendingVerificationContext {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.sessionStorage.getItem(PENDING_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingVerificationContext) : {};
  } catch {
    return {};
  }
}

export function clearPendingVerification(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(PENDING_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export interface PendingRecoveryContext {
  channel: "email" | "mobile";
  contact: string;
  preview_code?: string | null;
  provider?: string;
}

export function savePendingRecovery(ctx: PendingRecoveryContext): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(ctx));
  } catch {
    // Ignore
  }
}

export function loadPendingRecovery(): PendingRecoveryContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingRecoveryContext) : null;
  } catch {
    return null;
  }
}

export function clearPendingRecovery(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(RECOVERY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export const authApi = {
  register(payload: {
    username: string;
    email: string;
    mobile_number: string;
    password: string;
    confirm_password: string;
    accept_terms: boolean;
    accept_privacy: boolean;
  }): Promise<RegisterResponse> {
    return apiRequest<RegisterResponse>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  verifyEmail(payload: {
    email?: string;
    code?: string;
    token?: string;
    verification_ticket?: string;
  }): Promise<VerificationActionResponse> {
    return apiRequest<VerificationActionResponse>("/api/v1/auth/verify-email", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  resendEmail(payload: {
    email?: string;
    verification_ticket?: string;
  }): Promise<VerificationActionResponse> {
    return apiRequest<VerificationActionResponse>("/api/v1/auth/resend-email", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  verifyMobileOtp(payload: {
    mobile_number?: string;
    verification_ticket?: string;
    otp: string;
  }): Promise<VerificationActionResponse> {
    return apiRequest<VerificationActionResponse>("/api/v1/auth/verify-mobile", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  resendMobileOtp(payload: {
    mobile_number?: string;
    verification_ticket?: string;
  }): Promise<VerificationActionResponse> {
    return apiRequest<VerificationActionResponse>("/api/v1/auth/resend-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getVerificationStatus(ticket: string): Promise<VerificationStatusResponse> {
    return apiRequest<VerificationStatusResponse>(
      `/api/v1/auth/verification-status?ticket=${encodeURIComponent(ticket)}`,
      { method: "GET" }
    );
  },

  login(payload: {
    identifier: string;
    password: string;
    remember_me: boolean;
  }): Promise<LoginResponse> {
    return apiRequest<LoginResponse>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  me(): Promise<MeResponse> {
    return apiRequest<MeResponse>("/api/v1/auth/me", {
      method: "GET",
    });
  },

  logout(csrfOverride?: string | null): Promise<{ logged_out: boolean; message: string }> {
    return apiRequest<{ logged_out: boolean; message: string }>(
      "/api/v1/auth/logout",
      {
        method: "POST",
        requireCsrf: true,
        csrfOverride,
      }
    );
  },

  forgotPassword(payload: {
    channel: "email" | "mobile";
    contact: string;
  }): Promise<ForgotPasswordResponse> {
    return apiRequest<ForgotPasswordResponse>("/api/v1/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  resetPassword(payload: {
    token_or_code: string;
    password: string;
    confirm_password: string;
  }): Promise<ResetPasswordResponse> {
    return apiRequest<ResetPasswordResponse>("/api/v1/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  listOAuthProviders(): Promise<OAuthProviderStatus[]> {
    return apiRequest<OAuthProviderStatus[]>("/api/v1/auth/oauth/providers", {
      method: "GET",
    });
  },

  startOAuthAuthorize(
    provider: "google" | "github" | "microsoft" | "aws"
  ): Promise<{ authorization_url?: string; configured: boolean; message: string }> {
    return apiRequest<{ authorization_url?: string; configured: boolean; message: string }>(
      `/api/v1/auth/oauth/${provider}/authorize`,
      { method: "GET" }
    );
  },
};
