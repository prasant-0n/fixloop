'use client';

import { useCallback, useEffect, useState } from 'react';
import type { OrgDocumentType, OrganizationDocumentDto, OrganizationDto } from '@fixloop/contracts';
import { Building2, Download, FileCheck2, Upload } from 'lucide-react';
import {
  Alert,
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonSplitPane,
  StatusDot,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

const DOC_LABELS: Record<OrgDocumentType, string> = {
  GST_CERTIFICATE: 'GST Registration Certificate',
  TRADE_LICENSE: 'Shop & Establishment License',
  CANCELLED_CHEQUE: 'Cancelled Business Cheque',
  INSURANCE_POLICY: 'Trade Liability Policy',
};

export default function ProviderOnboardingPage() {
  const [org, setOrg] = useState<OrganizationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [legalName, setLegalName] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [primaryCity, setPrimaryCity] = useState('Bengaluru');
  const [docType, setDocType] = useState<OrgDocumentType>('GST_CERTIFICATE');

  const loadOrganization = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ organizations: OrganizationDto[] }>('/organizations/mine');
      const primary = data.organizations[0] ?? null;
      setOrg(primary);
      if (primary) {
        setLegalName(primary.legalName);
        setGstin(primary.gstin ?? '');
        setPrimaryCity(primary.primaryCity);
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load organization');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrganization();
  }, [loadOrganization]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        legalName: legalName.trim(),
        gstin: gstin.trim() || null,
        ...(pan.trim() ? { pan: pan.trim().toUpperCase() } : {}),
        primaryCity: primaryCity.trim(),
      };

      const saved = org
        ? await apiRequest<OrganizationDto>(`/organizations/${org.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest<OrganizationDto>('/organizations', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      setOrg(saved);
      setPan('');
      toast.success(org ? 'Organization details updated' : 'Organization workspace created');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save organization');
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file || !org) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('documentType', docType);
      formData.append('file', file);

      await apiRequest<OrganizationDocumentDto>(`/organizations/${org.id}/documents`, {
        method: 'POST',
        body: formData,
      });
      await loadOrganization();
      toast.success(`${DOC_LABELS[docType]} uploaded and queued for KYC review`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const statusTone =
    org?.kycStatus === 'APPROVED'
      ? 'positive'
      : org?.kycStatus === 'REJECTED'
        ? 'danger'
        : 'warning';

  return (
    <WorkspaceShell
      title="Organization business KYC"
      subtitle="Legal entity documents and GST registration verified by FixLoop Operations"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
      headerMeta={
        org ? (
          <StatusDot tone={statusTone}>
            {org.code} · {org.kycStatus}
          </StatusDot>
        ) : (
          <StatusDot tone="neutral">Setup required</StatusDot>
        )
      }
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7"
          >
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
              <Building2 className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
              <span>{org ? 'Registered business identity' : 'Register provider organization'}</span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="org-legal">Legal business name</Label>
              <Input
                id="org-legal"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="CoolCare Workshop Services LLP"
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="org-gstin">GSTIN</Label>
                <Input
                  id="org-gstin"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="29AABCF4812K1Z5"
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="org-pan">PAN {org?.panMasked ? `(${org.panMasked})` : ''}</Label>
                <Input
                  id="org-pan"
                  value={pan}
                  maxLength={10}
                  onChange={(e) => setPan(e.target.value.toUpperCase())}
                  placeholder="AABCF4812K"
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="org-city">Primary city</Label>
                <Input
                  id="org-city"
                  value={primaryCity}
                  onChange={(e) => setPrimaryCity(e.target.value)}
                  required
                />
              </div>
            </div>

            {org ? (
              <Alert tone={statusTone}>
                {org.kycStatus === 'APPROVED'
                  ? 'Entity KYC approved. Editing GSTIN or legal name re-opens verification inspection in the Admin queue.'
                  : org.kycReviewNotes
                    ? `Admin review note: ${org.kycReviewNotes}`
                    : 'Upload GST certificate or trade license on the right to complete verification.'}
              </Alert>
            ) : (
              <Alert tone="neutral">
                Create your business organization record first to unlock document upload and staff
                invitations.
              </Alert>
            )}

            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving...' : org ? 'Save organization details' : 'Create organization'}
            </Button>
          </form>

          <aside className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-5">
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              Verification documents
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Private PDF, PNG, JPEG, or WebP files stored outside webroot and checked by magic
              bytes.
            </p>

            {org && (
              <div className="mt-4 space-y-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs">Document category</Label>
                  <Select
                    value={docType}
                    onValueChange={(val) => setDocType(val as OrgDocumentType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(DOC_LABELS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]">
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{uploading ? 'Uploading document...' : 'Choose file to upload'}</span>
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      void handleFileUpload(file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            )}

            <div className="mt-4 divide-y divide-[var(--border-hairline)] text-xs">
              {(org?.documents ?? []).length === 0 ? (
                <p className="py-4 text-[var(--text-muted)]">No documents uploaded yet.</p>
              ) : (
                org?.documents?.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between gap-2 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileCheck2
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        strokeWidth={1.5}
                      />
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--text-primary)]">
                          {DOC_LABELS[doc.documentType]}
                        </div>
                        <div className="truncate font-mono text-[var(--text-muted)]">
                          {doc.originalFilename}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusDot
                        tone={
                          doc.status === 'APPROVED'
                            ? 'positive'
                            : doc.status === 'REJECTED' || doc.status === 'RESUBMIT_REQUIRED'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {doc.status}
                      </StatusDot>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Download ${doc.originalFilename}`}
                        onClick={() =>
                          void downloadProtectedFile(doc.downloadPath, doc.originalFilename).catch(
                            () => toast.error('Unable to download document'),
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </WorkspaceShell>
  );
}
