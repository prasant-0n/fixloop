'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  TechDocumentType,
  TechnicianDocumentDto,
  TechnicianProfileDto,
} from '@fixloop/contracts';
import { Download, FileCheck2, Upload } from 'lucide-react';
import { Alert, Button, Input, Label, Skeleton, StatusDot } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

const DOC_SLOTS: ReadonlyArray<{ type: TechDocumentType; title: string; hint: string }> = [
  {
    type: 'GOVT_ID',
    title: 'Government Photo ID (Aadhaar / Voter ID)',
    hint: 'PDF, PNG, JPEG, or WebP (masked or watermarked copy)',
  },
  {
    type: 'TRADE_CERT',
    title: 'Trade / Skill Certificate',
    hint: 'ITI / HVAC / Electrical registration certificate',
  },
  {
    type: 'BANK_PROOF',
    title: 'Cancelled Cheque / Bank Passbook',
    hint: 'IFSC & beneficiary name for settlement payouts',
  },
];

export default function TechnicianVerificationPage() {
  const [profile, setProfile] = useState<TechnicianProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<TechDocumentType | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [headline, setHeadline] = useState('');
  const [primaryCity, setPrimaryCity] = useState('Bengaluru');
  const [pan, setPan] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<TechnicianProfileDto>('/technicians/me');
      setProfile(data);
      setDisplayName(data.displayName);
      setHeadline(data.headline ?? '');
      setPrimaryCity(data.primaryCity);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load KYC dossier');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const saveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await apiRequest<TechnicianProfileDto>('/technicians/me', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          headline: headline.trim() || null,
          primaryCity: primaryCity.trim(),
          ...(pan.trim() ? { pan: pan.trim().toUpperCase() } : {}),
        }),
      });
      setProfile(updated);
      setPan('');
      toast.success('Technician KYC identity details updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save identity details');
    } finally {
      setSavingProfile(false);
    }
  };

  const uploadDoc = async (docType: TechDocumentType, file: File | undefined) => {
    if (!file) return;
    setUploadingSlot(docType);
    try {
      const formData = new FormData();
      formData.append('documentType', docType);
      formData.append('file', file);

      await apiRequest<TechnicianDocumentDto>('/technicians/me/documents', {
        method: 'POST',
        body: formData,
      });
      await loadProfile();
      toast.success('Document uploaded and validated cleanly');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Document upload rejected');
    } finally {
      setUploadingSlot(null);
    }
  };

  const kycTone =
    profile?.kycStatus === 'APPROVED'
      ? 'positive'
      : profile?.kycStatus === 'REJECTED' || profile?.kycStatus === 'RESUBMIT_REQUIRED'
        ? 'danger'
        : 'warning';

  return (
    <WorkspaceShell
      title="Verification & KYC compliance"
      subtitle="Identity documents, trade certificates, and admin review workflow"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      headerMeta={
        profile ? (
          <StatusDot tone={kycTone}>
            {profile.code} · {profile.kycStatus}
          </StatusDot>
        ) : null
      }
    >
      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          <Skeleton className="h-28 w-full rounded-[12px]" />
          <Skeleton className="h-44 w-full rounded-[12px]" />
        </div>
      ) : profile ? (
        <div className="space-y-6">
          {profile.kycStatus === 'APPROVED' ? (
            <Alert tone="positive">
              KYC verified ({profile.code}). Dispatch matching and active trade leads are unlocked.
            </Alert>
          ) : profile.kycStatus === 'RESUBMIT_REQUIRED' || profile.kycStatus === 'REJECTED' ? (
            <Alert tone="warning">
              <div className="space-y-1 text-xs">
                <div className="font-medium">
                  Admin review: {profile.kycStatus}
                  {profile.kycReasonCode ? ` (${profile.kycReasonCode})` : ''}
                </div>
                {profile.kycReviewNotes && <p>{profile.kycReviewNotes}</p>}
              </div>
            </Alert>
          ) : (
            <Alert tone="neutral">
              Upload government photo ID and trade certificate below. Private files are stored
              outside webroot and inspected via magic-byte verification.
            </Alert>
          )}

          <form
            onSubmit={(e) => void saveIdentity(e)}
            className="grid gap-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:grid-cols-4"
          >
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="tech-name">Display / legal name</Label>
              <Input
                id="tech-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tech-city">Operating city</Label>
              <Input
                id="tech-city"
                value={primaryCity}
                onChange={(e) => setPrimaryCity(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tech-pan">
                PAN {profile.panMasked ? `(${profile.panMasked})` : ''}
              </Label>
              <Input
                id="tech-pan"
                maxLength={10}
                value={pan}
                onChange={(e) => setPan(e.target.value.toUpperCase())}
                placeholder="BNBPK4401R"
                className="font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="tech-headline">Trade headline</Label>
              <Input
                id="tech-headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Senior Split & Inverter AC Specialist"
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" size="sm" className="w-full" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save profile'}
              </Button>
            </div>
          </form>

          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {DOC_SLOTS.map((slot) => {
              const doc = profile.documents.find((d) => d.documentType === slot.type);
              const uploading = uploadingSlot === slot.type;
              return (
                <div
                  key={slot.type}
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
                          {slot.title}
                        </span>
                        {doc ? (
                          <StatusDot
                            tone={
                              doc.status === 'APPROVED'
                                ? 'positive'
                                : doc.status === 'RESUBMIT_REQUIRED' || doc.status === 'REJECTED'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {doc.status}
                          </StatusDot>
                        ) : (
                          <StatusDot tone="neutral">Not uploaded</StatusDot>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                        {doc
                          ? `${doc.originalFilename} · ${(doc.byteSize / 1024).toFixed(1)} KB${doc.reviewerNote ? ` · ${doc.reviewerNote}` : ''}`
                          : slot.hint}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {doc && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Download ${doc.originalFilename}`}
                        onClick={() =>
                          void downloadProtectedFile(doc.downloadPath, doc.originalFilename).catch(
                            () => toast.error('Unable to download file'),
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </Button>
                    )}

                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]">
                      <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>
                        {uploading ? 'Uploading...' : doc ? 'Replace file' : 'Upload file'}
                      </span>
                      <input
                        type="file"
                        className="sr-only"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        disabled={uploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          void uploadDoc(slot.type, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </WorkspaceShell>
  );
}
