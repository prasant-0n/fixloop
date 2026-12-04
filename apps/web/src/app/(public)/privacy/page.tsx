export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Privacy Notice (Engineering Baseline)</h1>
      <p className="mt-4 text-slate-600">
        FixLoop follows data minimization principles aligned with Indian data-protection standards
        (DPDPA baseline). Sensitive verification documents and exact residential addresses are
        restricted and never published publicly.
      </p>
      <ul className="mt-6 list-disc space-y-2 pl-6 text-slate-700">
        <li>Aadhaar numbers and sensitive national IDs are not collected by default.</li>
        <li>Exact residential addresses remain masked until a booking is confirmed.</li>
        <li>Users may request structured data export or account deletion/anonymization.</li>
      </ul>
    </div>
  );
}
