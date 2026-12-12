'use client';

import React, { useState } from 'react';
import {
  Mail,
  Lock,
  LogIn,
  UserPlus,
  Sparkles,
  AlertTriangle,
  Cloud,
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

  const formatFirebaseError = (code?: string): string => {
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
          ? 'Domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.'
          : 'Tên miền chưa được cấp phép trong Firebase Console → Authentication → Settings → Authorized domains.';
      case 'auth/popup-closed-by-user':
        return '';
      default:
        return isEn
          ? 'Authentication failed. Please try again.'
          : 'Đăng nhập thất bại. Vui lòng kiểm tra lại và thử lại.';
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
      const msg = formatFirebaseError(code);
      if (msg) setErrorMsg(msg);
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
      const msg = formatFirebaseError(code);
      if (msg) setErrorMsg(msg);
    } finally {
      setLoadingEmail(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f7f4] dark:bg-[#0f1115]">
      {/* Minimal top bar */}
      <header className="w-full max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm font-extrabold text-sm">
            A
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-stone-900 dark:text-stone-50 leading-none">
              Anki NLM
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn ? 'Cambridge & CEFR Flashcards' : 'Flashcard Cambridge & CEFR'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-bold"
          >
            <Languages className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{lang === 'vi' ? 'VI' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Centered Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900/50 text-xs font-bold text-indigo-700 dark:text-indigo-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isEn ? 'Smart Vocabulary & Idioms' : 'Học Từ Vựng, Idiom & Phrase Thông Minh'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
              {isEn ? 'Sign in to sync your learning' : 'Đăng nhập để lưu tiến trình học'}
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              {isEn
                ? 'Sync flashcards, smart topics, and daily progress across desktop and mobile.'
                : 'Đồng bộ từ vựng, chủ đề phân loại và bảng tiến trình mỗi ngày trên mọi thiết bị.'}
            </p>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200/90 dark:border-stone-800 shadow-[0_12px_40px_-12px_rgba(28,25,23,0.12)] dark:shadow-[0_16px_48px_-12px_rgba(0,0,0,0.6)] p-6 space-y-5">
            {/* Google Sign-In Primary CTA */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loadingGoogle || !isFirebaseConfigured}
              className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-white dark:hover:bg-stone-100 dark:text-stone-900 font-bold text-sm shadow-sm transition-all active:scale-[0.99] disabled:opacity-50"
            >
              {loadingGoogle ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Cloud className="w-4 h-4 text-indigo-400 dark:text-indigo-600" />
              )}
              <span>{isEn ? 'Continue with Google (Gmail)' : 'Đăng nhập nhanh bằng Google (Gmail)'}</span>
            </button>

            {/* Divider */}
            <div className="relative flex items-center justify-center">
              <div className="border-t border-stone-200 dark:border-stone-800 w-full" />
              <span className="bg-white dark:bg-[#181b22] px-3 text-[11px] font-semibold uppercase tracking-wider text-stone-400 shrink-0">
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
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={loadingEmail || !isFirebaseConfigured}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50"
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

          {/* Guest Mode Option Card with Clear Warning */}
          <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200/90 dark:border-amber-900/50 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200/90 leading-relaxed">
                <strong>{isEn ? 'Guest Mode (Try without account):' : 'Chế độ Khách (Guest):'}</strong>{' '}
                {isEn
                  ? 'You can add words, view topics, and review immediately, but nothing will be saved (all data is wiped on exit/refresh) and time-based progress tracking is disabled.'
                  : 'Bạn vẫn thêm từ, phân loại chủ đề và ôn tập trực tiếp được, nhưng mọi dữ liệu sẽ KHÔNG được lưu (thoát hoặc tải lại trang sẽ xoá sạch) và bảng tiến trình theo thời gian sẽ bị khoá.'}
              </div>
            </div>

            <button
              type="button"
              onClick={onContinueAsGuest}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-amber-100/70 dark:bg-stone-900 dark:hover:bg-stone-800 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-bold transition-colors"
            >
              <span>{isEn ? 'Continue as Guest (No Save)' : 'Tiếp tục với chế độ Khách (Không lưu)'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
