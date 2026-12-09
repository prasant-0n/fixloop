'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  DisputeDto,
  DisputeResolutionOutcome,
  DisputeStatus,
  SupportTicketDto,
  SupportTicketStatus,
  UserReportDto,
} from '@fixloop/contracts';
import { AlertTriangle, Download, Flag, Lock, Send, Shield, Ticket } from 'lucide-react';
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
  Textarea,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

const DISPUTE_STATUS_OPTIONS: DisputeStatus[] = [
  'UNDER_REVIEW',
  'INVESTIGATION',
  'AWAITING_INFORMATION',
  'ESCALATED',
  'RESOLVED',
  'REJECTED',
  'CLOSED',
];

const OUTCOME_OPTIONS: DisputeResolutionOutcome[] = [
  'UPHELD_FOR_CUSTOMER',
  'UPHELD_FOR_PROVIDER',
  'PARTIAL_ADJUSTMENT',
  'NO_FAULT',
];

const TICKET_STATUS_OPTIONS: SupportTicketStatus[] = [
  'OPEN',
  'IN_PROGRESS',
  'AWAITING_CUSTOMER',
  'ESCALATED',
  'RESOLVED',
  'CLOSED',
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

export default function AdminSupportDeskPage() {
  const [tab, setTab] = useState<'DISPUTES' | 'TICKETS' | 'REPORTS'>('DISPUTES');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [disputes, setDisputes] = useState<DisputeDto[]>([]);
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);
  const [disputeMsgMode, setDisputeMsgMode] = useState<'PUBLIC' | 'INTERNAL_NOTE'>('INTERNAL_NOTE');
  const [disputeDraft, setDisputeDraft] = useState('');
  const [postingDisputeMsg, setPostingDisputeMsg] = useState(false);

  const [nextDisputeStatus, setNextDisputeStatus] = useState<DisputeStatus>('UNDER_REVIEW');
  const [nextOutcome, setNextOutcome] = useState<DisputeResolutionOutcome>('NO_FAULT');
  const [transitionReason, setTransitionReason] = useState('');
  const [transitioningDispute, setTransitioningDispute] = useState(false);

  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketMsgMode, setTicketMsgMode] = useState<'PUBLIC' | 'INTERNAL_NOTE'>('INTERNAL_NOTE');
  const [ticketDraft, setTicketDraft] = useState('');
  const [postingTicketMsg, setPostingTicketMsg] = useState(false);

  const [nextTicketStatus, setNextTicketStatus] = useState<SupportTicketStatus>('IN_PROGRESS');
  const [ticketAuditReason, setTicketAuditReason] = useState('');
  const [updatingTicket, setUpdatingTicket] = useState(false);

  const [reports, setReports] = useState<UserReportDto[]>([]);
  const [reportDecisionNote, setReportDecisionNote] = useState<Record<string, string>>({});
  const [decidingReportId, setDecidingReportId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [disputeRes, ticketRes, reportRes] = await Promise.all([
        apiRequest<{ disputes: DisputeDto[] }>('/admin/disputes'),
        apiRequest<{ tickets: SupportTicketDto[] }>('/admin/support/tickets'),
        apiRequest<{ reports: UserReportDto[] }>('/admin/reports'),
      ]);
      setDisputes(disputeRes.disputes);
      setTickets(ticketRes.tickets);
      setReports(reportRes.reports);
      setSelectedDisputeId((prev) =>
        prev && disputeRes.disputes.some((d) => d.id === prev)
          ? prev
          : (disputeRes.disputes[0]?.id ?? null),
      );
      setSelectedTicketId((prev) =>
        prev && ticketRes.tickets.some((t) => t.id === prev)
          ? prev
          : (ticketRes.tickets[0]?.id ?? null),
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load moderation desk');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedDispute = disputes.find((d) => d.id === selectedDisputeId) ?? disputes[0] ?? null;
  const selectedTicket = tickets.find((t) => t.id === selectedTicketId) ?? tickets[0] ?? null;

  const handlePostDisputeMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDispute || disputeDraft.trim().length < 2) return;
    setPostingDisputeMsg(true);
    try {
      const updated = await apiRequest<DisputeDto>(`/disputes/${selectedDispute.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          message: disputeDraft.trim(),
          visibility: disputeMsgMode,
        }),
      });
      setDisputes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setDisputeDraft('');
      toast.success(
        disputeMsgMode === 'INTERNAL_NOTE'
          ? 'Internal note saved (hidden from participants)'
          : 'Public dispute message delivered',
      );
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to post message');
    } finally {
      setPostingDisputeMsg(false);
    }
  };

  const handleTransitionDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDispute || transitionReason.trim().length < 10) return;
    setTransitioningDispute(true);
    try {
      const updated = await apiRequest<DisputeDto>(
        `/admin/disputes/${selectedDispute.id}/transition`,
        {
          method: 'POST',
          body: JSON.stringify({
            status: nextDisputeStatus,
            reason: transitionReason.trim(),
            ...(nextDisputeStatus === 'RESOLVED' ||
            nextDisputeStatus === 'REJECTED' ||
            nextDisputeStatus === 'CLOSED'
              ? { resolutionOutcome: nextOutcome }
              : {}),
          }),
        },
      );
      setDisputes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setTransitionReason('');
      toast.success(`Dispute ${updated.code} transitioned to ${updated.status}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to transition dispute');
    } finally {
      setTransitioningDispute(false);
    }
  };

  const handlePostTicketMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || ticketDraft.trim().length < 2) return;
    setPostingTicketMsg(true);
    try {
      const updated = await apiRequest<SupportTicketDto>(
        `/support/tickets/${selectedTicket.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            body: ticketDraft.trim(),
            visibility: ticketMsgMode,
          }),
        },
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setTicketDraft('');
      toast.success(
        ticketMsgMode === 'INTERNAL_NOTE'
          ? 'Confidential note saved'
          : 'Public reply sent and SLA recorded',
      );
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to post reply');
    } finally {
      setPostingTicketMsg(false);
    }
  };

  const handleUpdateTicketStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || ticketAuditReason.trim().length < 10) return;
    setUpdatingTicket(true);
    try {
      const updated = await apiRequest<SupportTicketDto>(
        `/admin/support/tickets/${selectedTicket.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextTicketStatus,
            reason: ticketAuditReason.trim(),
          }),
        },
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setTicketAuditReason('');
      toast.success(`Ticket ${updated.code} updated to ${updated.status}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to update ticket');
    } finally {
      setUpdatingTicket(false);
    }
  };

  const handleDecideReport = async (
    report: UserReportDto,
    status: 'ACTION_TAKEN' | 'DISMISSED',
    hideTargetReview: boolean,
  ) => {
    const note = (reportDecisionNote[report.id] ?? '').trim();
    if (note.length < 10) {
      toast.error('Audit resolution note must be at least 10 characters');
      return;
    }
    setDecidingReportId(report.id);
    try {
      const updated = await apiRequest<UserReportDto>(`/admin/reports/${report.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          resolutionNote: note,
          hideTargetReview,
        }),
      });
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.success(`Report marked ${updated.status}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to record report decision');
    } finally {
      setDecidingReportId(null);
    }
  };

  return (
    <WorkspaceShell
      title="Disputes & support desk"
      subtitle="Unified moderation queue separating public replies from confidential internal staff notes"
      requiredRoles={['ADMIN', 'SUPER_ADMIN', 'MODERATOR', 'SUPPORT_AGENT']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            onClick={() => setTab('DISPUTES')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'DISPUTES'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} />
            Disputes ({disputes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('TICKETS')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'TICKETS'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Ticket className="h-3.5 w-3.5" strokeWidth={1.5} />
            Support tickets ({tickets.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('REPORTS')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'REPORTS'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Flag className="h-3.5 w-3.5" strokeWidth={1.5} />
            Abuse & review reports ({reports.length})
          </button>
        </div>
      </div>

      {loading ? (
        <SkeletonSplitPane />
      ) : tab === 'DISPUTES' ? (
        disputes.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
            No disputes currently in queue.
          </div>
        ) : (
          <div className="grid overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:grid-cols-12">
            <aside className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] lg:col-span-4 lg:border-b-0 lg:border-r">
              {disputes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedDisputeId(item.id)}
                  className={`w-full px-4 py-4 text-left transition-colors ${
                    selectedDispute?.id === item.id
                      ? 'bg-[var(--accent-subtle)]/70'
                      : 'hover:bg-[var(--bg-subtle)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-xs text-[var(--text-muted)]">
                    <span>
                      {item.code} · {item.bookingCode}
                    </span>
                    <StatusDot
                      tone={
                        item.status === 'RESOLVED' || item.status === 'CLOSED'
                          ? 'positive'
                          : item.status === 'ESCALATED'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {item.status}
                    </StatusDot>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Opened by {item.openedByName} · Booking: {item.bookingStatus}
                  </p>
                </button>
              ))}
            </aside>

            {selectedDispute && (
              <section className="flex flex-col justify-between lg:col-span-8">
                <div className="border-b border-[var(--border-hairline)] px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      {selectedDispute.code} · {selectedDispute.title}
                    </h2>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      Booking status: {selectedDispute.bookingStatus}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {selectedDispute.description}
                  </p>

                  <form
                    onSubmit={(e) => void handleTransitionDispute(e)}
                    className="mt-4 grid gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-3">
                      <Select
                        value={nextDisputeStatus}
                        onValueChange={(v) => setNextDisputeStatus(v as DisputeStatus)}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {DISPUTE_STATUS_OPTIONS.map((st) => (
                            <SelectItem key={st} value={st}>
                              {st}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {(nextDisputeStatus === 'RESOLVED' ||
                      nextDisputeStatus === 'REJECTED' ||
                      nextDisputeStatus === 'CLOSED') && (
                      <div className="sm:col-span-3">
                        <Select
                          value={nextOutcome}
                          onValueChange={(v) => setNextOutcome(v as DisputeResolutionOutcome)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {OUTCOME_OPTIONS.map((out) => (
                              <SelectItem key={out} value={out}>
                                {out}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="sm:col-span-4">
                      <Input
                        value={transitionReason}
                        onChange={(e) => setTransitionReason(e.target.value)}
                        placeholder="Mandatory audit reason (min 10 chars)"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Button
                        type="submit"
                        size="sm"
                        className="w-full"
                        disabled={transitioningDispute || transitionReason.trim().length < 10}
                      >
                        {transitioningDispute ? 'Saving...' : 'Apply'}
                      </Button>
                    </div>
                  </form>
                </div>

                <div className="space-y-4 p-6">
                  {selectedDispute.evidence.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selectedDispute.evidence.map((ev) => (
                        <div
                          key={ev.id}
                          className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] px-3 py-1.5 text-xs"
                        >
                          <span>
                            {ev.evidenceType}: {ev.caption}
                          </span>
                          {ev.downloadPath && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                void downloadProtectedFile(
                                  ev.downloadPath!,
                                  ev.originalFilename ?? 'evidence',
                                )
                              }
                            >
                              <Download className="h-3 w-3" strokeWidth={1.5} />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {selectedDispute.timeline.map((entry) => (
                      <div
                        key={entry.id}
                        className={`rounded-[8px] border p-3.5 text-xs ${
                          entry.visibility === 'INTERNAL_NOTE'
                            ? 'border-[rgba(180,83,9,0.3)] bg-[rgba(180,83,9,0.06)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                            {entry.visibility === 'INTERNAL_NOTE' && (
                              <Lock
                                className="h-3.5 w-3.5 text-[var(--status-warning)]"
                                strokeWidth={1.5}
                              />
                            )}
                            {entry.actorName} ({entry.eventType})
                          </span>
                          <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                            <span>{entry.visibility}</span>
                            <span>·</span>
                            <span>{formatIst(entry.createdAt)} IST</span>
                          </div>
                        </div>
                        <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
                          {entry.message}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={(e) => void handlePostDisputeMessage(e)}
                  className="border-t border-[var(--border-hairline)] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={disputeMsgMode === 'INTERNAL_NOTE' ? 'secondary' : 'outline'}
                        onClick={() => setDisputeMsgMode('INTERNAL_NOTE')}
                      >
                        <Shield className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Internal staff note
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={disputeMsgMode === 'PUBLIC' ? 'secondary' : 'outline'}
                        onClick={() => setDisputeMsgMode('PUBLIC')}
                      >
                        Public participant update
                      </Button>
                    </div>
                  </div>
                  <Textarea
                    value={disputeDraft}
                    onChange={(e) => setDisputeDraft(e.target.value)}
                    placeholder={
                      disputeMsgMode === 'INTERNAL_NOTE'
                        ? 'Confidential moderation note (never leaked to non-staff DTOs)...'
                        : 'Public message visible to dispute participants...'
                    }
                  />
                  <div className="mt-2.5 flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={postingDisputeMsg || disputeDraft.trim().length < 2}
                    >
                      <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                      {disputeMsgMode === 'INTERNAL_NOTE' ? 'Save internal note' : 'Post update'}
                    </Button>
                  </div>
                </form>
              </section>
            )}
          </div>
        )
      ) : tab === 'TICKETS' ? (
        tickets.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
            No support tickets in queue.
          </div>
        ) : (
          <div className="grid overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:grid-cols-12">
            <aside className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] lg:col-span-4 lg:border-b-0 lg:border-r">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTicketId(t.id)}
                  className={`w-full px-4 py-4 text-left transition-colors ${
                    selectedTicket?.id === t.id
                      ? 'bg-[var(--accent-subtle)]/70'
                      : 'hover:bg-[var(--bg-subtle)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-xs text-[var(--text-muted)]">
                    <span>{t.code}</span>
                    <StatusDot
                      tone={
                        t.slaBreached ? 'danger' : t.status === 'RESOLVED' ? 'positive' : 'warning'
                      }
                    >
                      {t.slaBreached ? 'SLA breach' : t.status}
                    </StatusDot>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                    {t.subject}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {t.requesterName} · {t.category} ({t.priority})
                  </p>
                </button>
              ))}
            </aside>

            {selectedTicket && (
              <section className="flex flex-col justify-between lg:col-span-8">
                <div className="border-b border-[var(--border-hairline)] px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      {selectedTicket.code} · {selectedTicket.subject}
                    </h2>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      Due {formatIst(selectedTicket.resolutionDueAt)} IST
                    </span>
                  </div>

                  <form
                    onSubmit={(e) => void handleUpdateTicketStatus(e)}
                    className="mt-3 grid gap-2 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-4">
                      <Select
                        value={nextTicketStatus}
                        onValueChange={(v) => setNextTicketStatus(v as SupportTicketStatus)}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TICKET_STATUS_OPTIONS.map((st) => (
                            <SelectItem key={st} value={st}>
                              {st}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-6">
                      <Input
                        value={ticketAuditReason}
                        onChange={(e) => setTicketAuditReason(e.target.value)}
                        placeholder="Mandatory audit reason (min 10 chars)"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Button
                        type="submit"
                        size="sm"
                        className="w-full"
                        disabled={updatingTicket || ticketAuditReason.trim().length < 10}
                      >
                        Update
                      </Button>
                    </div>
                  </form>
                </div>

                <div className="space-y-3 p-6">
                  {selectedTicket.messages.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded-[8px] border p-4 text-xs ${
                        entry.visibility === 'INTERNAL_NOTE'
                          ? 'border-[rgba(180,83,9,0.3)] bg-[rgba(180,83,9,0.06)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          {entry.visibility === 'INTERNAL_NOTE' && (
                            <Lock
                              className="h-3.5 w-3.5 text-[var(--status-warning)]"
                              strokeWidth={1.5}
                            />
                          )}
                          {entry.authorName} ({entry.authorRole})
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {entry.visibility} · {formatIst(entry.createdAt)} IST
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
                        {entry.body}
                      </p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => void handlePostTicketMessage(e)}
                  className="border-t border-[var(--border-hairline)] p-4"
                >
                  <div className="mb-3 flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={ticketMsgMode === 'INTERNAL_NOTE' ? 'secondary' : 'outline'}
                      onClick={() => setTicketMsgMode('INTERNAL_NOTE')}
                    >
                      <Shield className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Internal staff note
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={ticketMsgMode === 'PUBLIC' ? 'secondary' : 'outline'}
                      onClick={() => setTicketMsgMode('PUBLIC')}
                    >
                      Public customer reply
                    </Button>
                  </div>
                  <Textarea
                    value={ticketDraft}
                    onChange={(e) => setTicketDraft(e.target.value)}
                    placeholder={
                      ticketMsgMode === 'INTERNAL_NOTE'
                        ? 'Internal moderation note...'
                        : 'Public response...'
                    }
                  />
                  <div className="mt-2.5 flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={postingTicketMsg || ticketDraft.trim().length < 2}
                    >
                      <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                      {ticketMsgMode === 'INTERNAL_NOTE' ? 'Save internal note' : 'Send reply'}
                    </Button>
                  </div>
                </form>
              </section>
            )}
          </div>
        )
      ) : (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
              No abuse or review moderation reports logged yet.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono">
                    <span className="font-medium text-[var(--text-primary)]">
                      {rep.targetType} REPORT · {rep.reasonCode}
                    </span>
                    <StatusDot tone={rep.status === 'OPEN' ? 'warning' : 'positive'}>
                      {rep.status}
                    </StatusDot>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    By {rep.reporterName} · {formatIst(rep.createdAt)} IST
                  </span>
                </div>
                <p className="mt-2 text-sm text-[var(--text-primary)]">{rep.details}</p>
                {rep.resolutionNote && (
                  <p className="mt-2 rounded-[6px] bg-[var(--bg-subtle)]/50 px-3 py-2 text-[var(--text-secondary)]">
                    Moderation decision: {rep.resolutionNote}
                  </p>
                )}

                {rep.status === 'OPEN' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-3">
                    <div className="min-w-[240px] flex-1">
                      <Label className="sr-only" htmlFor={`rep-note-${rep.id}`}>
                        Resolution note
                      </Label>
                      <Input
                        id={`rep-note-${rep.id}`}
                        value={reportDecisionNote[rep.id] ?? ''}
                        onChange={(e) =>
                          setReportDecisionNote((prev) => ({ ...prev, [rep.id]: e.target.value }))
                        }
                        placeholder="Mandatory moderation reason (min 10 chars)..."
                        className="h-8 text-xs"
                      />
                    </div>
                    {rep.targetReviewId && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={decidingReportId === rep.id}
                        onClick={() => void handleDecideReport(rep, 'ACTION_TAKEN', true)}
                      >
                        Hide review & uphold
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={decidingReportId === rep.id}
                      onClick={() => void handleDecideReport(rep, 'DISMISSED', false)}
                    >
                      Dismiss report
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
