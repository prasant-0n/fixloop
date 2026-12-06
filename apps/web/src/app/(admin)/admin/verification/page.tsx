'use client';

import { useState } from 'react';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusDot,
  Textarea,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

interface KycApplicant {
  id: string;
  code: string;
  entityName: string;
  applicantType: 'Provider organization' | 'Independent technician';
  cityPins: string;
  gstOrId: string;
  pan: string;
  submittedIst: string;
  state: 'PENDING' | 'APPROVED' | 'RESUBMIT_REQUIRED' | 'REJECTED';
  docs: ReadonlyArray<{ label: string; file: string }>;
}

const INITIAL_QUEUE: KycApplicant[] = [
  {
    id: 'app-902',
    code: 'APP-902',
    entityName: 'Deccan Electricals LLP',
    applicantType: 'Provider organization',
    cityPins: 'Bengaluru · 560034, 560038',
    gstOrId: '29AABCD4812E1Z5',
    pan: 'AABPD9182K',
    submittedIst: '09:42 IST',
    state: 'PENDING',
    docs: [
      { label: 'GST Registration Certificate', file: 'deccan_gst_2026.pdf' },
      { label: 'Cancelled Cheque', file: 'deccan_hdfc_cheque.png' },
      { label: '4 Technician ID Proofs', file: 'deccan_tech_bundle.pdf' },
      { label: 'Trade Liability Policy', file: 'deccan_insurance.pdf' },
    ],
  },
  {
    id: 'app-905',
    code: 'APP-905',
    entityName: 'Ravi K. Plumbing',
    applicantType: 'Independent technician',
    cityPins: 'Pune · 411001',
    gstOrId: 'AADHAAR-VERIFIED-7712',
    pan: 'AGFPK2219M',
    submittedIst: '10:15 IST',
    state: 'PENDING',
    docs: [
      { label: 'Government Photo ID', file: 'ravi_aadhaar_masked.pdf' },
      { label: 'ITI Plumbing Certificate', file: 'ravi_iti_cert.jpg' },
    ],
  },
  {
    id: 'app-894',
    code: 'APP-894',
    entityName: 'Karthik R. (HVAC Cert Re-upload)',
    applicantType: 'Independent technician',
    cityPins: 'Bengaluru · 560034',
    gstOrId: 'TECH-318',
    pan: 'BNBPK4401R',
    submittedIst: 'Yesterday 18:10 IST',
    state: 'RESUBMIT_REQUIRED',
    docs: [{ label: 'HVAC Skill Certificate', file: 'reuploaded_trade_highres.pdf' }],
  },
];

export default function AdminVerificationQueuePage() {
  const [queue, setQueue] = useState(INITIAL_QUEUE);
  const [selectedId, setSelectedId] = useState(INITIAL_QUEUE[0]!.id);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [decisionOpen, setDecisionOpen] = useState<
    null | 'APPROVED' | 'RESUBMIT_REQUIRED' | 'REJECTED'
  >(null);
  const [reasonCode, setReasonCode] = useState('TRADE_CERT_UNREADABLE');
  const [auditNote, setAuditNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selected = queue.find((item) => item.id === selectedId) ?? queue[0]!;
  const allDocsChecked = selected.docs.every((_, idx) => checks[`${selected.id}-${idx}`]);

  const submitDecision = async () => {
    if (!decisionOpen) return;
    setSubmitting(true);
    await new Promise((r) => setTimeout(r, 550));
    setSubmitting(false);

    setQueue((prev) =>
      prev.map((row) => (row.id === selected.id ? { ...row, state: decisionOpen } : row)),
    );
    toast.success(`KYC decision recorded (${decisionOpen}) with audit log`);
    setDecisionOpen(null);
    setAuditNote('');
  };

  return (
    <WorkspaceShell
      title="KYC verification queue"
      subtitle="Split-pane applicant inspection and mandatory-reason approval workflow"
      requiredRoles={['ADMIN', 'SUPER_ADMIN']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Queue */}
        <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:col-span-5">
          {queue.map((item) => {
            const active = item.id === selected.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`flex w-full items-start justify-between gap-3 px-4 py-4 text-left transition-colors ${
                  active ? 'bg-[var(--accent-subtle)]/70' : 'hover:bg-[var(--bg-subtle)]/40'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="font-medium text-[var(--text-primary)]">{item.code}</span>
                    <span className="text-[var(--text-muted)]">{item.submittedIst}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                    {item.entityName}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {item.applicantType} · {item.cityPins}
                  </p>
                </div>
                <StatusDot
                  tone={
                    item.state === 'APPROVED'
                      ? 'positive'
                      : item.state === 'REJECTED'
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {item.state === 'APPROVED'
                    ? 'Approved'
                    : item.state === 'REJECTED'
                      ? 'Rejected'
                      : item.state === 'RESUBMIT_REQUIRED'
                        ? 'Resubmit'
                        : 'Pending'}
                </StatusDot>
              </button>
            );
          })}
        </div>

        {/* Right Inspection Panel */}
        <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {selected.code} · {selected.applicantType}
              </span>
              <h2 className="mt-1 text-lg font-medium text-[var(--text-primary)]">
                {selected.entityName}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">{selected.cityPins}</p>
            </div>
            <StatusDot
              tone={
                selected.state === 'APPROVED'
                  ? 'positive'
                  : selected.state === 'REJECTED'
                    ? 'danger'
                    : 'warning'
              }
            >
              {selected.state}
            </StatusDot>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <p className="text-[11px] text-[var(--text-muted)]">GSTIN / Entity Ref</p>
              <p className="mt-1 font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                {selected.gstOrId}
              </p>
            </div>
            <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <p className="text-[11px] text-[var(--text-muted)]">Owner PAN</p>
              <p className="mt-1 font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                {selected.pan}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <h3 className="text-xs font-medium text-[var(--text-primary)]">
              Document verification checklist (confirm all before approval)
            </h3>
            <div className="mt-2.5 divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)]">
              {selected.docs.map((doc, idx) => {
                const key = `${selected.id}-${idx}`;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <Checkbox
                        id={key}
                        checked={checks[key] === true}
                        onCheckedChange={(val) =>
                          setChecks((prev) => ({ ...prev, [key]: val === true }))
                        }
                      />
                      <Label htmlFor={key} className="text-xs font-medium">
                        {doc.label}
                      </Label>
                    </div>
                    <span className="font-mono text-[var(--text-muted)]">{doc.file}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-[var(--border-hairline)] pt-5">
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setDecisionOpen('REJECTED')}
            >
              Reject application
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDecisionOpen('RESUBMIT_REQUIRED')}
            >
              Request resubmission
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!allDocsChecked}
              onClick={() => setDecisionOpen('APPROVED')}
            >
              Approve verification
            </Button>
          </div>
        </div>
      </div>

      {/* Mandatory Reason KYC Decision Modal */}
      <Dialog open={decisionOpen !== null} onOpenChange={(o) => !o && setDecisionOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm KYC decision: {decisionOpen}</DialogTitle>
            <DialogDescription>
              Every KYC status transition requires an audit reason and logs an immutable admin
              record.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            {decisionOpen !== 'APPROVED' && (
              <div className="space-y-1.5">
                <Label>Structured reason code</Label>
                <Select value={reasonCode} onValueChange={setReasonCode}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRADE_CERT_UNREADABLE">TRADE_CERT_UNREADABLE</SelectItem>
                    <SelectItem value="GSTIN_MISMATCH">GSTIN_MISMATCH</SelectItem>
                    <SelectItem value="BANK_PROOF_INCOMPLETE">BANK_PROOF_INCOMPLETE</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="kyc-audit-note">Mandatory reviewer note (min 10 chars)</Label>
              <Textarea
                id="kyc-audit-note"
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                placeholder="State document checks or corrective instructions for applicant..."
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setDecisionOpen(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={decisionOpen === 'REJECTED' ? 'danger' : 'primary'}
                disabled={submitting || auditNote.trim().length < 10}
                onClick={() => void submitDecision()}
              >
                {submitting ? 'Writing audit entry...' : 'Confirm decision'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
