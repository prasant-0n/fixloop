import { Card, CardContent } from '@fixloop/ui';
import { PublicFooter, PublicHeader } from '@/components/public-chrome';

export default function GrievancePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <div className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 md:px-8">
        <Card>
          <CardContent className="prose prose-zinc max-w-none p-8">
            <h1>Grievance and support contact</h1>
            <p>
              Statutory grievance officer contact details and escalation SLAs will be published here
              prior to public launch. For active booking disputes or safety issues inside the local
              environment, raise a support ticket or booking dispute directly from your workspace.
            </p>
          </CardContent>
        </Card>
      </div>
      <PublicFooter />
    </div>
  );
}
