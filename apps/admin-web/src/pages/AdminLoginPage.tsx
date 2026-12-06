import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Droplets, Lock } from 'lucide-react';
import { ApiClientError } from '@tankerseva/api-client';
import { ADMIN_ROLES } from '@tankerseva/shared-constants';
import { adminApi } from '../services/api';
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
      setError(err instanceof ApiClientError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F4EF] px-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200/80 bg-white p-8 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#013328] to-[#024738] text-white shadow-sm shadow-[#013328]/20">
            <Droplets className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#100C0D]">
              TankerSeva Admin
            </h1>
            <p className="text-xs font-medium text-slate-500">
              Role-Based Administrative Control Tower
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Email or Mobile</label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="superadmin@tankerseva.com"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Password</label>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:border-brand-primary focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-[#013328] to-[#013328] py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#013328]/20 transition hover:from-[#013328] hover:to-[#024738] disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In to Control Tower'}
          </button>
        </form>
      </div>
    </div>
  );
}
