import Link from 'next/link';
import { ParkXLogo } from './Navbar';

export function Footer() {
  return (
    <footer className="border-t border-navy-800 bg-navy-900 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <ParkXLogo light />
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              Smart parking discovery and reservations across Jaipur, Gurugram, Hyderabad, Bengaluru, Pune, and Chandigarh.
              Built with open-source tech — demo inventory and sandbox checkout.
            </p>
            <p className="mt-3 text-xs font-medium text-slate-500">
              124 simulated parking facilities · 6 Indian cities
            </p>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Platform</h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/explore" className="hover:text-emerald-400 transition-colors">Explore Parking</Link></li>
              <li><Link href="/dashboard" className="hover:text-emerald-400 transition-colors">Driver Dashboard</Link></li>
              <li><Link href="/admin" className="hover:text-emerald-400 transition-colors">Admin Analytics</Link></li>
              <li><Link href="/admin/lots" className="hover:text-emerald-400 transition-colors">Manage Lots</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Account</h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/login" className="hover:text-emerald-400 transition-colors">Sign In</Link></li>
              <li><Link href="/register" className="hover:text-emerald-400 transition-colors">Create Account</Link></li>
              <li><Link href="/forgot-password" className="hover:text-emerald-400 transition-colors">Reset Password</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-navy-800 pt-8 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} ParkX. Built as a full-stack smart parking SaaS demo.</p>
          <p>OpenStreetMap / Leaflet · PostgreSQL + PostGIS · Redis · Socket.IO</p>
        </div>
      </div>
    </footer>
  );
}
