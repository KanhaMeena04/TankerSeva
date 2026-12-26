import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Truck } from 'lucide-react';
import { ApiClientError } from '@tankerseva/api-client';
import { ADMIN_ROLES } from '@tankerseva/shared-constants';
import { adminApi, API_BASE_URL } from '../services/api';
import { useAdminAuthStore } from '../store/authStore';

export function AdminLoginPage() {
  const { setSession } = useAdminAuthStore();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await adminApi.auth.passwordLogin({ identifier: identifier.trim(), password });
      if (!ADMIN_ROLES.includes(res.data.user.role)) {
        setError('This portal is restricted to authorized Admin roles.');
        return;
      }
      setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);
      navigate('/');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof TypeError
            ? `Cannot reach the API at ${API_BASE_URL}. Start the backend and try again.`
            : 'Login failed'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F8F6] px-4">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-[#DCE6E2] bg-white p-8 shadow-xl shadow-[#02261C]/5">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#02261C] text-white shadow-md">
            <Truck className="h-7 w-7 text-[#34D399]" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[#0F172A]">
            TankerSeva Admin Portal
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            Role-Based Administrative Control Tower
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700">Email or Mobile</label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="superadmin@tankerseva.in"
              className="mt-1.5 w-full rounded-xl border border-[#DCE6E2] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">Password</label>
            <div className="relative mt-1.5">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#DCE6E2] py-2.5 pl-10 pr-3.5 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#064E3B] py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#053E2F] disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In to Admin Portal'}
          </button>
        </form>
      </div>
    </div>
  );
}
