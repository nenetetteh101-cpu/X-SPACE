export type AuthErrorCode =
  | "invalid_credentials"
  | "email_taken"
  | "provider_error";

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}
