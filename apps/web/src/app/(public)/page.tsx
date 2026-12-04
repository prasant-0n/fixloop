import Link from 'next/link';
import { ShieldCheck, FileText, CalendarCheck, Wrench } from 'lucide-react';

const PILOT_CATEGORIES = [
  {
    name: 'Home Electrical',
    summary: 'Switchboards, wiring diagnostics, inverter setup, and fan/lighting installation.',
  },
  {
    name: 'Plumbing',
    summary: 'Leak repairs, pipe fittings, tap/valve replacement, and drainage troubleshooting.',
  },
  {
    name: 'AC & HVAC Repair',
    summary:
      'Split/window AC servicing, gas leak inspection, compressor checks, and cooling issues.',
  },
  {
    name: 'Home Appliance Repair',
    summary: 'Washing machines, refrigerators, microwaves, and water purifier repairs.',
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-10">
      <header className="flex items-center justify-between border-b border-slate-200 pb-6">
        <Link href="/" className="text-xl font-bold tracking-tight text-slate-900">
          FixLoop
        </Link>
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-6 text-sm font-medium"
        >
          <Link href="/privacy" className="text-slate-600 hover:text-slate-900">
            Privacy
          </Link>
          <Link href="/terms" className="text-slate-600 hover:text-slate-900">
            Terms
          </Link>
          <Link
            href="/login"
            className="rounded-md bg-teal-700 px-4 py-2 text-white hover:bg-teal-800"
          >
            Sign in
          </Link>
        </nav>
      </header>

      <section className="py-14">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">
          Verified Local Repair Operations
        </p>
        <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-slate-900">
          Transparent estimates, verified technicians, and auditable repair bookings.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">
          Describe your repair issue, compare itemized INR quotations from verified independent
          technicians or local service businesses, and track every step from booking to completion.
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/register"
            className="rounded-md bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Request a Repair
          </Link>
          <Link
            href="/register?role=technician"
            className="rounded-md border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Join as a Technician or Provider
          </Link>
        </div>
      </section>

      <section aria-labelledby="categories-heading" className="py-8">
        <h2 id="categories-heading" className="text-2xl font-semibold text-slate-900">
          Pilot Service Categories
        </h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PILOT_CATEGORIES.map((category) => (
            <article
              key={category.name}
              className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs"
            >
              <Wrench className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-slate-900">{category.name}</h3>
              <p className="mt-2 text-sm text-slate-600">{category.summary}</p>
            </article>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="trust-heading"
        className="mt-10 grid gap-6 border-t border-slate-200 py-10 md:grid-cols-3"
      >
        <div>
          <ShieldCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h3 className="mt-2 font-semibold text-slate-900">Controlled Address Disclosure</h3>
          <p className="mt-1 text-sm text-slate-600">
            Exact residential street addresses stay masked during discovery and open only after
            booking confirmation.
          </p>
        </div>
        <div>
          <FileText className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h3 className="mt-2 font-semibold text-slate-900">Immutable Quotations</h3>
          <p className="mt-1 text-sm text-slate-600">
            Accepted estimates snapshot price, scope, and warranty terms; additional work requires
            explicit customer approval.
          </p>
        </div>
        <div>
          <CalendarCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h3 className="mt-2 font-semibold text-slate-900">Conflict-Safe Scheduling</h3>
          <p className="mt-1 text-sm text-slate-600">
            Database-level exclusion constraints prevent overlapping technician assignments and
            double bookings.
          </p>
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-200 pt-6 text-sm text-slate-500">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span>FixLoop Marketplace Platform — Local-First Baseline</span>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-slate-800">
              Privacy Notice
            </Link>
            <Link href="/terms" className="hover:text-slate-800">
              Terms & Non-Emergency Disclaimer
            </Link>
            <Link href="/grievance" className="hover:text-slate-800">
              Grievance Contact
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
