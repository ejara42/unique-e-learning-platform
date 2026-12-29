import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { IInstructorBalance, IInstructorEarningsResponse } from '../../types';
import { Badge, Button, EmptyState, LoadingState, StatCard } from '../ui';
import { AlertTriangle, Building2, Clock, DollarSign, Lock, RefreshCw, Send, ShieldCheck, Wallet } from 'lucide-react';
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

export const EarningsPayoutPanel: React.FC = () => {
  const [data, setData] = useState<IInstructorEarningsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [requestingPayout, setRequestingPayout] = useState(false);

  const [countryCode, setCountryCode] = useState('ET');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumberOrIban, setAccountNumberOrIban] = useState('');
  const [routingOrSwift, setRoutingOrSwift] = useState('');

  const [payoutCurrency, setPayoutCurrency] = useState('USD');
  const [payoutAmountMajor, setPayoutAmountMajor] = useState('50.00');

  const loadEarnings = async () => {
    setLoading(true);
    try {
      const res = await api.getInstructorEarnings();
      setData(res);
      if (res.payoutProfile?.countryCode) {
        setCountryCode(res.payoutProfile.countryCode);
      }
      if (res.balances?.length > 0) {
        setPayoutCurrency(res.balances[0].currency);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load earnings ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEarnings();
  }, []);

  const primaryBalance: IInstructorBalance = data?.balances?.[0] || {
    id: 'default',
    instructorId: '',
    currency: 'USD',
    currencyMinorUnit: 2,
    pendingClearanceMinor: 0,
    availableMinor: 0,
    reservedDisputeMinor: 0,
    payoutInFlightMinor: 0,
    deficitMinor: 0,
    lifetimeGrossMinor: 0,
    lifetimeFeesMinor: 0,
    lifetimeNetMinor: 0,
    lifetimePaidOutMinor: 0,
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountHolderName.trim() || !bankName.trim() || accountNumberOrIban.trim().length < 4) {
      toast.error('Please enter account holder name, bank name, and a valid account number or IBAN.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await api.updateInstructorPayoutProfile({
        countryCode: countryCode.trim().toUpperCase(),
        payoutMethod: 'BANK_TRANSFER_MANUAL',
        accountHolderName: accountHolderName.trim(),
        bankName: bankName.trim(),
        accountNumberOrIban: accountNumberOrIban.trim(),
        routingOrSwift: routingOrSwift.trim() || undefined,
      });
      toast.success(res.message || 'Encrypted bank details saved for KYC verification.');
      setAccountNumberOrIban('');
      setRoutingOrSwift('');
      await loadEarnings();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update payout profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number.parseFloat(payoutAmountMajor);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      toast.error('Enter a valid positive payout amount.');
      return;
    }
    const factor = Math.pow(10, primaryBalance.currencyMinorUnit || 2);
    const amountMinor = Math.round(numeric * factor);

    setRequestingPayout(true);
    try {
      const res = await api.requestInstructorPayout({
        currency: payoutCurrency,
        amountMinor,
        method: 'BANK_TRANSFER_MANUAL',
      });
      toast.success(res.message || 'Payout request submitted.');
      await loadEarnings();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to submit payout request.');
    } finally {
      setRequestingPayout(false);
    }
  };

  if (loading && !data) {
    return <LoadingState message="Loading balanced ledger & payout history..." rows={3} />;
  }

  const profile = data?.payoutProfile;
  const kycVerified = profile?.kycStatus === 'VERIFIED';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-foreground m-0">Earnings, Ledger &amp; Payout Treasury</h2>
          <p className="text-sm text-muted-foreground mt-1 m-0">
            14-day clearance hold protects against refunds &amp; chargebacks. Bank transfers follow two-step Admin approval &amp; manual treasury settlement.
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => void loadEarnings()} icon={<RefreshCw size={14} />}>
          Refresh Balances
        </Button>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Available for Payout"
          value={formatMinor(primaryBalance.availableMinor, primaryBalance.currency, primaryBalance.currencyMinorUnit)}
          subtext={`Cleared (${primaryBalance.currency})`}
          icon={<Wallet size={20} />}
          color="teal"
        />
        <StatCard
          label="Pending Clearance"
          value={formatMinor(primaryBalance.pendingClearanceMinor, primaryBalance.currency, primaryBalance.currencyMinorUnit)}
          subtext={`${data?.policy?.clearanceHoldDays ?? 14}-day holding period`}
          icon={<Clock size={20} />}
          color="warning"
        />
        <StatCard
          label="Payouts In Flight"
          value={formatMinor(primaryBalance.payoutInFlightMinor, primaryBalance.currency, primaryBalance.currencyMinorUnit)}
          subtext="Approved awaiting bank settlement"
          icon={<Building2 size={20} />}
          color="primary"
        />
        <StatCard
          label="Lifetime Net Earned"
          value={formatMinor(primaryBalance.lifetimeNetMinor, primaryBalance.currency, primaryBalance.currencyMinorUnit)}
          subtext={`Paid out: ${formatMinor(primaryBalance.lifetimePaidOutMinor, primaryBalance.currency, primaryBalance.currencyMinorUnit)}`}
          icon={<DollarSign size={20} />}
          color="indigo"
        />
      </div>

      {primaryBalance.deficitMinor > 0 && (
        <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 p-4 flex items-start gap-3 text-sm text-red-800 dark:text-red-200">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div>
            <strong>Refund / Chargeback Deficit ({formatMinor(primaryBalance.deficitMinor, primaryBalance.currency, primaryBalance.currencyMinorUnit)}):</strong>{' '}
            A refund occurred after earnings cleared or paid out. New earnings will automatically offset this balance.
          </div>
        </div>
      )}

      {/* Rail Capabilities Notice */}
      {data?.capabilities && (
        <div className="rounded-xl border border-blue-200/70 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 p-4 text-xs text-blue-900 dark:text-sky-200 flex items-start gap-2.5">
          <ShieldCheck size={16} className="shrink-0 mt-0.5 text-blue-600 dark:text-sky-400" />
          <div>
            <strong>Supported Settlement Rail:</strong> {data.capabilities.instructorPayouts.bankTransferManual.note}{' '}
            <span className="opacity-80">({data.capabilities.instructorPayouts.stripeConnect.note})</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Encrypted Payout Profile Form */}
        <form onSubmit={handleSaveProfile} className="bg-card rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock size={16} className="text-blue-600 dark:text-sky-400" />
              <h3 className="text-base font-bold text-foreground m-0">Bank Payout Destination (AES-256-GCM)</h3>
            </div>
            {profile ? (
              <Badge
                variant={
                  profile.kycStatus === 'VERIFIED'
                    ? 'verified'
                    : profile.kycStatus === 'REJECTED'
                      ? 'danger'
                      : 'pending'
                }
                size="sm"
              >
                KYC: {profile.kycStatus}
              </Badge>
            ) : (
              <Badge variant="neutral" size="sm">Not Configured</Badge>
            )}
          </div>

          {profile && (
            <div className="rounded-xl bg-surface-subtle border border-border px-3.5 py-2.5 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
              <span>
                Active Masked Account: <strong className="text-foreground font-mono">{profile.destinationMasked}</strong> ({profile.countryCode})
              </span>
              <span>Key v{profile.encKeyVersion}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">Country (ISO-2)</label>
              <input
                type="text"
                maxLength={2}
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                className="w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground"
                placeholder="ET or US"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">Account Holder Name</label>
              <input
                type="text"
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground"
                placeholder="Legal full name on account"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">Bank Name</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground"
                placeholder="e.g. Commercial Bank of Ethiopia"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">SWIFT / Routing Code (Optional)</label>
              <input
                type="text"
                value={routingOrSwift}
                onChange={(e) => setRoutingOrSwift(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground"
                placeholder="CBETETAA"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">Account Number or IBAN (Stored Encrypted)</label>
            <input
              type="password"
              value={accountNumberOrIban}
              onChange={(e) => setAccountNumberOrIban(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground font-mono"
              placeholder="Entered digits are encrypted immediately with AES-256-GCM"
              required
            />
          </div>

          <Button type="submit" variant="primary" size="md" isLoading={savingProfile} icon={<Lock size={14} />}>
            Encrypt &amp; Save Bank Destination
          </Button>
        </form>

        {/* Manual Payout Request Card */}
        <form onSubmit={handleRequestPayout} className="bg-card rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-foreground m-0">Request Manual Bank Payout</h3>
            <Badge variant="neutral" size="sm">
              Min {formatMinor(data?.policy?.minPayoutThresholdMinor || 5000, payoutCurrency, primaryBalance.currencyMinorUnit)}
            </Badge>
          </div>

          {!kycVerified && (
            <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              Payouts unlock after your bank profile receives administrator KYC verification (`VERIFIED`).
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">Currency</label>
              <input
                type="text"
                maxLength={3}
                value={payoutCurrency}
                onChange={(e) => setPayoutCurrency(e.target.value.toUpperCase())}
                className="w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">Amount ({payoutCurrency})</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={payoutAmountMajor}
                onChange={(e) => setPayoutAmountMajor(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground"
                required
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!kycVerified || primaryBalance.availableMinor <= 0}
            isLoading={requestingPayout}
            icon={<Send size={14} />}
          >
            Submit Payout Request
          </Button>

          {/* Held Order Items Preview */}
          <div className="border-t border-border pt-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-2">
              Held Sales Awaiting Clearance ({data?.heldItems?.length || 0})
            </h4>
            {!data?.heldItems?.length ? (
              <p className="text-xs text-muted-foreground m-0">No sales currently in 14-day clearance hold.</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {data.heldItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-xs py-1.5 border-b border-border/60 last:border-0">
                    <span className="font-semibold text-foreground truncate pr-2">{item.courseTitleSnapshot}</span>
                    <span className="text-muted-foreground whitespace-nowrap">
                      +{formatMinor(item.instructorNetMinor, item.currency)} ·{' '}
                      {item.clearanceReleaseAt ? new Date(item.clearanceReleaseAt).toLocaleDateString() : 'Held'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      </div>

      {/* Payout Requests History */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-xs">
        <h3 className="text-base font-bold text-foreground mb-3">Payout Requests &amp; Settlement History</h3>
        {!data?.recentPayouts?.length ? (
          <EmptyState
            title="No payouts requested yet"
            description="Once cleared funds meet the minimum threshold and your KYC is verified, payout requests will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-bold">Date</th>
                  <th className="py-2 pr-3 font-bold">Amount</th>
                  <th className="py-2 pr-3 font-bold">Destination</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 font-bold">Bank Reference</th>
                </tr>
              </thead>
              <tbody>
                {data.recentPayouts.map((p) => (
                  <tr key={p.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3 text-muted-foreground">{new Date(p.requestedAt).toLocaleDateString()}</td>
                    <td className="py-2.5 pr-3 font-bold text-foreground">{formatMinor(p.amountMinor, p.currency)}</td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-muted-foreground">{p.destinationMasked}</td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={p.status === 'PAID' ? 'verified' : p.status === 'FAILED' || p.status === 'REJECTED' ? 'danger' : 'pending'}
                        size="sm"
                      >
                        {p.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 font-mono text-xs text-muted-foreground">{p.settlementReference || '—'}</td>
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
