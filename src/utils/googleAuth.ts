import type { User } from 'firebase/auth';

export const auth = null;

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
];

const TOKEN_KEY = 'mainetti_google_oauth_token_v2';
const USER_KEY = 'mainetti_google_oauth_user_v2';
const EXPIRY_KEY = 'mainetti_google_oauth_expiry_v2';

export const saveTokenToStorage = (_token: string, _user: any) => {
  // Google / Firebase authentication is disabled.
};

export const getStoredTokenAndUser = (): { token: string; user: any } | null => {
  return null;
};

export const clearTokenStorage = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(EXPIRY_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

export const initAuth = (
  _onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  // Ensure any stale cached Google/Firebase tokens are cleared and never initialized
  clearTokenStorage();
  if (onAuthFailure) onAuthFailure();
  return () => {};
};

export const gisTokenClientSignIn = (): Promise<{ user: User; accessToken: string }> => {
  return Promise.reject(new Error('Google Sign-In is disabled.'));
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  throw new Error('Google & Firebase Sign-In are disabled.');
};

export const getAccessToken = async (): Promise<string | null> => {
  return null;
};

export const setCachedAccessToken = (_token: string | null) => {
  // Google authentication is disabled.
};

export const googleSignOut = async () => {
  clearTokenStorage();
};
