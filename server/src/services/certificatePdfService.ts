import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { ICertificate, ICertificateBrandingSnapshot, ITenant } from '../types';

export interface CertificatePdfOptions {
  certificate: ICertificate;
  tenant?: ITenant | null;
  branding?: ICertificateBrandingSnapshot | null;
  verifyUrl: string;
  logoImageBuffer?: Buffer;
  sealImageBuffer?: Buffer;
}

function sanitizeHexColor(candidate: string | undefined, fallback: string): string {
  return candidate && /^#[0-9A-Fa-f]{6}$/.test(candidate.trim()) ? candidate.trim() : fallback;
}

function getInstitutionMonogram(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1 && !['of', 'and', 'the', 'for'].includes(w.toLowerCase()));
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || 'AC';
}

function pickFittingFontSize(
  doc: PDFKit.PDFDocument,
  text: string,
  fontName: string,
  maxWidth: number,
  preferredSize: number,
  minSize: number,
  maxLines: number
): number {
  let size = preferredSize;
  doc.font(fontName);
  while (size > minSize) {
    doc.fontSize(size);
    const height = doc.heightOfString(text, { width: maxWidth, align: 'center' });
    const lineHeight = doc.currentLineHeight(true);
    if (height <= lineHeight * maxLines + 2) {
      return size;
    }
    size -= 1.5;
  }
  return minSize;
}

function drawCornerAccent(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  dx: number,
  dy: number,
  color: string
) {
  doc.save();
  doc.strokeColor(color).lineWidth(2);
  doc.moveTo(x, y).lineTo(x + dx * 24, y).stroke();
  doc.moveTo(x, y).lineTo(x, y + dy * 24).stroke();
  doc.circle(x + dx * 5, y + dy * 5, 2.2).fill(color);
  doc.restore();
}

/**
 * Generates an official A4 landscape PDF certificate styled to match the online
 * institution-branded credential canvas, embedding real logo/seal images when available,
 * responsive typography for long names/titles, SHA-256 hash, and verification QR code.
 */
export async function generateCertificatePdfBuffer(options: CertificatePdfOptions): Promise<Buffer> {
  const { certificate, tenant, branding, verifyUrl, logoImageBuffer, sealImageBuffer } = options;

  const snap = certificate.brandingSnapshot;
  const effectivePrimary = sanitizeHexColor(
    branding?.primaryColor || snap?.primaryColor || tenant?.branding?.primaryColor,
    '#1D4ED8'
  );
  const effectiveSecondary = sanitizeHexColor(
    branding?.secondaryColor || snap?.secondaryColor || tenant?.branding?.secondaryColor,
    '#0F172A'
  );
  const goldAccent = '#B45309';

  const instTitle =
    branding?.institutionName ||
    snap?.institutionName ||
    certificate.institutionName ||
    tenant?.name ||
    'Accredited Institution';
  const portalTagline =
    branding?.portalTagline || snap?.portalTagline || tenant?.branding?.portalTagline;
  const signatoryName =
    branding?.signatoryName || snap?.signatoryName || tenant?.branding?.signatoryName || 'Authorized Signatory';
  const signatoryTitle =
    branding?.signatoryTitle ||
    snap?.signatoryTitle ||
    tenant?.branding?.signatoryTitle ||
    `Academic Registrar, ${instTitle}`;

  const qrPngBuffer = await QRCode.toBuffer(verifyUrl, {
    type: 'png',
    width: 192,
    margin: 1,
    color: {
      dark: effectiveSecondary,
      light: '#FFFFFF',
    },
  });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 28, bottom: 28, left: 36, right: 36 },
      info: {
        Title: `${instTitle} Certificate - ${certificate.certificateNumber}`,
        Author: instTitle,
        Subject: certificate.courseTitle,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width; // 841.89 pt
    const pageHeight = doc.page.height; // 595.28 pt
    const isRevoked = certificate.status === 'REVOKED';
    const frameAccent = isRevoked ? '#B91C1C' : effectivePrimary;

    // Subtle ivory parchment backdrop
    doc.rect(0, 0, pageWidth, pageHeight).fill('#FFFFFF');
    doc.rect(24, 24, pageWidth - 48, pageHeight - 48).fill('#FCFDFE');

    // Outer & inner double-line ornamental borders
    doc.rect(20, 20, pageWidth - 40, pageHeight - 40).lineWidth(3).stroke(frameAccent);
    doc.rect(28, 28, pageWidth - 56, pageHeight - 56).lineWidth(1).stroke(effectiveSecondary);
    doc.rect(33, 33, pageWidth - 66, pageHeight - 66).lineWidth(0.5).stroke('#CBD5E1');

    // Four ornamental corner brackets
    const cornerAccentColor = isRevoked ? '#DC2626' : goldAccent;
    drawCornerAccent(doc, 38, 38, 1, 1, cornerAccentColor);
    drawCornerAccent(doc, pageWidth - 38, 38, -1, 1, cornerAccentColor);
    drawCornerAccent(doc, 38, pageHeight - 38, 1, -1, cornerAccentColor);
    drawCornerAccent(doc, pageWidth - 38, pageHeight - 38, -1, -1, cornerAccentColor);

    // Subtle geometric crest watermark in center
    doc.save();
    doc.fillOpacity(0.035).strokeOpacity(0.05);
    doc.circle(pageWidth / 2, pageHeight / 2 - 12, 118).lineWidth(2).stroke(effectivePrimary);
    doc.circle(pageWidth / 2, pageHeight / 2 - 12, 102).lineWidth(1).stroke(effectiveSecondary);
    doc.fillOpacity(1).strokeOpacity(1);
    doc.restore();

    // ── Header Area: Institution Logo + Name + Verification Status Pill ────────
    const headerTop = 48;
    const logoBoxSize = 46;
    const logoX = 56;
    let logoRendered = false;

    if (logoImageBuffer) {
      try {
        doc.roundedRect(logoX, headerTop, logoBoxSize, logoBoxSize, 6).fillAndStroke('#FFFFFF', '#E2E8F0');
        doc.image(logoImageBuffer, logoX + 4, headerTop + 4, {
          fit: [logoBoxSize - 8, logoBoxSize - 8],
          align: 'center',
          valign: 'center',
        });
        logoRendered = true;
      } catch {
        logoRendered = false;
      }
    }

    if (!logoRendered) {
      doc.roundedRect(logoX, headerTop, logoBoxSize, logoBoxSize, 8).fill(effectivePrimary);
      doc
        .fillColor('#FFFFFF')
        .font('Times-Bold')
        .fontSize(17)
        .text(getInstitutionMonogram(instTitle), logoX, headerTop + 14, {
          width: logoBoxSize,
          align: 'center',
        });
    }

    const instTextX = logoX + logoBoxSize + 14;
    const instTextWidth = pageWidth - instTextX - 235;
    const instFontSize = pickFittingFontSize(doc, instTitle.toUpperCase(), 'Times-Bold', instTextWidth, 15, 11, 2);
    doc
      .fillColor(effectiveSecondary)
      .font('Times-Bold')
      .fontSize(instFontSize)
      .text(instTitle.toUpperCase(), instTextX, headerTop + 6, { width: instTextWidth });

    if (portalTagline) {
      doc
        .fillColor('#475569')
        .font('Times-Italic')
        .fontSize(9.5)
        .text(portalTagline, instTextX, doc.y + 1, { width: instTextWidth });
    }

    // Status pill top-right
    const statusPillW = 166;
    const statusPillX = pageWidth - 56 - statusPillW;
    doc
      .roundedRect(statusPillX, headerTop + 8, statusPillW, 24, 12)
      .fillAndStroke(isRevoked ? '#FEF2F2' : '#F8FAFC', isRevoked ? '#FECACA' : effectivePrimary);
    doc
      .fillColor(isRevoked ? '#B91C1C' : effectivePrimary)
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(
        isRevoked ? 'REVOKED CREDENTIAL' : 'VERIFIED ACADEMIC RECORD',
        statusPillX,
        headerTop + 16,
        { width: statusPillW, align: 'center' }
      );

    // Header institutional rule
    const dividerY = headerTop + 56;
    doc.moveTo(56, dividerY).lineTo(pageWidth - 56, dividerY).lineWidth(1.5).stroke(effectivePrimary);
    doc.moveTo(56, dividerY + 3).lineTo(pageWidth - 56, dividerY + 3).lineWidth(0.5).stroke('#CBD5E1');

    // ── Main Credential Body ───────────────────────────────────────────────────
    const isAchievement = certificate.type === 'ACHIEVEMENT' || Boolean(certificate.achievementTitle);
    const defaultTitle =
      Number(certificate.gradePercentage || 0) >= 90
        ? 'CERTIFICATE OF EXCELLENCE'
        : isAchievement
          ? 'CERTIFICATE OF ACHIEVEMENT'
          : 'CERTIFICATE OF COMPLETION';
    const headingText = (certificate.achievementTitle?.trim() || defaultTitle).toUpperCase();

    let cursorY = dividerY + 18;
    const bodyWidth = pageWidth - 112;
    const headingFontSize = pickFittingFontSize(doc, headingText, 'Helvetica-Bold', bodyWidth, 13.5, 10, 2);
    doc
      .fillColor(isRevoked ? '#991B1B' : isAchievement ? goldAccent : effectivePrimary)
      .font('Helvetica-Bold')
      .fontSize(headingFontSize)
      .text(headingText, 56, cursorY, { width: bodyWidth, align: 'center', characterSpacing: 1.4 });

    cursorY = doc.y + 8;
    doc
      .fillColor('#475569')
      .font('Times-Italic')
      .fontSize(12.5)
      .text('This is to officially certify that', 56, cursorY, { width: bodyWidth, align: 'center' });

    cursorY = doc.y + 6;
    const studentName = certificate.learnerName || 'Academic Scholar';
    const nameFontSize = pickFittingFontSize(doc, studentName, 'Times-Bold', bodyWidth - 24, 34, 21, 2);
    doc
      .fillColor('#0F172A')
      .font('Times-Bold')
      .fontSize(nameFontSize)
      .text(studentName, 68, cursorY, { width: bodyWidth - 24, align: 'center' });

    // Flourish line under student name
    const flourishY = doc.y + 4;
    doc
      .moveTo(pageWidth / 2 - 120, flourishY)
      .lineTo(pageWidth / 2 + 120, flourishY)
      .lineWidth(0.9)
      .stroke(isRevoked ? '#FCA5A5' : goldAccent);

    cursorY = flourishY + 10;
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(10.5)
      .text(
        'has satisfied all required coursework, assessments, and institutional academic standards for',
        96,
        cursorY,
        { width: pageWidth - 192, align: 'center' }
      );

    cursorY = doc.y + 6;
    const courseTitle = certificate.courseTitle || 'Certified Course';
    const courseFontSize = pickFittingFontSize(doc, courseTitle, 'Times-Bold', bodyWidth - 40, 20, 13.5, 2);
    doc
      .fillColor(effectiveSecondary)
      .font('Times-Bold')
      .fontSize(courseFontSize)
      .text(courseTitle, 76, cursorY, { width: bodyWidth - 40, align: 'center' });

    // ── Metadata Strip (Fixed safely above footer) ─────────────────────────────
    const boxY = Math.max(doc.y + 12, 326);
    doc.roundedRect(56, boxY, pageWidth - 112, 54, 6).fillAndStroke('#F8FAFC', '#E2E8F0');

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

    const colW = (pageWidth - 144) / 4;
    const cols = [
      { label: 'CERTIFICATE NO.', value: certificate.certificateNumber },
      { label: 'ISSUE DATE', value: issueFormatted },
      { label: 'GRADE ACHIEVED', value: `${certificate.gradePercentage}%` },
      { label: 'STATUS', value: certificate.status },
    ];

    cols.forEach((col, i) => {
      const x = 72 + i * colW;
      doc
        .fillColor('#64748B')
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(col.label, x, boxY + 12, { width: colW - 8 });
      doc
        .fillColor(
          col.label === 'STATUS' && isRevoked
            ? '#DC2626'
            : i === 0
              ? effectivePrimary
              : '#0F172A'
        )
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(col.value, x, boxY + 26, { width: colW - 8 });
    });

    // ── Revocation Notice Banner (if REVOKED) ──────────────────────────────────
    const footerY = Math.max(boxY + 68, 408);
    if (isRevoked && certificate.revocationReason) {
      doc
        .roundedRect(56, boxY + 58, pageWidth - 112, 20, 4)
        .fillAndStroke('#FEF2F2', '#FECACA');
      doc
        .fillColor('#991B1B')
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(`REVOCATION NOTICE: ${certificate.revocationReason}`, 64, boxY + 64, {
          width: pageWidth - 128,
          align: 'center',
        });
    }

    // ── Signature, Official Seal & QR Verification Area ────────────────────────
    const adjustedFooterY = isRevoked && certificate.revocationReason ? footerY + 12 : footerY;

    // Left: Authorized Signatory
    doc
      .fillColor('#0F172A')
      .font('Times-BoldItalic')
      .fontSize(14)
      .text(signatoryName, 56, adjustedFooterY + 18, { width: 230 });
    doc.moveTo(56, adjustedFooterY + 40).lineTo(276, adjustedFooterY + 40).lineWidth(1).stroke('#94A3B8');
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8.5)
      .text(signatoryTitle, 56, adjustedFooterY + 46, { width: 230 });

    // Center: Official Institutional Stamp / Seal
    const sealCenterX = pageWidth / 2;
    const sealCenterY = adjustedFooterY + 28;
    let sealRendered = false;
    if (sealImageBuffer) {
      try {
        doc.circle(sealCenterX, sealCenterY, 34).fillAndStroke('#FFFFFF', '#E2E8F0');
        doc.image(sealImageBuffer, sealCenterX - 28, sealCenterY - 28, {
          fit: [56, 56],
          align: 'center',
          valign: 'center',
        });
        sealRendered = true;
      } catch {
        sealRendered = false;
      }
    }
    if (!sealRendered) {
      doc.circle(sealCenterX, sealCenterY, 30).lineWidth(1.5).stroke(effectivePrimary);
      doc.circle(sealCenterX, sealCenterY, 24).lineWidth(0.75).stroke(goldAccent);
      doc
        .fillColor(effectivePrimary)
        .font('Helvetica-Bold')
        .fontSize(7)
        .text('OFFICIAL SEAL', sealCenterX - 24, sealCenterY - 9, { width: 48, align: 'center' });
      doc
        .fillColor(effectiveSecondary)
        .font('Times-Bold')
        .fontSize(10)
        .text(getInstitutionMonogram(instTitle), sealCenterX - 24, sealCenterY + 1, {
          width: 48,
          align: 'center',
        });
    }
    doc
      .fillColor('#64748B')
      .font('Helvetica-Bold')
      .fontSize(7)
      .text('OFFICIAL INSTITUTIONAL SEAL', sealCenterX - 64, adjustedFooterY + 66, {
        width: 128,
        align: 'center',
      });

    // Right: QR Code + Scan label
    const qrSize = 72;
    const qrX = pageWidth - 56 - qrSize;
    const qrBoxY = adjustedFooterY - 6;
    doc.roundedRect(qrX - 4, qrBoxY - 4, qrSize + 8, qrSize + 8, 4).fillAndStroke('#FFFFFF', '#E2E8F0');
    doc.image(qrPngBuffer, qrX, qrBoxY, { width: qrSize, height: qrSize });
    doc
      .fillColor('#64748B')
      .font('Helvetica-Bold')
      .fontSize(7)
      .text('SCAN TO VERIFY', qrX - 18, qrBoxY + qrSize + 7, { width: qrSize + 36, align: 'center' });

    // Cryptographic SHA-256 Hash Footer Line
    doc
      .fillColor('#475569')
      .font('Courier')
      .fontSize(7.5)
      .text(`Cryptographic Verification Digest (SHA-256): ${certificate.verificationHash}`, 56, pageHeight - 46, {
        width: pageWidth - 112,
        align: 'center',
      });

    // Prominent REVOKED diagonal watermark
    if (isRevoked) {
      doc.save();
      doc.rotate(-22, { origin: [pageWidth / 2, pageHeight / 2] });
      doc
        .fillOpacity(0.18)
        .fillColor('#DC2626')
        .font('Helvetica-Bold')
        .fontSize(78)
        .text('REVOKED', pageWidth / 2 - 220, pageHeight / 2 - 42, { width: 440, align: 'center' });
      doc.restore();
    }

    doc.end();
  });
}
