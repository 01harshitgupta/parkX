'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@parkx/shared';
import type { z } from 'zod';
import { useAuth } from '@/hooks/useAuth';
import { ParkXLogo } from '@/components/layout/Navbar';
import { Button, Card, Input, Label } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api';

type LoginForm = z.infer<typeof loginSchema>;

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = params.get('next') ?? '';
  const { login } = useAuth();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginForm) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const user = await login(values.email, values.password);
      toast(`Welcome back, ${user.name}!`, 'success');
      if (nextPath && nextPath.startsWith('/')) {
        router.push(nextPath);
      } else {
        router.push(user.role === 'ADMIN' || user.role === 'OWNER' ? '/admin' : '/dashboard');
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="mb-8">
        <ParkXLogo />
      </div>
      <Card className="w-full max-w-md p-8">
        <h1 className="text-2xl font-extrabold text-navy-900">Sign in to ParkX</h1>
        <p className="mt-1.5 text-sm text-slate-500">Access your reservations, QR passes, and smart preferences.</p>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <Label htmlFor="email">Email address</Label>
            <Input id="email" type="email" placeholder="you@example.com" className="mt-1" {...register('email')} />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
          </div>
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link href="/forgot-password" className="text-xs font-semibold text-emerald-600 hover:underline">
                Forgot password?
              </Link>
            </div>
            <Input id="password" type="password" placeholder="••••••••" className="mt-1" {...register('password')} />
            {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
          </div>
          <Button type="submit" className="w-full" size="lg" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <div className="mt-6 rounded-xl bg-gray-50 p-3.5 text-xs text-gray-600 border border-gray-200">
          <div className="font-semibold text-navy-800">Seeded demo accounts (click to fill):</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setValue('email', 'demo@parkx.in');
                setValue('password', 'Demo@1234');
              }}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 font-medium hover:border-blue-400"
            >
              Driver Demo
            </button>
            <button
              type="button"
              onClick={() => {
                setValue('email', 'owner@parkx.in');
                setValue('password', 'Owner@1234');
              }}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 font-medium hover:border-blue-400"
            >
              Lot Owner Demo
            </button>
            <button
              type="button"
              onClick={() => {
                setValue('email', 'admin@parkx.in');
                setValue('password', 'Admin@1234');
              }}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 font-medium hover:border-blue-400"
            >
              Admin Demo
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-slate-500">
          New to ParkX?{' '}
          <Link href="/register" className="font-semibold text-emerald-600 hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
