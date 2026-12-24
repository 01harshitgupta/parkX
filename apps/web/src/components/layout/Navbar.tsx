'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X, LayoutDashboard, ShieldCheck, LogOut, Compass, Building2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

export function ParkXLogo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 group">
      <span className={cn(
        'flex h-8 w-8 items-center justify-center rounded-lg font-display text-sm font-bold tracking-tight transition-transform group-hover:scale-105',
        light ? 'bg-blue-600 text-white shadow-glow' : 'bg-navy-900 text-white',
      )}>
        P<span className="text-cyan-400">·</span>
      </span>
      <span className={cn('font-display text-lg font-bold tracking-tight', light ? 'text-white' : 'text-navy-900')}>
        Park<span className="text-blue-600">X</span>
      </span>
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isAdmin, canManageLots, logout } = useAuth();
  const [open, setOpen] = useState(false);

  const navLinks = [
    { href: '/explore', label: 'Live Map', icon: Compass },
    { href: '/#cities', label: 'Cities', icon: Building2 },
    { href: '/#features', label: 'Platform', icon: null },
  ];

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200/80 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <ParkXLogo />
          <nav className="hidden items-center gap-1 md:flex">
            {navLinks.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    active ? 'bg-navy-900 text-white' : 'text-gray-600 hover:bg-gray-100 hover:text-navy-900',
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          {isAuthenticated && user ? (
            <>
              <Link href="/dashboard">
                <Button variant="ghost" size="sm">
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </Button>
              </Link>
              {canManageLots && (
                <Link href="/admin">
                  <Button variant="outline" size="sm" className="border-blue-200 bg-blue-50/60 text-blue-700 hover:bg-blue-100">
                    <ShieldCheck className="h-4 w-4" />
                    {isAdmin ? 'Admin' : 'Owner Portal'}
                  </Button>
                </Link>
              )}
              <span className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white" title={`${user.name} (${user.role})`}>
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <Button variant="ghost" size="icon" onClick={handleLogout} title="Sign out">
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">Sign in</Button>
              </Link>
              <Link href="/register">
                <Button variant="navy" size="sm">Get Started</Button>
              </Link>
            </>
          )}
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-navy-700 hover:bg-gray-100 md:hidden"
          aria-label="Toggle menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-gray-200 bg-white px-4 py-4 md:hidden space-y-1">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-navy-800 hover:bg-gray-100">
              {link.label}
            </Link>
          ))}
          <hr className="my-2 border-gray-200" />
          {isAuthenticated ? (
            <>
              <Link href="/dashboard" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-navy-800 hover:bg-gray-100">Dashboard</Link>
              {canManageLots && (
                <Link href="/admin" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50">
                  {isAdmin ? 'Admin Console' : 'Owner Portal'}
                </Link>
              )}
              <button onClick={() => { setOpen(false); void handleLogout(); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50">
                Sign out
              </button>
            </>
          ) : (
            <div className="flex gap-2 pt-2">
              <Link href="/login" onClick={() => setOpen(false)} className="flex-1"><Button variant="outline" className="w-full">Sign in</Button></Link>
              <Link href="/register" onClick={() => setOpen(false)} className="flex-1"><Button variant="navy" className="w-full">Get Started</Button></Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
