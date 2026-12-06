import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button, EmptyState } from '@fixloop/ui';
import { PublicFooter, PublicHeader } from '@/components/public-chrome';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <div className="mx-auto flex w-full max-w-xl flex-1 items-center px-6 py-16">
        <EmptyState
          className="w-full"
          icon={FileQuestion}
          title="Page not found"
          description="The route or reference ID you requested is unavailable or moved."
          action={
            <>
              <Button asChild size="sm">
                <Link href="/">Return home</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/login">Sign in</Link>
              </Button>
            </>
          }
        />
      </div>
      <PublicFooter />
    </div>
  );
}
