'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { Button, EmptyState } from '@fixloop/ui';
import { AuthSplitLayout } from '@/components/auth-split-layout';
import { getHomePathForRoles, useAuthStore } from '@/stores/auth-store';

export default function UnauthorizedPage() {
  const user = useAuthStore((s) => s.user);
  const homePath = user ? getHomePathForRoles(user.roles) : '/login';

  return (
    <AuthSplitLayout
      title="Access restricted"
      subtitle="Role-based access controls enforce strict separation across workspaces."
    >
      <EmptyState
        icon={ShieldAlert}
        title="403 · Insufficient workspace role"
        description={
          user
            ? `Signed in as ${user.email} (${user.roles.join(', ')}). This surface requires a different FixLoop role.`
            : 'Please sign in with an authorized FixLoop account to access this workspace.'
        }
        action={
          <>
            <Button asChild size="sm">
              <Link href={homePath}>{user ? 'Return to my workspace' : 'Sign in'}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/">Marketplace home</Link>
            </Button>
          </>
        }
      />
    </AuthSplitLayout>
  );
}
