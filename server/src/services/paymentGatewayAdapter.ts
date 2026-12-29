import { PaymentRailUnimplementedError } from '../errors';

export interface PaymentRailCapabilities {
  buyerCheckout: {
    stripe: {
      implemented: boolean;
      configured: boolean;
      note: string;
    };
    ethiopianLocalPsps: {
      implemented: boolean;
      providers: string[];
      status: 'UNIMPLEMENTED_EXTERNAL_DEPENDENCY';
      note: string;
    };
  };
  instructorPayouts: {
    stripeConnect: {
      implemented: boolean;
      status: 'UNIMPLEMENTED_NOT_SUPPORTED_IN_ETHIOPIA';
      note: string;
    };
    bankTransferManual: {
      implemented: boolean;
      type: 'OFF_PLATFORM_TREASURY_WORKFLOW';
      note: string;
    };
  };
}

export interface IPayoutRailAdapter {
  readonly method: 'BANK_TRANSFER_MANUAL' | 'STRIPE_CONNECT';
  initiateAutomatedDisbursement(): Promise<never>;
}

export class UnimplementedStripeConnectAdapter implements IPayoutRailAdapter {
  public readonly method = 'STRIPE_CONNECT' as const;

  async initiateAutomatedDisbursement(): Promise<never> {
    throw new PaymentRailUnimplementedError(
      'STRIPE_CONNECT automated payouts are not implemented and Stripe does not support Ethiopia (ET) as a payout country. Use BANK_TRANSFER_MANUAL off-platform treasury settlement instead.'
    );
  }
}

export class UnimplementedEthiopianPspAdapter {
  public readonly providers = ['CHAPA', 'TELEBIRR', 'CBE_BIRR'] as const;

  async createPaymentSession(): Promise<never> {
    throw new PaymentRailUnimplementedError(
      'Domestic Ethiopian payment gateways (Chapa, Telebirr, CBE Birr) are not implemented in this runtime.'
    );
  }
}

export const stripeConnectAdapter = new UnimplementedStripeConnectAdapter();
export const ethiopianPspAdapter = new UnimplementedEthiopianPspAdapter();

export function getPaymentRailCapabilities(): PaymentRailCapabilities {
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  const stripeConfigured = Boolean(
    stripeKey && stripeKey !== 'sk_test_edusphere_local_tests_only'
  );

  return {
    buyerCheckout: {
      stripe: {
        implemented: true,
        configured: stripeConfigured,
        note: 'Available when platform merchant account operates in a Stripe-supported jurisdiction.',
      },
      ethiopianLocalPsps: {
        implemented: false,
        providers: ['Chapa', 'Telebirr', 'CBE Birr'],
        status: 'UNIMPLEMENTED_EXTERNAL_DEPENDENCY',
        note: 'Local Ethiopian buyer payment adapters require separate commercial PSP onboarding and webhook adapters.',
      },
    },
    instructorPayouts: {
      stripeConnect: {
        implemented: false,
        status: 'UNIMPLEMENTED_NOT_SUPPORTED_IN_ETHIOPIA',
        note: 'Automated Stripe Connect transfers are unimplemented and unavailable for Ethiopia.',
      },
      bankTransferManual: {
        implemented: true,
        type: 'OFF_PLATFORM_TREASURY_WORKFLOW',
        note: 'Manual two-step Admin Approve -> Off-platform bank/treasury transfer -> Admin Settle ledger workflow (requires external banking, KYC, tax & NBE FX compliance).',
      },
    },
  };
}
