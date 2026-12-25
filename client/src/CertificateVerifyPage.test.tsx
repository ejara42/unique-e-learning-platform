import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { CertificateVerifyPage } from './pages/CertificateVerifyPage';
import { AppProvider } from './context/AppContext';
import { api } from './api';

vi.mock('./api', () => ({
  api: {
    verifyCertificate: vi.fn(),
    getMe: vi.fn(),
  },
}));

describe('CertificateVerifyPage', () => {
  const testId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const testCertificateNumber = `EDU-TEST-${testId}`;
  const testLearnerName = `Test Learner ${testId}`;
  const mockValidCertificate = {
    id: `cert-${testId}`,
    certificateNumber: testCertificateNumber,
    studentName: testLearnerName,
    learnerName: testLearnerName,
    courseTitle: `Test Course ${testId}`,
    institutionName: `Test Institution ${testId}`,
    issueDate: '2026-03-15T00:00:00Z',
    verificationHash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getMe).mockResolvedValue({ user: {} as any });
  });

  const renderVerifyPage = () => {
    return render(
      <MemoryRouter initialEntries={['/verify-certificate']}>
        <AppProvider>
          <CertificateVerifyPage />
        </AppProvider>
      </MemoryRouter>
    );
  };

  it('renders credential verification portal with clean input field and no demo codes', () => {
    renderVerifyPage();

    expect(screen.getByText('Get Certificate & Credential Verification')).toBeInTheDocument();
    expect(screen.getByText(/Public Cryptographic Credential Ledger/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Enter unique Certificate Code/i);
    expect(input).toBeInTheDocument();
    expect((input as HTMLInputElement).value).toBe('');

    // Confirms demo codes are not hardcoded
    expect(screen.queryByText(/EDU-2026-X89K-4921/i)).not.toBeInTheDocument();
  });

  it('verifies a valid certificate code and renders authentic diploma details', async () => {
    vi.mocked(api.verifyCertificate).mockResolvedValueOnce({
      valid: true,
      message: 'Official diploma authenticated successfully.',
      certificate: mockValidCertificate as any,
    });

    renderVerifyPage();

    const input = screen.getByPlaceholderText(/Enter unique Certificate Code/i);
    const verifyBtn = screen.getByRole('button', { name: /Verify Credential/i });

    fireEvent.change(input, { target: { value: testCertificateNumber } });
    fireEvent.click(verifyBtn);

    expect(await screen.findByText(/Verified Official Credential • Cryptographically Authenticated/i)).toBeInTheDocument();
    expect(screen.getByText(testLearnerName)).toBeInTheDocument();
    expect(screen.getByText(`Test Course ${testId}`)).toBeInTheDocument();
    expect(screen.getByText(testCertificateNumber)).toBeInTheDocument();
  });

  it('displays verification failure alert when invalid certificate code is queried', async () => {
    vi.mocked(api.verifyCertificate).mockResolvedValueOnce({
      valid: false,
      message: 'Certificate ID could not be located in the national registry ledger.',
      certificate: null as any,
    });

    renderVerifyPage();

    const input = screen.getByPlaceholderText(/Enter unique Certificate Code/i);
    const verifyBtn = screen.getByRole('button', { name: /Verify Credential/i });

    fireEvent.change(input, { target: { value: 'FAKE-NONEXISTENT-CODE' } });
    fireEvent.click(verifyBtn);

    expect(await screen.findByText('Credential Verification Failed')).toBeInTheDocument();
    expect(
      screen.getByText('Certificate ID could not be located in the national registry ledger.')
    ).toBeInTheDocument();
  });

  it('displays dynamic institution branding without hardcoded generic Ministry or National Board labels', async () => {
    vi.mocked(api.verifyCertificate).mockResolvedValueOnce({
      valid: true,
      status: 'VALID',
      certificate: {
        id: 'cert-inst-1',
        certificateNumber: 'EDU-2026-JIMA-4421',
        verificationHash: 'hash-jima-4421',
        tenantId: 'tenant-jima',
        learnerName: 'Bontu Tadesse',
        courseId: 'c-jima-1',
        courseTitle: 'Biomedical Systems Engineering',
        institutionName: 'Jimma University',
        issueDate: '2026-12-15T00:00:00.000Z',
        gradePercentage: 95,
        qrCodeData: 'https://ju.edu.et/verify/EDU-2026-JIMA-4421',
        status: 'VALID',
        type: 'ACHIEVEMENT',
        brandingSnapshot: {
          institutionName: 'Jimma University',
          logoUrl: 'https://cdn.edusphere.io/ju-logo.png',
          sealImageUrl: 'https://cdn.edusphere.io/ju-seal.png',
          primaryColor: '#047857',
          secondaryColor: '#064E3B',
          portalTagline: 'We are in the Community',
          signatoryName: 'Prof. Jemal Abafita',
          signatoryTitle: 'University President',
        },
      },
      message: 'Verified',
    });

    renderVerifyPage();

    const input = screen.getByPlaceholderText(/Enter unique Certificate Code/i);
    fireEvent.change(input, { target: { value: 'EDU-2026-JIMA-4421' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify Credential/i }));

    expect(await screen.findByText('Bontu Tadesse')).toBeInTheDocument();
    expect(screen.getByText('Jimma University')).toBeInTheDocument();
    expect(screen.getByText('Prof. Jemal Abafita')).toBeInTheDocument();
    expect(screen.getByText('University President')).toBeInTheDocument();
    expect(screen.getByAltText('Jimma University logo')).toHaveAttribute('src', 'https://cdn.edusphere.io/ju-logo.png');
    expect(screen.getByAltText('Official institutional seal')).toHaveAttribute('src', 'https://cdn.edusphere.io/ju-seal.png');
    expect(screen.queryByText(/MINISTRY OF EDUCATION/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/National Board/i)).not.toBeInTheDocument();
  });

  it('displays REVOKED status banner, watermark, reason, and disables active PDF download on revoked certificates', async () => {
    vi.mocked(api.verifyCertificate).mockResolvedValueOnce({
      valid: false,
      status: 'REVOKED',
      certificate: {
        id: 'cert-rev-1',
        certificateNumber: 'EDU-2026-REV-0001',
        verificationHash: 'hash-revoked-0001',
        tenantId: 'tenant-alpha',
        learnerName: 'Dawit Kebede',
        courseId: 'c-rev-1',
        courseTitle: 'Network Architecture',
        institutionName: 'Bahir Dar University',
        issueDate: '2026-12-01T00:00:00.000Z',
        gradePercentage: 88,
        qrCodeData: 'https://bdu.edu.et/verify/EDU-2026-REV-0001',
        status: 'REVOKED',
        revocationReason: 'Academic integrity violation',
      },
      message: 'This certificate was REVOKED',
    });

    renderVerifyPage();

    const input = screen.getByPlaceholderText(/Enter unique Certificate Code/i);
    fireEvent.change(input, { target: { value: 'EDU-2026-REV-0001' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify Credential/i }));

    expect(await screen.findByText(/Credential Revoked • This certificate is no longer valid/i)).toBeInTheDocument();
    expect(screen.getByText(/Academic integrity violation/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Download PDF/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Verified Official Credential • Cryptographically Authenticated/i)).not.toBeInTheDocument();
  });
});
