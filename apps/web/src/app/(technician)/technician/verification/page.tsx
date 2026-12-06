'use client';

import { useState } from 'react';
import { FileCheck2, Upload } from 'lucide-react';
import { Alert, Button, StatusDot } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

export default function TechnicianVerificationPage() {
  const [kycMode, setKycMode] = useState<'approved' | 'resubmit'>('resubmit');
  const [docs, setDocs] = useState([
    {
      id: 'aadhaar',
      name: 'Government Photo ID (Aadhaar / Voter ID)',
      fileName: 'karthik_id_front_back.pdf',
      status: 'APPROVED' as const,
      note: 'Verified match against account holder name.',
    },
    {
      id: 'trade',
      name: 'HVAC / Electrical Trade Certificate',
      fileName: 'hvac_skill_cert_scan.jpg',
      status: 'RESUBMIT_REQUIRED' as const,
      note: 'Corner stamp and certificate issue number clipped in previous scan.',
    },
    {
      id: 'bank',
      name: 'Cancelled Cheque / Bank Passbook',
      fileName: 'hdfc_cancelled_cheque.png',
      status: 'APPROVED' as const,
      note: 'IFSC & beneficiary name verified.',
    },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const reuploadDoc = (id: string) => {
    setDocs((prev) =>
      prev.map((doc) =>
        doc.id === id
          ? {
              ...doc,
              fileName: `reuploaded_${doc.id}_highres.pdf`,
              status: 'APPROVED' as const,
              note: 'Replacement staged for verification review.',
            }
          : doc,
      ),
    );
    toast.success('Replacement document staged');
  };

  return (
    <WorkspaceShell
      title="Verification & KYC compliance"
      subtitle="Identity documents, trade certificates, and admin resubmission workflow"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      headerMeta={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setKycMode((prev) => (prev === 'resubmit' ? 'approved' : 'resubmit'))}
          >
            Preview: {kycMode === 'resubmit' ? 'Resubmission state' : 'Approved state'}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {kycMode === 'resubmit' ? (
          <Alert tone="warning">
            <div className="space-y-1 text-xs">
              <div className="font-medium">
                Admin review requested resubmission (APP-894 · Reason: TRADE_CERT_UNREADABLE)
              </div>
              <p>
                “Corner stamp and certificate registration number on HVAC trade certificate were
                cropped. Upload full-frame document to unlock AC &amp; HVAC quoting.”
              </p>
            </div>
          </Alert>
        ) : (
          <Alert tone="positive">
            <div className="flex items-center justify-between text-xs">
              <span>KYC verified (`TECH-318`). All active trade leads unlocked.</span>
              <StatusDot tone="positive">Approved</StatusDot>
            </div>
          </Alert>
        )}

        <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {docs.map((doc) => {
            const needsFix = kycMode === 'resubmit' && doc.status === 'RESUBMIT_REQUIRED';
            return (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-start gap-3">
                  <FileCheck2
                    className="mt-0.5 h-4 w-4 text-[var(--text-muted)]"
                    strokeWidth={1.5}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        {doc.name}
                      </span>
                      <StatusDot tone={needsFix ? 'danger' : 'positive'}>
                        {needsFix ? 'Resubmission required' : 'Verified'}
                      </StatusDot>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                      {doc.fileName} · {doc.note}
                    </p>
                  </div>
                </div>

                {needsFix && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => reuploadDoc(doc.id)}
                  >
                    <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Upload replacement
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        {kycMode === 'resubmit' && (
          <div className="flex justify-end">
            <Button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                await new Promise((r) => setTimeout(r, 500));
                setSubmitting(false);
                setKycMode('approved');
                toast.success('KYC resubmitted to Admin queue');
              }}
            >
              {submitting ? 'Submitting KYC package...' : 'Submit verification package'}
            </Button>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
