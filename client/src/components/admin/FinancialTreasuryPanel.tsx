import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { IInstructorPayoutProfile, IOrder, IPayout, IReconciliationReport, IRefund } from '../../types';
import { Badge, Button, EmptyState, LoadingState } from '../ui';
import { Check, DollarSign, RefreshCw, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';

function formatMinor(amountMinor: number, currency = 'USD', minorUnit = 2): string {
  const factor = Math.pow(10, minorUnit);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits: minorUnit,
      maximumFractionDigits: minorUnit,
    }).format((amountMinor || 0) / factor);
  } catch {
    return `${currency.toUpperCase()} ${((amountMinor || 0) / factor).toFixed(minorUnit)}`;
  }
}

export const FinancialTreasuryPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<IOrder[]>([]);
  const [refunds, setRefunds] = useState<IRefund[]>([]);
  const [payouts, setPayouts] = useState<IPayout[]>([]);
  const [profiles, setProfiles] = useState<IInstructorPayoutProfile[]>([]);
  const [reconciliation, setReconciliation] = useState<IReconciliationReport | null>(null);
  const [settlementRefs, setSettlementRefs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ordRes, refRes, payRes, recRes] = await Promise.all([
        api.getAdminOrders({ limit: 25 }),
        api.getAdminRefunds(),
        api.getAdminPayouts(),
        api.getAdminReconciliation(),
      ]);
      setOrders(ordRes.orders || []);
      setRefunds(refRes.refunds || []);
      setPayouts(payRes.payouts || []);
      setProfiles(payRes.profiles || []);
      setReconciliation(recRes || null);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load treasury data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleApproveRefund = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.approveAdminRefund(id, 'Approved by Finance Admin');
      toast.success(res.message || 'Refund processed.');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to process refund.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectRefund = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.rejectAdminRefund(id, 'Does not meet refund policy criteria');
      toast.success(res.message || 'Refund rejected.');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to reject refund.');
    } finally {
      setBusyId(null);
    }
  };

  const handleKycDecision = async (instructorId: string, decision: 'VERIFIED' | 'REJECTED') => {
    setBusyId(instructorId);
    try {
      const res = await api.updateAdminInstructorKyc(
        instructorId,
        decision,
        decision === 'VERIFIED' ? 'Bank documentation verified' : 'Incomplete bank documentation'
      );
      toast.success(res.message || `KYC marked ${decision}.`);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'KYC decision failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprovePayout = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.approveAdminPayout(id, 'Treasury step 1 approved');
      toast.success(res.message || 'Payout approved.');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to approve payout.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSettlePayout = async (id: string) => {
    const ref = (settlementRefs[id] || '').trim();
    if (ref.length < 3) {
      toast.error('Enter the bank wire / transfer settlement reference (min 3 characters).');
      return;
    }
    setBusyId(id);
    try {
      const res = await api.settleAdminPayout(id, { settlementReference: ref });
      toast.success(res.message || 'Payout settled.');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to settle payout.');
    } finally {
      setBusyId(null);
    }
  };

  const handleFailPayout = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.failAdminPayout(id, 'Bank transfer returned by receiving bank');
      toast.success(res.message || 'Payout reversed.');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to reverse payout.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !reconciliation) {
    return <LoadingState message="Loading balanced ledger, refunds & payout treasury..." rows={3} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-foreground m-0">Financial Operations &amp; Balanced Treasury</h2>
          <p className="text-sm text-muted-foreground mt-1 m-0">
            Reconcile double-entry ledger entries against materialized balances, process refunds, verify instructor KYC, and settle bank payouts.
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => void loadAll()} icon={<RefreshCw size={14} />}>
          Run Reconciliation &amp; Refresh
        </Button>
      </div>

      {/* Ledger Reconciliation Banner */}
      {reconciliation && (
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
            reconciliation.mismatchCount === 0
              ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
              : 'border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/15 text-red-900 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm">
            {reconciliation.mismatchCount === 0 ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
            <span>
              <strong>Ledger Reconciliation:</strong> Checked {reconciliation.checkedCount} instructor balance buckets ·{' '}
              {reconciliation.mismatchCount === 0
                ? '0 mismatches (balanced journal verified)'
                : `${reconciliation.mismatchCount} mismatch(es) detected`}
            </span>
          </div>
          <span className="text-xs font-mono opacity-80">
            {new Date(reconciliation.checkedAt).toLocaleString()}
          </span>
        </div>
      )}

      {/* KYC Queue */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-3">
        <h3 className="text-base font-bold text-foreground m-0">Instructor Payout KYC Profiles ({profiles.length})</h3>
        {profiles.length === 0 ? (
          <EmptyState title="No instructor payout profiles yet" description="Instructors configure encrypted bank destinations from their studio." />
        ) : (
          <div className="space-y-2.5">
            {profiles.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-border bg-surface-subtle">
                <div className="text-xs sm:text-sm">
                  <div className="font-bold text-foreground">
                    Instructor `{p.instructorId}` · Masked `{p.destinationMasked}` ({p.countryCode})
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Method: {p.payoutMethod} · Key v{p.encKeyVersion}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={p.kycStatus === 'VERIFIED' ? 'verified' : p.kycStatus === 'REJECTED' ? 'danger' : 'pending'} size="sm">
                    {p.kycStatus}
                  </Badge>
                  {p.kycStatus !== 'VERIFIED' && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={busyId === p.instructorId}
                      onClick={() => void handleKycDecision(p.instructorId, 'VERIFIED')}
                      icon={<Check size={13} />}
                    >
                      Verify KYC
                    </Button>
                  )}
                  {p.kycStatus !== 'REJECTED' && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={busyId === p.instructorId}
                      onClick={() => void handleKycDecision(p.instructorId, 'REJECTED')}
                      icon={<X size={13} />}
                    >
                      Reject KYC
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Two-step Payouts Queue */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-3">
        <h3 className="text-base font-bold text-foreground m-0">Two-Step Payout Treasury Queue ({payouts.length})</h3>
        {payouts.length === 0 ? (
          <EmptyState title="No payout requests" description="Approved instructor payout requests appear here for manual bank settlement." />
        ) : (
          <div className="space-y-3">
            {payouts.map((pay) => (
              <div key={pay.id} className="p-4 rounded-xl border border-border bg-surface-subtle flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs sm:text-sm">
                  <div className="font-bold text-foreground">
                    {formatMinor(pay.amountMinor, pay.currency)} → {pay.destinationMasked}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Instructor: {pay.instructorId} · Requested {new Date(pay.requestedAt).toLocaleDateString()}
                    {pay.settlementReference ? ` · Ref: ${pay.settlementReference}` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={pay.status === 'PAID' ? 'verified' : pay.status === 'FAILED' || pay.status === 'REJECTED' ? 'danger' : 'pending'}
                    size="sm"
                  >
                    {pay.status}
                  </Badge>
                  {pay.status === 'REQUESTED' && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={busyId === pay.id}
                      onClick={() => void handleApprovePayout(pay.id)}
                    >
                      Step 1: Approve
                    </Button>
                  )}
                  {pay.status === 'APPROVED' && (
                    <>
                      <input
                        type="text"
                        placeholder="Bank wire ref..."
                        value={settlementRefs[pay.id] || ''}
                        onChange={(e) => setSettlementRefs((prev) => ({ ...prev, [pay.id]: e.target.value }))}
                        className="h-8 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground"
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busyId === pay.id}
                        onClick={() => void handleSettlePayout(pay.id)}
                      >
                        Step 2: Settle Paid
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={busyId === pay.id}
                        onClick={() => void handleFailPayout(pay.id)}
                      >
                        Fail &amp; Reverse
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Refund Requests Queue */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-3">
        <h3 className="text-base font-bold text-foreground m-0">Refund Requests Queue ({refunds.length})</h3>
        {refunds.length === 0 ? (
          <EmptyState title="No refund requests" description="Learner refund requests appear here for administrator approval and ledger reversal." />
        ) : (
          <div className="space-y-2.5">
            {refunds.map((ref) => (
              <div key={ref.id} className="p-3.5 rounded-xl border border-border bg-surface-subtle flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs sm:text-sm">
                  <div className="font-bold text-foreground">
                    {formatMinor(ref.amountMinor, ref.currency)} · Order {ref.orderId}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Learner: {ref.learnerId} · Reason: {ref.reason}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={ref.status === 'SUCCEEDED' ? 'verified' : ref.status === 'REJECTED' ? 'danger' : 'pending'} size="sm">
                    {ref.status}
                  </Badge>
                  {ref.status === 'REQUESTED' && (
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busyId === ref.id}
                        onClick={() => void handleApproveRefund(ref.id)}
                      >
                        Approve &amp; Revoke
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={busyId === ref.id}
                        onClick={() => void handleRejectRefund(ref.id)}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Orders */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-3">
        <h3 className="text-base font-bold text-foreground m-0 flex items-center gap-2">
          <DollarSign size={16} /> Recent Marketplace Orders ({orders.length})
        </h3>
        {orders.length === 0 ? (
          <EmptyState title="No orders recorded yet" description="Completed Stripe checkouts will populate order & ledger records." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-bold">Order #</th>
                  <th className="py-2 pr-3 font-bold">Learner</th>
                  <th className="py-2 pr-3 font-bold">Total</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 font-bold">Date</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2 pr-3 font-mono font-semibold text-foreground">{o.orderNumber}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{o.learnerId}</td>
                    <td className="py-2 pr-3 font-bold text-foreground">
                      {formatMinor(o.totalAmountMinor, o.currency, o.currencyMinorUnit)}
                    </td>
                    <td className="py-2 pr-3">
                      <Badge variant={o.status === 'PAID' ? 'verified' : o.status === 'REFUNDED' || o.status === 'DISPUTED' ? 'danger' : 'pending'} size="sm">
                        {o.status}
                      </Badge>
                    </td>
                    <td className="py-2 text-muted-foreground">{new Date(o.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
