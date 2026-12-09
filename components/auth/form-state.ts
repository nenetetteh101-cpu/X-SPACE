export interface AuthFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

export const INITIAL_AUTH_STATE: AuthFormState = {};
