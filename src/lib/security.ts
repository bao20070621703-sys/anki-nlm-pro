export function sanitizeExternalUrl(raw?: string, fallback: string = ''): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function validateStrongPassword(password: string): {
  valid: boolean;
  reasonVi: string;
  reasonEn: string;
} {
  if (password.length < 8) {
    return {
      valid: false,
      reasonVi: 'Mật khẩu phải có ít nhất 8 ký tự.',
      reasonEn: 'Password must be at least 8 characters long.',
    };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      reasonVi: 'Mật khẩu cần chứa ít nhất 1 chữ cái và 1 chữ số.',
      reasonEn: 'Password must include at least one letter and one number.',
    };
  }
  return { valid: true, reasonVi: '', reasonEn: '' };
}
