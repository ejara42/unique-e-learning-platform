import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { EarningsPayoutPanel } from './components/instructor/EarningsPayoutPanel';
import { FinancialTreasuryPanel } from './components/admin/FinancialTreasuryPanel';
import { MyCoursesPage } from './pages/MyCoursesPage';
import { api } from './api';

vi.mock('./api', () => ({
  getSocketBaseUrl: () => 'http://localhost:5000',
  getApiBaseUrl: () => '/api',
  getActiveTenantSlug: () => null,
  getSessionToken: () => 'test-jwt',
  api: {
    getMe: vi.fn(),
    getMyCourses: vi.fn(),
    getMyOrders: vi.fn(),
    getMyRefundRequests: vi.fn(),
    requestRefund: vi.fn(),
    getInstructorEarnings: vi.fn(),
    updateInstructorPayoutProfile: vi.fn(),
    requestInstructorPayout: vi.fn(),
    getAdminOrders: vi.fn(),
    getAdminRefunds: vi.fn(),
    approveAdminRefund: vi.fn(),
    rejectAdminRefund: vi.fn(),
    getAdminPayouts: vi.fn(),
    approveAdminPayout: vi.fn(),
    settleAdminPayout: vi.fn(),
    failAdminPayout: vi.fn(),
    updateAdminInstructorKyc: vi.fn(),
    getAdminReconciliation: vi.fn(),
    getNotifications: vi.fn().mockResolvedValue({ unreadCount: 0, notifications: [] }),
  },
}));

describe('Phase 7: Commerce, Balanced Journal, Refunds & Treasury UI', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  const renderWithProviders = (node: React.ReactElement) =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AppProvider>{node}</AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  it('EarningsPayoutPanel renders multi-bucket balances, masked account & updates encrypted profile', async () => {
    (api.getInstructorEarnings as any).mockResolvedValue({
      releasedCount: 1,
      balances: [
        {
          id: 'bal-1',
          instructorId: 'inst-7',
          currency: 'USD',
          currencyMinorUnit: 2,
          pendingClearanceMinor: 8500,
          availableMinor: 17000,
          reservedDisputeMinor: 0,
          payoutInFlightMinor: 0,
          deficitMinor: 0,
          lifetimeGrossMinor: 30000,
          lifetimeFeesMinor: 4500,
          lifetimeNetMinor: 25500,
          lifetimePaidOutMinor: 0,
        },
      ],
      recentLedger: [],
      heldItems: [
        {
          id: 'oi-held-1',
          orderId: 'order-1',
          courseId: 'c1',
          instructorId: 'inst-7',
          courseTitleSnapshot: 'Distributed Systems',
          currency: 'USD',
          unitAmountMinor: 10000,
          platformFeePctBps: 1500,
          platformFeeMinor: 1500,
          instructorNetMinor: 8500,
          clearanceReleaseAt: '2027-01-15T00:00:00.000Z',
          status: 'ACTIVE',
        },
      ],
      recentPayouts: [],
      payoutProfile: {
        id: 'pp-1',
        instructorId: 'inst-7',
        countryCode: 'ET',
        payoutMethod: 'BANK_TRANSFER_MANUAL',
        kycStatus: 'PENDING',
        kycDocumentAssetIds: [],
        destinationMasked: '****6789',
        encKeyVersion: 1,
        updatedAt: '2026-12-28T00:00:00.000Z',
      },
      policy: {
        platformFeePctBps: 1500,
        clearanceHoldDays: 14,
        minPayoutThresholdMinor: 5000,
      },
      capabilities: {
        buyerCheckout: {
          stripe: { implemented: true, configured: true, note: 'Stripe Checkout active' },
          ethiopianLocalPsps: {
            implemented: false,
            providers: ['Chapa', 'Telebirr', 'CBE Birr'],
            status: 'UNIMPLEMENTED_EXTERNAL_DEPENDENCY',
            note: 'Unimplemented',
          },
        },
        instructorPayouts: {
          stripeConnect: {
            implemented: false,
            status: 'UNIMPLEMENTED_NOT_SUPPORTED_IN_ETHIOPIA',
            note: 'Stripe Connect unavailable for ET',
          },
          bankTransferManual: {
            implemented: true,
            type: 'OFF_PLATFORM_TREASURY_WORKFLOW',
            note: 'Two-step Admin approval + off-platform bank settlement.',
          },
        },
      },
    });
    (api.updateInstructorPayoutProfile as any).mockResolvedValue({
      message: 'Saved',
      profile: {
        id: 'pp-1',
        instructorId: 'inst-7',
        countryCode: 'ET',
        payoutMethod: 'BANK_TRANSFER_MANUAL',
        kycStatus: 'PENDING',
        kycDocumentAssetIds: [],
        destinationMasked: '****9999',
        encKeyVersion: 1,
        updatedAt: new Date().toISOString(),
      },
    });

    renderWithProviders(<EarningsPayoutPanel />);

    expect(await screen.findByText(/Earnings, Ledger & Payout Treasury/i)).toBeTruthy();
    expect(screen.getByText(/\$170\.00/)).toBeTruthy();
    expect(screen.getAllByText(/\$85\.00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\*\*\*\*6789/)).toBeTruthy();
    expect(screen.getByText(/KYC: PENDING/i)).toBeTruthy();

    const submitPayoutBtn = screen.getByRole('button', { name: /Submit Payout Request/i }) as HTMLButtonElement;
    expect(submitPayoutBtn.disabled).toBe(true);

    fireEvent.change(screen.getByPlaceholderText(/Legal full name on account/i), {
      target: { value: 'Abebe Bikila' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Commercial Bank of Ethiopia/i), {
      target: { value: 'Commercial Bank of Ethiopia' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Entered digits are encrypted/i), {
      target: { value: '1000234569999' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Encrypt & Save Bank Destination/i }));

    await waitFor(() => {
      expect(api.updateInstructorPayoutProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          payoutMethod: 'BANK_TRANSFER_MANUAL',
          accountHolderName: 'Abebe Bikila',
          bankName: 'Commercial Bank of Ethiopia',
        })
      );
    });
  });

  it('MyCoursesPage displays purchase receipts and allows refund submission', async () => {
    (api.getMe as any).mockResolvedValue({
      id: 'learner-7',
      fullName: 'Learner Seven',
      email: 'learner7@edusphere.edu',
      activeRole: 'LEARNER',
      authorizedRoles: ['LEARNER'],
    });
    (api.getMyCourses as any).mockResolvedValue({ enrollments: [] });
    (api.getMyOrders as any).mockResolvedValue({
      totalOrders: 1,
      orders: [
        {
          id: 'order-77',
          orderNumber: 'ORD-20261229-777',
          learnerId: 'learner-7',
          currency: 'USD',
          currencyMinorUnit: 2,
          subtotalMinor: 4900,
          discountMinor: 0,
          taxMinor: 0,
          totalAmountMinor: 4900,
          status: 'PAID',
          paymentProvider: 'STRIPE',
          paidAt: '2026-12-28T00:00:00.000Z',
          createdAt: '2026-12-28T00:00:00.000Z',
          items: [
            {
              id: 'oi-77',
              orderId: 'order-77',
              courseId: 'course-77',
              instructorId: 'inst-7',
              courseTitleSnapshot: 'Cloud Native Security',
              currency: 'USD',
              unitAmountMinor: 4900,
              platformFeePctBps: 1500,
              platformFeeMinor: 735,
              instructorNetMinor: 4165,
              status: 'ACTIVE',
            },
          ],
        },
      ],
    });
    (api.getMyRefundRequests as any).mockResolvedValue({ refunds: [] });
    (api.requestRefund as any).mockResolvedValue({
      message: 'Refund request submitted',
      refund: { id: 'ref-77', status: 'REQUESTED' },
    });

    renderWithProviders(<MyCoursesPage />);

    expect(await screen.findByText(/ORD-20261229-777/i)).toBeTruthy();
    expect(screen.getByText(/Cloud Native Security/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Request Refund/i }));
    fireEvent.change(screen.getByPlaceholderText(/Describe why you are requesting a refund/i), {
      target: { value: 'Purchased wrong course level by mistake.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Refund Request/i }));

    await waitFor(() => {
      expect(api.requestRefund).toHaveBeenCalledWith({
        orderId: 'order-77',
        orderItemId: 'oi-77',
        reason: 'Purchased wrong course level by mistake.',
      });
    });
  });

  it('FinancialTreasuryPanel shows zero-mismatch reconciliation and two-step payout controls', async () => {
    (api.getAdminOrders as any).mockResolvedValue({ orders: [], total: 0 });
    (api.getAdminRefunds as any).mockResolvedValue({ refunds: [], total: 0 });
    (api.getAdminPayouts as any).mockResolvedValue({
      total: 1,
      profiles: [
        {
          id: 'pp-1',
          instructorId: 'inst-7',
          countryCode: 'ET',
          payoutMethod: 'BANK_TRANSFER_MANUAL',
          kycStatus: 'PENDING',
          kycDocumentAssetIds: [],
          destinationMasked: '****6789',
          encKeyVersion: 1,
          updatedAt: '2026-12-28T00:00:00.000Z',
        },
      ],
      payouts: [
        {
          id: 'pay-99',
          instructorId: 'inst-7',
          currency: 'USD',
          amountMinor: 10000,
          method: 'BANK_TRANSFER_MANUAL',
          status: 'APPROVED',
          destinationMasked: '****6789',
          requestedBy: 'inst-7',
          requestedAt: '2026-12-28T00:00:00.000Z',
        },
      ],
    });
    (api.getAdminReconciliation as any).mockResolvedValue({
      checkedCount: 2,
      mismatchCount: 0,
      mismatches: [],
      checkedAt: '2026-12-29T00:00:00.000Z',
    });
    (api.settleAdminPayout as any).mockResolvedValue({
      message: 'Settled',
      payout: { id: 'pay-99', status: 'PAID' },
    });

    renderWithProviders(<FinancialTreasuryPanel />);

    expect(await screen.findByText(/0 mismatches \(balanced journal verified\)/i)).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/Bank wire ref/i), {
      target: { value: 'CBE-WIRE-2026-901' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Step 2: Settle Paid/i }));

    await waitFor(() => {
      expect(api.settleAdminPayout).toHaveBeenCalledWith('pay-99', {
        settlementReference: 'CBE-WIRE-2026-901',
      });
    });
  });
});
