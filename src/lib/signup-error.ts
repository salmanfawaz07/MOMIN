type SignupErrorDetails = {
  code?: string;
  status?: number;
};

export function signupErrorMessage(error: unknown): string {
  const details: SignupErrorDetails = typeof error === 'object' && error !== null
    ? {
      code: 'code' in error && typeof error.code === 'string' ? error.code : undefined,
      status: 'status' in error && typeof error.status === 'number' ? error.status : undefined,
    }
    : {};

  if (
    details.status === 429
    || details.code === 'over_request_rate_limit'
    || details.code === 'over_email_send_rate_limit'
  ) {
    return 'Too many registration attempts. Please wait a moment and try again.';
  }

  if (details.code === 'weak_password') {
    return 'Choose a stronger password and try again.';
  }

  if (details.code === 'email_address_invalid') {
    return 'Enter a valid email address.';
  }

  if (details.code === 'signup_disabled') {
    return 'New registrations are temporarily unavailable. Please try again later.';
  }

  if (details.status === 422) {
    return 'We could not complete registration with these details. Check your email and password, or sign in or reset your password if you already have an account.';
  }

  if (typeof details.status === 'number' && details.status >= 500) {
    return 'Registration is temporarily unavailable. Please try again later.';
  }

  if (typeof details.status !== 'number') {
    return 'We could not reach the registration service. Check your connection and try again.';
  }

  return 'We could not create your account. Please check your details and try again.';
}
