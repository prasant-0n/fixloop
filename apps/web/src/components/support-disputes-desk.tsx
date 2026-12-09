'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  DisputeDto,
  SupportCategory,
  SupportPriority,
  SupportTicketDto,
} from '@fixloop/contracts';
import { AlertCircle, Download, FileText, Paperclip, Plus, Send, ShieldAlert } from 'lucide-react';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonSplitPane,
  StatusDot,
  Textarea,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';

const CATEGORY_OPTIONS: Array<{ value: SupportCategory; label: string }> = [
  { value: 'BOOKING', label: 'Booking & scheduling' },
  { value: 'WARRANTY', label: 'Workmanship warranty' },
  { value: 'QUOTATION', label: 'Quotation & pricing' },
  { value: 'DISPUTE', label: 'Dispute escalation' },
  { value: 'ACCOUNT', label: 'Account & KYC' },
  { value: 'OTHER', label: 'General inquiry' },
];

const PRIORITY_OPTIONS: Array<{ value: SupportPriority; label: string }> = [
  { value: 'LOW', label: 'Low priority' },
  { value: 'MEDIUM', label: 'Standard priority' },
  { value: 'HIGH', label: 'High priority' },
  { value: 'URGENT', label: 'Urgent SLA' },
];

function formatIst(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ticketTone(
  status: SupportTicketDto['status'],
): 'positive' | 'warning' | 'danger' | 'neutral' {
  if (status === 'RESOLVED' || status === 'CLOSED') return 'positive';
  if (status === 'ESCALATED') return 'danger';
  if (status === 'AWAITING_CUSTOMER') return 'warning';
  return 'neutral';
}

function disputeTone(status: DisputeDto['status']): 'positive' | 'warning' | 'danger' | 'neutral' {
  if (status === 'RESOLVED' || status === 'CLOSED') return 'positive';
  if (status === 'ESCALATED' || status === 'REJECTED') return 'danger';
  if (status === 'AWAITING_INFORMATION' || status === 'INVESTIGATION') return 'warning';
  return 'neutral';
}

export function SupportDisputesDesk() {
  const [activeTab, setActiveTab] = useState<'TICKETS' | 'DISPUTES'>('TICKETS');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketReply, setTicketReply] = useState('');
  const [sendingTicketReply, setSendingTicketReply] = useState(false);

  const [disputes, setDisputes] = useState<DisputeDto[]>([]);
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);
  const [disputeReply, setDisputeReply] = useState('');
  const [sendingDisputeReply, setSendingDisputeReply] = useState(false);
  const [evidenceCaption, setEvidenceCaption] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<SupportCategory>('BOOKING');
  const [newPriority, setNewPriority] = useState<SupportPriority>('MEDIUM');
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ticketRes, disputeRes] = await Promise.all([
        apiRequest<{ tickets: SupportTicketDto[] }>('/support/tickets'),
        apiRequest<{ disputes: DisputeDto[] }>('/disputes'),
      ]);
      setTickets(ticketRes.tickets);
      setDisputes(disputeRes.disputes);
      setSelectedTicketId((prev) =>
        prev && ticketRes.tickets.some((t) => t.id === prev)
          ? prev
          : (ticketRes.tickets[0]?.id ?? null),
      );
      setSelectedDisputeId((prev) =>
        prev && disputeRes.disputes.some((d) => d.id === prev)
          ? prev
          : (disputeRes.disputes[0]?.id ?? null),
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load support threads');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedTicket = tickets.find((t) => t.id === selectedTicketId) ?? tickets[0] ?? null;
  const selectedDispute = disputes.find((d) => d.id === selectedDisputeId) ?? disputes[0] ?? null;

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newSubject.trim().length < 5 || newDescription.trim().length < 10) return;
    setCreatingTicket(true);
    try {
      const created = await apiRequest<SupportTicketDto>('/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: newCategory,
          priority: newPriority,
          subject: newSubject.trim(),
          description: newDescription.trim(),
        }),
      });
      setTickets((prev) => [created, ...prev]);
      setSelectedTicketId(created.id);
      setActiveTab('TICKETS');
      setNewTicketOpen(false);
      setNewSubject('');
      setNewDescription('');
      toast.success(`Support ticket ${created.code} opened`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to create support ticket');
    } finally {
      setCreatingTicket(false);
    }
  };

  const handleSendTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || ticketReply.trim().length < 2) return;
    setSendingTicketReply(true);
    try {
      const updated = await apiRequest<SupportTicketDto>(
        `/support/tickets/${selectedTicket.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            body: ticketReply.trim(),
            visibility: 'PUBLIC',
          }),
        },
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setTicketReply('');
      toast.success('Reply sent to FixLoop support');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to send reply');
    } finally {
      setSendingTicketReply(false);
    }
  };

  const handleSendDisputeMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDispute || disputeReply.trim().length < 2) return;
    setSendingDisputeReply(true);
    try {
      const updated = await apiRequest<DisputeDto>(`/disputes/${selectedDispute.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          message: disputeReply.trim(),
          visibility: 'PUBLIC',
        }),
      });
      setDisputes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setDisputeReply('');
      toast.success('Dispute update added');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to post update');
    } finally {
      setSendingDisputeReply(false);
    }
  };

  const handleUploadEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDispute) return;
    if (!evidenceFile && evidenceCaption.trim().length < 5) {
      toast.error('Attach a file or provide at least 5 characters of statement caption');
      return;
    }
    setUploadingEvidence(true);
    try {
      const form = new FormData();
      form.append('caption', evidenceCaption.trim() || 'Supporting dispute document');
      if (evidenceFile) {
        form.append('evidenceType', evidenceFile.type === 'application/pdf' ? 'DOCUMENT' : 'PHOTO');
        form.append('file', evidenceFile);
      } else {
        form.append('evidenceType', 'STATEMENT');
      }
      await apiRequest(`/disputes/${selectedDispute.id}/evidence`, {
        method: 'POST',
        body: form,
      });
      setEvidenceCaption('');
      setEvidenceFile(null);
      await loadAll();
      toast.success('Dispute evidence attached');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to upload evidence');
    } finally {
      setUploadingEvidence(false);
    }
  };

  if (loading) {
    return <SkeletonSplitPane />;
  }

  return (
    <div className="space-y-4">
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('TICKETS')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'TICKETS'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
            Support tickets ({tickets.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('DISPUTES')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'DISPUTES'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.5} />
            Booking disputes ({disputes.length})
          </button>
        </div>

        <Button type="button" size="sm" onClick={() => setNewTicketOpen(true)}>
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          New support ticket
        </Button>
      </div>

      {activeTab === 'TICKETS' ? (
        tickets.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
            No support tickets opened yet. Create a ticket if you need help with a booking,
            warranty, or account verification.
          </div>
        ) : (
          <div className="grid overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:grid-cols-12">
            <aside className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] lg:col-span-4 lg:border-b-0 lg:border-r">
              {tickets.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => setSelectedTicketId(ticket.id)}
                  className={`w-full px-4 py-3.5 text-left transition-colors ${
                    selectedTicket?.id === ticket.id
                      ? 'bg-[var(--accent-subtle)]/70'
                      : 'hover:bg-[var(--bg-subtle)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                    <span>
                      {ticket.code}
                      {ticket.linkedBookingCode ? ` · ${ticket.linkedBookingCode}` : ''}
                    </span>
                    <span>{formatIst(ticket.updatedAt)}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-[var(--text-primary)]">
                    {ticket.subject}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <StatusDot tone={ticketTone(ticket.status)}>{ticket.status}</StatusDot>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {ticket.priority}
                    </span>
                  </div>
                </button>
              ))}
            </aside>

            {selectedTicket && (
              <section className="flex flex-col justify-between lg:col-span-8">
                <div className="border-b border-[var(--border-hairline)] px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      {selectedTicket.subject}
                    </h2>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {selectedTicket.code}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Category: {selectedTicket.category} · Priority: {selectedTicket.priority} ·
                    First response SLA due {formatIst(selectedTicket.firstResponseDueAt)} IST
                  </p>
                </div>

                <div className="space-y-3 p-6">
                  {selectedTicket.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-4 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text-primary)]">
                          {msg.authorName} ({msg.authorRole})
                        </span>
                        <span className="font-mono text-[var(--text-muted)]">
                          {formatIst(msg.createdAt)} IST
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                        {msg.body}
                      </p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => void handleSendTicketReply(e)}
                  className="border-t border-[var(--border-hairline)] p-4"
                >
                  <Textarea
                    value={ticketReply}
                    onChange={(e) => setTicketReply(e.target.value)}
                    placeholder="Write a public reply to support..."
                  />
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Internal staff notes are automatically filtered from external ticket views.
                    </span>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={sendingTicketReply || ticketReply.trim().length < 2}
                    >
                      <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                      {sendingTicketReply ? 'Sending...' : 'Send reply'}
                    </Button>
                  </div>
                </form>
              </section>
            )}
          </div>
        )
      ) : disputes.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
          No booking disputes opened. Disputes can be filed directly from any active or completed
          booking detail page without mutating booking completion state.
        </div>
      ) : (
        <div className="grid overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:grid-cols-12">
          <aside className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] lg:col-span-4 lg:border-b-0 lg:border-r">
            {disputes.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDisputeId(d.id)}
                className={`w-full px-4 py-3.5 text-left transition-colors ${
                  selectedDispute?.id === d.id
                    ? 'bg-[var(--accent-subtle)]/70'
                    : 'hover:bg-[var(--bg-subtle)]/40'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                  <span>
                    {d.code} · {d.bookingCode}
                  </span>
                  <span>{formatIst(d.updatedAt)}</span>
                </div>
                <p className="mt-1 text-xs font-medium text-[var(--text-primary)]">{d.title}</p>
                <div className="mt-1.5 flex items-center justify-between">
                  <StatusDot tone={disputeTone(d.status)}>{d.status}</StatusDot>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    Booking: {d.bookingStatus}
                  </span>
                </div>
              </button>
            ))}
          </aside>

          {selectedDispute && (
            <section className="flex flex-col justify-between lg:col-span-8">
              <div className="border-b border-[var(--border-hairline)] px-6 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-medium text-[var(--text-primary)]">
                    {selectedDispute.title}
                  </h2>
                  <StatusDot tone={disputeTone(selectedDispute.status)}>
                    {selectedDispute.status}
                  </StatusDot>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {selectedDispute.code} · Booking {selectedDispute.bookingCode} (independent state:{' '}
                  <span className="font-mono">{selectedDispute.bookingStatus}</span>) · Category:{' '}
                  {selectedDispute.category}
                </p>
                <p className="mt-2 text-xs text-[var(--text-primary)]">
                  {selectedDispute.description}
                </p>
                {selectedDispute.resolutionOutcome && (
                  <div className="mt-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3 text-xs">
                    <span className="font-medium text-[var(--text-primary)]">
                      Outcome: {selectedDispute.resolutionOutcome}
                    </span>
                    {selectedDispute.resolutionReason && (
                      <p className="mt-1 text-[var(--text-secondary)]">
                        {selectedDispute.resolutionReason}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-5 p-6">
                <div>
                  <h3 className="text-xs font-medium text-[var(--text-primary)]">
                    Submitted evidence ({selectedDispute.evidence.length})
                  </h3>
                  {selectedDispute.evidence.length === 0 ? (
                    <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                      No evidence files attached yet.
                    </p>
                  ) : (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {selectedDispute.evidence.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[var(--text-primary)]">
                              {ev.evidenceType}: {ev.caption}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              By {ev.uploadedByName} · {formatIst(ev.createdAt)} IST
                            </p>
                          </div>
                          {ev.downloadPath && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                void downloadProtectedFile(
                                  ev.downloadPath!,
                                  ev.originalFilename ?? 'dispute-evidence',
                                )
                              }
                            >
                              <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => void handleUploadEvidence(e)}
                    className="mt-3 flex flex-wrap items-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 p-3"
                  >
                    <Input
                      value={evidenceCaption}
                      onChange={(e) => setEvidenceCaption(e.target.value)}
                      placeholder="Evidence caption or statement..."
                      className="h-8 flex-1 text-xs"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                      <Paperclip className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{evidenceFile ? evidenceFile.name : 'Attach photo/PDF'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        className="sr-only"
                        onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    <Button type="submit" size="sm" disabled={uploadingEvidence}>
                      {uploadingEvidence ? 'Uploading...' : 'Add evidence'}
                    </Button>
                  </form>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-medium text-[var(--text-primary)]">
                    Public case timeline ({selectedDispute.timeline.length})
                  </h3>
                  {selectedDispute.timeline.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text-primary)]">
                          {ev.actorName} ({ev.eventType})
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {formatIst(ev.createdAt)} IST
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--text-secondary)]">{ev.message}</p>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleSendDisputeMessage(e)}
                className="border-t border-[var(--border-hairline)] p-4"
              >
                <Textarea
                  value={disputeReply}
                  onChange={(e) => setDisputeReply(e.target.value)}
                  placeholder="Add public statement or response..."
                />
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Dispute decisions remain independent of booking completion.
                  </span>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={sendingDisputeReply || disputeReply.trim().length < 2}
                  >
                    <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {sendingDisputeReply ? 'Posting...' : 'Post statement'}
                  </Button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}

      <Dialog open={newTicketOpen} onOpenChange={setNewTicketOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Open support ticket</DialogTitle>
            <DialogDescription>
              Direct case ticket routed to FixLoop support agents with tracked SLA timestamps.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateTicket(e)} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={newCategory}
                  onValueChange={(v) => setNewCategory(v as SupportCategory)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select
                  value={newPriority}
                  onValueChange={(v) => setNewPriority(v as SupportPriority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-subject">Subject (min 5 chars)</Label>
              <Input
                id="sup-subject"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="Summary of issue or question..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-desc">Details (min 10 chars)</Label>
              <Textarea
                id="sup-desc"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Provide booking reference, context, and what assistance you need..."
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={creatingTicket}
                onClick={() => setNewTicketOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  creatingTicket ||
                  newSubject.trim().length < 5 ||
                  newDescription.trim().length < 10
                }
              >
                {creatingTicket ? 'Creating...' : 'Create ticket'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
