import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { CertificateVerifyPage } from './pages/CertificateVerifyPage';
import { buildLinkedInCertificationUrl } from './lib/certificates';
import { api } from './api';

vi.mock('./api', () => ({
  getSocketBaseUrl: () => 'http://localhost:5000',
  getApiBaseUrl: () => '/api',
  api: {
    verifyCertificate: vi.fn(),
    downloadCertificatePdf: vi.fn(),
  },
}));

describe('Udemy & Coursera Certificate Workflow (/verify/:code)', () => {
  const sampleCertificate = {
    id: 'cert-101',
    certificateNumber: 'EDU-2027-ABCD-1234',
    verificationHash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    learnerName: 'Selamawit Bekele',
    courseId: 'course-101',
    courseTitle: 'Distributed Cloud Architecture',
    institutionName: 'EduSphere Marketplace',
    brandingSnapshot: {
      institutionName: 'EduSphere Marketplace',
      primaryColor: '#1D4ED8',
      secondaryColor: '#0F172A',
      signatoryName: 'Dr. Tesfaye Alemu',
      signatoryTitle: 'Lead Course Instructor',
    },
    issueDate: '2027-01-01T10:00:00.000Z',
    gradePercentage: 94,
    qrCodeData: 'https://edusphere.io/verify/EDU-2027-ABCD-1234',
    status: 'VALID' as const,
    type: 'ACHIEVEMENT' as const,
    achievementTitle: 'Certificate of Academic Excellence with Distinction',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderVerify = (path = '/verify/EDU-2027-ABCD-1234') =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/verify/:code" element={<CertificateVerifyPage />} />
          <Route path="/courses" element={<div>Marketplace Catalog</div>} />
          <Route path="/" element={<div>Landing Home</div>} />
        </Routes>
      </MemoryRouter>
    );

  it('renders verified credential details with PDF download, Copy Share Link, and Add to LinkedIn (no search box)', async () => {
    vi.mocked(api.verifyCertificate).mockResolvedValueOnce({
      valid: true,
      status: 'VALID',
      certificate: sampleCertificate,
      branding: sampleCertificate.brandingSnapshot,
      message: 'Official Authenticated Credential issued by EduSphere Marketplace.',
    });

    renderVerify();

    expect(await screen.findByText('Verified Course Certificate')).toBeInTheDocument();
    expect(screen.getByText('Selamawit Bekele')).toBeInTheDocument();
    expect(screen.getByText('Distributed Cloud Architecture')).toBeInTheDocument();
    expect(screen.getByText('EDU-2027-ABCD-1234')).toBeInTheDocument();
    expect(screen.getByText(/SHA-256: 0123456789abcdef/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download Official PDF/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy Share Link/i })).toBeInTheDocument();
    const linkedInLink = screen.getByRole('link', { name: /Add to LinkedIn/i });
    expect(linkedInLink.getAttribute('href')).toContain('linkedin.com/profile/add');
    expect(linkedInLink.getAttribute('href')).toContain('EDU-2027-ABCD-1234');
    // Read-only credential view must not show a manual code lookup textbox
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows REVOKED banner, watermark, revocation date/reason, and hides Add to LinkedIn for revoked credentials', async () => {
    vi.mocked(api.verifyCertificate).mockResolvedValueOnce({
      valid: false,
      status: 'REVOKED',
      certificate: {
        ...sampleCertificate,
        status: 'REVOKED',
        revocationReason: 'Academic integrity review',
        revokedAt: '2027-01-02T12:00:00.000Z',
      },
      branding: sampleCertificate.brandingSnapshot,
      message: 'This certificate was REVOKED on safety/academic grounds. Reason: Academic integrity review',
    });

    renderVerify();

    expect(await screen.findByText('Revoked Credential')).toBeInTheDocument();
    expect(screen.getAllByText('REVOKED').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Reason: Academic integrity review/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Revoked on January 2, 2027/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Add to LinkedIn/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download Official PDF/i })).toBeInTheDocument();
  });

  it('renders clean not-found view for invalid certificate codes', async () => {
    vi.mocked(api.verifyCertificate).mockRejectedValueOnce(
      Object.assign(new Error('Certificate not found.'), { status: 404 })
    );

    renderVerify('/verify/INVALID-CODE');

    expect(await screen.findByText('Certificate Not Found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Browse Marketplace/i }));
    await waitFor(() => {
      expect(screen.getByText('Marketplace Catalog')).toBeInTheDocument();
    });
  });

  it('builds valid LinkedIn certification deep-link URLs', () => {
    const url = buildLinkedInCertificationUrl(sampleCertificate);
    expect(url).toContain('startTask=CERTIFICATION_NAME');
    expect(url).toContain('certId=EDU-2027-ABCD-1234');
    expect(url).toContain('issueYear=2027');
    expect(url).toContain('issueMonth=1');
  });
});
