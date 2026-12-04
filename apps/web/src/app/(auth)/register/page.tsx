import Link from 'next/link';

export default function RegisterPage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h1 className="text-2xl font-bold text-slate-900">Create your FixLoop account</h1>
        <p className="mt-2 text-sm text-slate-600">
          Customer, Technician, and Provider Organization onboarding arrives in Phases 2–3.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block text-sm font-medium text-teal-700 hover:underline"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
