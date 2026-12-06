import { Card, CardContent } from '@fixloop/ui';
import { PublicFooter, PublicHeader } from '@/components/public-chrome';

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <div className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 md:px-8">
        <Card>
          <CardContent className="prose prose-zinc max-w-none p-8">
            <h1>Privacy notice</h1>
            <p>
              FixLoop follows data minimization principles aligned with Indian data-protection
              standards (DPDPA engineering baseline). Sensitive verification documents and exact
              residential addresses are restricted and never published publicly.
            </p>
            <ul>
              <li>Aadhaar numbers and sensitive national IDs are not collected by default.</li>
              <li>Exact residential addresses remain masked until a booking is confirmed.</li>
              <li>
                Users may request structured data export or account deletion and anonymization.
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
      <PublicFooter />
    </div>
  );
}
