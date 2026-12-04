import Link from 'next/link';

export default function LoginPage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to FixLoop</h1>
        <p className="mt-2 text-sm text-slate-600">
          Authentication endpoints and session flows will be wired in Phase 2 (IAM & RBAC).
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
