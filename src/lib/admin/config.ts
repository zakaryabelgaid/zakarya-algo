export class AdminConfigError extends Error {
  constructor(message = "The admin authentication is not configured.") {
    super(message);
    this.name = "AdminConfigError";
  }
}

export interface AdminConfig {
  username: string;
  passwordHash: string;
  sessionSecret: string;
  sessionTtlSeconds: number;
  sessionIdleSeconds: number;
}

export function getAdminConfig(): AdminConfig {
  const username = process.env.ADMIN_USERNAME?.trim();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const sessionSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  const sessionTtlSeconds = Number(process.env.ADMIN_SESSION_TTL_SECONDS ?? 28800);
  const sessionIdleSeconds = Number(process.env.ADMIN_SESSION_IDLE_SECONDS ?? 7200);

  if (!username || !passwordHash || !sessionSecret) {
    throw new AdminConfigError();
  }
  if (sessionSecret.length < 32) {
    throw new AdminConfigError("ADMIN_SESSION_SECRET must be at least 32 characters.");
  }

  return {
    username,
    passwordHash,
    sessionSecret,
    sessionTtlSeconds: Number.isFinite(sessionTtlSeconds)
      ? Math.max(300, sessionTtlSeconds)
      : 28800,
    sessionIdleSeconds: Number.isFinite(sessionIdleSeconds)
      ? Math.max(60, sessionIdleSeconds)
      : 7200,
  };
}

export function tryGetAdminConfig():
  | { config: AdminConfig; error: null }
  | { config: null; error: AdminConfigError } {
  try {
    return { config: getAdminConfig(), error: null };
  } catch (error) {
    return {
      config: null,
      error: error instanceof AdminConfigError ? error : new AdminConfigError(),
    };
  }
}
