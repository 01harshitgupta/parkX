'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, VEHICLE_TYPES } from '@parkx/shared';
import type { z } from 'zod';
import { useAuth } from '@/hooks/useAuth';
import { ParkXLogo } from '@/components/layout/Navbar';
import { Button, Card, Input, Label, Select } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api';

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { register: registerAccount } = useAuth();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { vehicleType: 'SEDAN' },
  });

  const onSubmit = async (values: RegisterForm) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await registerAccount(values);
      toast('Account created! Welcome to ParkX.', 'success');
      router.push('/explore');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to register');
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
        <h1 className="text-2xl font-extrabold text-navy-900">Create your account</h1>
        <p className="mt-1.5 text-sm text-slate-500">Reserve smart parking in seconds across Jaipur.</p>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <Label htmlFor="name">Full name</Label>
            <Input id="name" placeholder="Priya Verma" className="mt-1" {...register('name')} />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
          </div>
          <div>
            <Label htmlFor="email">Email address</Label>
            <Input id="email" type="email" placeholder="you@example.com" className="mt-1" {...register('email')} />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" placeholder="Min 8 chars, upper, lower & number" className="mt-1" {...register('password')} />
            {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="vehiclePlate">Vehicle plate (optional)</Label>
              <Input id="vehiclePlate" placeholder="RJ14 AB 1234" className="mt-1 uppercase" {...register('vehiclePlate')} />
            </div>
            <div>
              <Label htmlFor="vehicleType">Vehicle type</Label>
              <Select id="vehicleType" className="mt-1" {...register('vehicleType')}>
                {VEHICLE_TYPES.map((vt) => (
                  <option key={vt} value={vt}>{vt}</option>
                ))}
              </Select>
            </div>
          </div>
          <Button type="submit" className="w-full" size="lg" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-emerald-600 hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
