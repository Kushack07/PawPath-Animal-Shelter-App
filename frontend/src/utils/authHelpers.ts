export interface AuthValidationResult {
  valid: boolean;
  error?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): AuthValidationResult {
  const trimmed = email.trim();
  if (!trimmed) return { valid: false, error: 'Please enter your email address.' };
  if (!EMAIL_RE.test(trimmed)) return { valid: false, error: 'Please enter a valid email address.' };
  return { valid: true };
}

export function validateSignUpInput(
  displayName: string,
  email: string,
  password: string,
  confirmPassword?: string
): AuthValidationResult {
  const nameTrim = displayName.trim();
  if (nameTrim.length < 2) {
    return { valid: false, error: 'Please enter a display name with at least 2 characters.' };
  }
  if (nameTrim.length > 100) {
    return { valid: false, error: 'Display name must be 100 characters or fewer.' };
  }
  const emailCheck = validateEmail(email);
  if (!emailCheck.valid) return emailCheck;
  if (password.length < 8) {
    return { valid: false, error: 'Use a password with at least 8 characters.' };
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return { valid: false, error: 'Passwords do not match.' };
  }
  return { valid: true };
}

export function validateSignInInput(email: string, password: string): AuthValidationResult {
  const emailCheck = validateEmail(email);
  if (!emailCheck.valid) return emailCheck;
  if (!password) return { valid: false, error: 'Please enter your password.' };
  return { valid: true };
}

export function extractFirebaseAuthCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const match = msg.match(/auth\/[a-z0-9-]+/i);
  return match ? match[0].toLowerCase() : '';
}

export function mapFirebaseAuthError(error: unknown): string {
  const code = extractFirebaseAuthCode(error);
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is disabled in Firebase Console. Use Google Sign-In, or enable Email/Password under Authentication → Sign-in method.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect. Double-check your credentials or request a password reset.';
    case 'auth/email-already-in-use':
      return 'An account already exists with that email address. Try signing in or recovering your password.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 8 characters recommended).';
    case 'auth/invalid-email':
      return 'That email address does not look valid. Please check and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts from this device. Please wait a few minutes and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing. Click "Continue with Google" to try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Allow popups for this site and retry.';
    case 'auth/network-request-failed':
      return 'Network error reaching Firebase Authentication. Check your connection and retry.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet authorized in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact an administrator if you believe this is an error.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'Authentication failed. Please try again.';
  }
}
