'use client';

import React, { useState } from 'react';
import {
  Mail,
  Lock,
  LogIn,
  UserPlus,
  AlertTriangle,
  Languages,
  Moon,
  Sun,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '@/lib/firebase';
import { AppLanguage } from '@/lib/types';

interface AuthGateProps {
  lang: AppLanguage;
  isDark: boolean;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onContinueAsGuest: () => void;
}

export default function AuthGate({
  lang,
  isDark,
  onToggleLang,
  onToggleTheme,
  onContinueAsGuest,
}: AuthGateProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isEn = lang === 'en';

  const formatFirebaseError = (code?: string, rawMessage?: string): string => {
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return isEn
          ? 'Invalid email or password.'
          : 'Email hoặc mật khẩu không đúng.';
      case 'auth/email-already-in-use':
        return isEn
          ? 'This email is already registered. Try signing in instead.'
          : 'Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.';
      case 'auth/weak-password':
        return isEn
          ? 'Password must be at least 6 characters.'
          : 'Mật khẩu cần tối thiểu 6 ký tự.';
      case 'auth/invalid-email':
        return isEn ? 'Please enter a valid email address.' : 'Địa chỉ email không hợp lệ.';
      case 'auth/unauthorized-domain':
        return isEn
          ? 'This domain is not authorized yet. Add "anki-nlm-pro.vercel.app" in Firebase Console → Authentication → Settings → Authorized domains.'
          : 'Tên miền chưa được cấp phép. Hãy thêm "anki-nlm-pro.vercel.app" vào Firebase Console → Authentication → Settings → Authorized domains.';
      case 'auth/operation-not-allowed':
        return isEn
          ? 'This sign-in provider is not enabled in Firebase Console.'
          : 'Phương thức đăng nhập này chưa được bật trên Firebase Console.';
      case 'auth/network-request-failed':
        return isEn
          ? 'Network error. Please check your connection and try again.'
          : 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return '';
      default: {
        const detail = code || rawMessage || 'unknown';
        return isEn
          ? `Sign-in failed (${detail}). Please try again.`
          : `Đăng nhập thất bại (${detail}). Vui lòng kiểm tra lại và thử lại.`;
      }
    }
  };

  const handleGoogleSignIn = async () => {
    if (!auth || !googleProvider) {
      setErrorMsg(
        isEn
          ? 'Firebase Auth is not configured in this environment.'
          : 'Firebase Auth chưa được cấu hình trên môi trường này.'
      );
      return;
    }
    setLoadingGoogle(true);
    setErrorMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      const message = (err as { message?: string })?.message;

      // Fallback to redirect flow if popup is blocked or unsupported by browser/COOP
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/internal-error'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: unknown) {
          const rCode = (redirectErr as { code?: string })?.code;
          const rMsg = (redirectErr as { message?: string })?.message;
          const formatted = formatFirebaseError(rCode, rMsg);
          if (formatted) setErrorMsg(formatted);
        }
      } else {
        const formatted = formatFirebaseError(code, message);
        if (formatted) setErrorMsg(formatted);
      }
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) {
      setErrorMsg(
        isEn
          ? 'Firebase Auth is not configured in this environment.'
          : 'Firebase Auth chưa được cấu hình trên môi trường này.'
      );
      return;
    }
    setLoadingEmail(true);
    setErrorMsg('');
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      const message = (err as { message?: string })?.message;
      const msg = formatFirebaseError(code, message);
      if (msg) setErrorMsg(msg);
    } finally {
      setLoadingEmail(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f7f4] dark:bg-[#0f1115]">
      {/* Subtle, toned-down top bar so hero headline stands out first */}
      <header className="w-full max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-stone-900 dark:bg-stone-100 text-stone-50 dark:text-stone-900 flex items-center justify-center font-extrabold text-sm tracking-tight">
            A
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-stone-800 dark:text-stone-200 leading-tight">
              Anki NLM
            </div>
            <div className="text-xs text-stone-500 dark:text-stone-400">
              {isEn ? 'Cambridge & CEFR Flashcards' : 'Flashcard Cambridge & CEFR'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-transparent hover:bg-stone-200/50 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs font-semibold transition-colors"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'VI' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Light mode' : 'Dark mode'}
            className="p-2 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-transparent hover:bg-stone-200/50 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Centered Section — Hero heading is the unmistakable primary focal point */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-lg space-y-7">
          <div className="text-center space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700 dark:text-teal-400">
              {isEn ? 'Smart Vocabulary & Idioms' : 'Học Từ Vựng, Idiom & Phrase Thông Minh'}
            </p>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-stone-950 dark:text-white">
              {isEn ? 'Sign in to sync your learning' : 'Đăng nhập để lưu tiến trình học'}
            </h1>
            <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
              {isEn
                ? 'Sync flashcards, smart topics, and daily progress across desktop and mobile.'
                : 'Đồng bộ từ vựng, chủ đề phân loại và bảng tiến trình mỗi ngày trên mọi thiết bị.'}
            </p>
          </div>

          {/* Auth Card */}
          <div className="max-w-md mx-auto rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200/90 dark:border-stone-800 shadow-[0_12px_36px_-14px_rgba(28,25,23,0.12)] dark:shadow-[0_16px_48px_-14px_rgba(0,0,0,0.6)] p-6 space-y-5">
            {/* Google Sign-In Primary CTA */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loadingGoogle || !isFirebaseConfigured}
              className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:hover:bg-white dark:text-stone-900 font-bold text-sm shadow-sm transition-all active:scale-[0.99] disabled:opacity-50"
            >
              {loadingGoogle ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5.04c1.94 0 3.51.68 4.75 1.81l3.51-3.51C18.14 1.38 15.32 0 12 0 7.31 0 3.25 2.69 1.28 6.61l4.08 3.17C6.34 6.96 8.95 5.04 12 5.04z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.95 3.71-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.36 14.22A7.18 7.18 0 0 1 4.97 12c0-.77.14-1.52.39-2.22L1.28 6.61A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4.08-3.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.05 0-5.66-1.92-6.64-4.63l-4.08 3.17C3.25 21.31 7.31 24 12 24z"
                  />
                </svg>
              )}
              <span>{isEn ? 'Continue with Google (Gmail)' : 'Đăng nhập nhanh bằng Google (Gmail)'}</span>
            </button>

            {/* Divider */}
            <div className="relative flex items-center justify-center">
              <div className="border-t border-stone-200 dark:border-stone-800 w-full" />
              <span className="bg-white dark:bg-[#181b22] px-3 text-xs font-medium text-stone-400 shrink-0">
                {isEn ? 'or with Email' : 'hoặc bằng Email'}
              </span>
              <div className="border-t border-stone-200 dark:border-stone-800 w-full" />
            </div>

            {/* Login / Register Toggle */}
            <div className="grid grid-cols-2 gap-1 bg-stone-100 dark:bg-stone-900 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setErrorMsg('');
                }}
                className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                  authMode === 'login'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-sm'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                {isEn ? 'Sign In' : 'Đăng nhập'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setErrorMsg('');
                }}
                className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                  authMode === 'register'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-sm'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                {isEn ? 'Create Account' : 'Đăng ký mới'}
              </button>
            </div>

            {/* Email / Password Form */}
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email (e.g. name@gmail.com)"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEn ? 'Password (min 6 chars)' : 'Mật khẩu (tối thiểu 6 ký tự)'}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={loadingEmail || !isFirebaseConfigured}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50"
              >
                {loadingEmail ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : authMode === 'login' ? (
                  <LogIn className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>
                  {authMode === 'login'
                    ? isEn
                      ? 'Sign In with Email'
                      : 'Đăng nhập bằng Email'
                    : isEn
                      ? 'Register Account'
                      : 'Tạo tài khoản mới'}
                </span>
              </button>
            </form>
          </div>

          {/* Toned-down Guest Option so it doesn't visually compete with the main headline */}
          <div className="max-w-md mx-auto rounded-2xl bg-stone-100/80 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                <strong className="text-stone-800 dark:text-stone-200">
                  {isEn ? 'Guest Mode (Try without account):' : 'Chế độ Khách (Guest):'}
                </strong>{' '}
                {isEn
                  ? 'You can add words, view topics, and review immediately, but nothing will be saved (all data is wiped on exit/refresh) and time-based progress tracking is disabled.'
                  : 'Bạn vẫn thêm từ, phân loại chủ đề và ôn tập trực tiếp được, nhưng mọi dữ liệu sẽ KHÔNG được lưu (thoát hoặc tải lại trang sẽ xoá sạch) và bảng tiến trình theo thời gian sẽ bị khoá.'}
              </div>
            </div>

            <button
              type="button"
              onClick={onContinueAsGuest}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-stone-50 dark:bg-stone-800 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-xs font-semibold transition-colors"
            >
              <span>{isEn ? 'Continue as Guest (No Save)' : 'Tiếp tục với chế độ Khách (Không lưu)'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
