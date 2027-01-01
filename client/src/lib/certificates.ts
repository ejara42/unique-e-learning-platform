import { ICertificate, ICertificateBrandingSnapshot } from '../types';

export function getCertificateVerifyUrl(certificateNumber: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://edusphere.io';
  return `${origin}/verify/${encodeURIComponent(certificateNumber)}`;
}

/**
 * Builds an official LinkedIn "Add License or Certification" deep-link matching
 * the Coursera / Udemy one-click sharing experience.
 */
export function buildLinkedInCertificationUrl(
  certificate: Partial<ICertificate> & { certificateNumber: string },
  branding?: ICertificateBrandingSnapshot | null
): string {
  const issueDate = certificate.issueDate ? new Date(certificate.issueDate) : new Date();
  const validDate = !Number.isNaN(issueDate.getTime()) ? issueDate : new Date();
  const orgName =
    branding?.institutionName ||
    certificate.brandingSnapshot?.institutionName ||
    certificate.institutionName ||
    'EduSphere Marketplace';
  const certName =
    certificate.achievementTitle ||
    certificate.courseTitle ||
    'Course Completion Certificate';

  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: certName,
    organizationName: orgName,
    issueYear: String(validDate.getUTCFullYear()),
    issueMonth: String(validDate.getUTCMonth() + 1),
    certUrl: getCertificateVerifyUrl(certificate.certificateNumber),
    certId: certificate.certificateNumber,
  });

  return `https://www.linkedin.com/profile/add?${params.toString()}`;
}

export async function copyCertificateVerifyLink(certificateNumber: string): Promise<string> {
  const url = getCertificateVerifyUrl(certificateNumber);
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
  }
  return url;
}
