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

const VIETNAMESE_CHAR_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

/**
 * Detects malformed cards accidentally created from notes/URLs/labels before parser hardening.
 */
export function isMalformedCardWord(word: string): boolean {
  const w = (word || '').trim();
  if (!w || w.length > 90) return true;
  if (w.split(/\s+/).length > 9) return true;
  if (VIETNAMESE_CHAR_REGEX.test(w)) return true;
  if (/https?:\/\//i.test(w)) return true;
  if (/^[\(\[]/.test(w)) return true;
  if (
    /^(cambridge dictionary|oxford dictionary|simple meaning|english meaning|definition|example|tip|note|mẹo|lưu ý)\b/i.test(
      w
    )
  ) {
    return true;
  }
  return false;
}

