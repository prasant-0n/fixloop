import { Card, CardContent } from '@fixloop/ui';
import { PublicFooter, PublicHeader } from '@/components/public-chrome';

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <div className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 md:px-8">
        <Card>
          <CardContent className="prose prose-zinc max-w-none p-8">
            <h1>Terms and non-emergency disclaimer</h1>
            <p>
              FixLoop connects customers with independent technicians and local service provider
              organizations. FixLoop is not an emergency-response provider; for gas leaks, active
              electrical fires, or life-safety hazards, contact local emergency services
              immediately.
            </p>
            <p>
              Initial MVP releases do not process online payments or hold funds in escrow. Document
              verification reviews evaluate submitted business or skill evidence and do not
              constitute a government background clearance.
            </p>
          </CardContent>
        </Card>
      </div>
      <PublicFooter />
    </div>
  );
}
