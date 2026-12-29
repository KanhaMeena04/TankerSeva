import { useMutation } from '@tanstack/react-query';
import { Lock, Phone } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/dashboard';
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [mode, setMode] = useState<'OTP' | 'PASSWORD'>('OTP');
  const [mobile, setMobile] = useState('+919876543210');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const requestOtpMutation = useMutation({
    mutationFn: () => api.auth.requestOtp({ mobile, purpose: 'LOGIN', role: 'CUSTOMER' }),
    onSuccess: (res) => {
      setOtpSent(true);
      setError('');
      if (res.data.devOtp) setDevOtpHint(res.data.devOtp);
    },
    onError: (err: Error) => setError(err.message),
  });

  const verifyOtpMutation = useMutation({
    mutationFn: () =>
      api.auth.verifyOtp({
        mobile,
        otp,
        role: 'CUSTOMER',
        name: name.trim() || undefined,
      }),
    onSuccess: (res) => {
      setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);
      navigate(redirect);
    },
    onError: (err: Error) => setError(err.message),
  });

  const passwordLoginMutation = useMutation({
    mutationFn: () => api.auth.passwordLogin({ identifier: mobile, password }),
    onSuccess: (res) => {
      setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);
      navigate(redirect);
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="relative flex min-h-[calc(100vh-140px)] items-center justify-center overflow-hidden bg-[#F6E9C8] px-4 py-16">
      {/* Full-page Muted Looping Background Video */}
      <video
        src="/gemini_generated_video_75efb7d5.mp4"
        autoPlay
        muted
        loop
        playsInline
        className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover blur-[1.5px]"
      />
      <div className="pointer-events-none absolute inset-0 bg-[#F6E9C8]/60" />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7]/95 via-[#FDF5DC]/95 to-[#F7E8BE]/95 p-8 shadow-lg backdrop-blur-sm">
        <h1 className="text-2xl font-bold text-[#0F2752]">Customer Login / Sign Up</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access instant bookings, live GPS tracking & payment receipts.
        </p>

        <div className="mt-6 flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('OTP')}
            className={`flex-1 rounded-lg py-2 ${mode === 'OTP' ? 'bg-white text-[#0F2752] shadow-sm' : 'text-slate-600'}`}
          >
            Mobile OTP
          </button>
          <button
            type="button"
            onClick={() => setMode('PASSWORD')}
            className={`flex-1 rounded-lg py-2 ${mode === 'PASSWORD' ? 'bg-white text-[#0F2752] shadow-sm' : 'text-slate-600'}`}
          >
            Password Login
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</div>
        )}

        <div className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">Mobile Number / Email</label>
            <div className="relative mt-1">
              <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          {mode === 'OTP' ? (
            <>
              {!otpSent ? (
                <button
                  type="button"
                  onClick={() => requestOtpMutation.mutate()}
                  disabled={requestOtpMutation.isPending}
                  className="w-full rounded-xl bg-[#0F2752] py-3 text-sm font-bold text-white hover:bg-[#024738]"
                >
                  {requestOtpMutation.isPending ? 'Sending OTP...' : 'Send OTP'}
                </button>
              ) : (
                <>
                  {devOtpHint && (
                    <div className="rounded-lg bg-[#E5D2A4]/60 p-2.5 text-xs text-[#0F2752]">
                      Development OTP: <span className="font-bold">{devOtpHint}</span>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Name (new users)</label>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">6-Digit OTP</label>
                    <input
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="Enter OTP"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tracking-widest"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => verifyOtpMutation.mutate()}
                    disabled={verifyOtpMutation.isPending}
                    className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700"
                  >
                    {verifyOtpMutation.isPending ? 'Verifying...' : 'Verify & Continue'}
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600">Password</label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => passwordLoginMutation.mutate()}
                disabled={passwordLoginMutation.isPending}
                className="w-full rounded-xl bg-[#0F2752] py-3 text-sm font-bold text-white hover:bg-[#024738]"
              >
                {passwordLoginMutation.isPending ? 'Signing in...' : 'Sign In'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
