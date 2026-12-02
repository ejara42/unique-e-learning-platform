import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { ICertificate, ITenant } from '../types';

export interface CertificatePdfOptions {
  certificate: ICertificate;
  tenant?: ITenant | null;
  verifyUrl: string;
}

/**
 * Generates an official A4 landscape PDF certificate containing institutional
 * customization (colors, signatory, seal label), cryptographic SHA-256 hash,
 * and an embedded scannable verification QR code.
 */
export async function generateCertificatePdfBuffer(options: CertificatePdfOptions): Promise<Buffer> {
  const { certificate, tenant, verifyUrl } = options;
  const primaryColor = /^#[0-9A-Fa-f]{6}$/.test(tenant?.branding?.primaryColor || '')
    ? tenant!.branding.primaryColor
    : '#1D4ED8';
  const secondaryColor = /^#[0-9A-Fa-f]{6}$/.test(tenant?.branding?.secondaryColor || '')
    ? tenant!.branding.secondaryColor
    : '#0F172A';

  const qrPngBuffer = await QRCode.toBuffer(verifyUrl, {
    type: 'png',
    width: 180,
    margin: 1,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 36, bottom: 36, left: 42, right: 42 },
      info: {
        Title: `EduSphere Certificate - ${certificate.certificateNumber}`,
        Author: certificate.institutionName || tenant?.name || 'EduSphere Academy',
        Subject: certificate.courseTitle,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    // Outer frame & accent border
    doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(3).stroke(primaryColor);
    doc.rect(26, 26, pageWidth - 52, pageHeight - 52).lineWidth(1).stroke('#CBD5E1');

    // Top Header Banner Strip
    doc.rect(26, 26, pageWidth - 52, 54).fill(secondaryColor);

    const instTitle = certificate.institutionName || tenant?.name || 'EduSphere Accredited Institution';
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(15)
      .text(instTitle.toUpperCase(), 48, 43, { width: pageWidth - 260 });

    doc
      .fillColor('#93C5FD')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(
        certificate.status === 'REVOKED' ? 'REVOKED CREDENTIAL' : 'CRYPTOGRAPHICALLY VERIFIED',
        pageWidth - 230,
        46,
        { width: 180, align: 'right' }
      );

    // Portal tagline if customized
    if (tenant?.branding?.portalTagline) {
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(9.5)
        .text(tenant.branding.portalTagline, 48, 92, { width: pageWidth - 96, align: 'center' });
    }

    // Main Credential Heading
    const isAchievement = certificate.type === 'ACHIEVEMENT';
    const headingText = isAchievement
      ? (certificate.achievementTitle || 'CERTIFICATE OF ACADEMIC EXCELLENCE')
      : 'CERTIFICATE OF COURSE COMPLETION';

    doc
      .fillColor(isAchievement ? '#B45309' : primaryColor)
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(headingText.toUpperCase(), 48, 122, { width: pageWidth - 96, align: 'center' });

    doc
      .fillColor('#475569')
      .font('Helvetica-Oblique')
      .fontSize(12)
      .text('This is to officially certify that', 48, 152, { width: pageWidth - 96, align: 'center' });

    // Learner Full Name
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(32)
      .text(certificate.learnerName || 'Academic Scholar', 48, 178, { width: pageWidth - 96, align: 'center' });

    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(11.5)
      .text(
        'has successfully fulfilled all prescribed academic coursework, assessments, and institutional standards for',
        110,
        226,
        { width: pageWidth - 220, align: 'center' }
      );

    // Course / Program Title
    doc
      .fillColor('#1E293B')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text(certificate.courseTitle, 64, 260, { width: pageWidth - 128, align: 'center' });

    // Metadata Box
    const boxY = 312;
    doc.roundedRect(54, boxY, pageWidth - 108, 62, 6).fillAndStroke('#F8FAFC', '#E2E8F0');

    const issueFormatted = (() => {
      try {
        return new Date(certificate.issueDate).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });
      } catch {
        return String(certificate.issueDate);
      }
    })();

    const colW = (pageWidth - 140) / 4;
    const cols = [
      { label: 'CREDENTIAL ID', value: certificate.certificateNumber },
      { label: 'ISSUE DATE', value: issueFormatted },
      { label: 'SCORE ACHIEVED', value: `${certificate.gradePercentage}%` },
      { label: 'CREDENTIAL STATUS', value: certificate.status },
    ];

    cols.forEach((col, i) => {
      const x = 72 + i * colW;
      doc
        .fillColor('#64748B')
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(col.label, x, boxY + 14, { width: colW - 8 });
      doc
        .fillColor(i === 0 ? primaryColor : '#0F172A')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(col.value, x, boxY + 29, { width: colW - 8 });
    });

    // Signatures + QR Footer
    const footerY = 408;
    const signatoryName = tenant?.branding?.signatoryName || 'Authorized Academic Director';
    const signatoryTitle = tenant?.branding?.signatoryTitle || instTitle;

    doc
      .fillColor('#0F172A')
      .font('Helvetica-BoldOblique')
      .fontSize(13)
      .text(signatoryName, 64, footerY + 18, { width: 220 });
    doc.moveTo(64, footerY + 38).lineTo(274, footerY + 38).lineWidth(1).stroke('#94A3B8');
    doc
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(9)
      .text(signatoryTitle, 64, footerY + 44, { width: 220 });

    // QR Code Centered
    const qrX = pageWidth / 2 - 42;
    doc.image(qrPngBuffer, qrX, footerY - 8, { width: 84, height: 84 });
    doc
      .fillColor('#64748B')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text('SCAN TO VERIFY', qrX - 15, footerY + 80, { width: 114, align: 'center' });

    // Right Signature
    doc
      .fillColor('#0F172A')
      .font('Helvetica-BoldOblique')
      .fontSize(13)
      .text('National Accreditation Seal', pageWidth - 284, footerY + 18, { width: 220, align: 'right' });
    doc.moveTo(pageWidth - 274, footerY + 38).lineTo(pageWidth - 64, footerY + 38).lineWidth(1).stroke('#94A3B8');
    doc
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(9)
      .text('Unified Credential Registry', pageWidth - 284, footerY + 44, { width: 220, align: 'right' });

    // SHA-256 Hash Footer Line
    doc
      .fillColor('#475569')
      .font('Courier')
      .fontSize(8)
      .text(`SHA-256 Verification Digest: ${certificate.verificationHash}`, 54, pageHeight - 54, {
        width: pageWidth - 108,
        align: 'center',
      });

    // Optional REVOKED watermark
    if (certificate.status === 'REVOKED') {
      doc.save();
      doc.rotate(-24, { origin: [pageWidth / 2, pageHeight / 2] });
      doc
        .fillOpacity(0.18)
        .fillColor('#DC2626')
        .font('Helvetica-Bold')
        .fontSize(74)
        .text('REVOKED', pageWidth / 2 - 210, pageHeight / 2 - 40, { width: 420, align: 'center' });
      doc.restore();
    }

    doc.end();
  });
}
