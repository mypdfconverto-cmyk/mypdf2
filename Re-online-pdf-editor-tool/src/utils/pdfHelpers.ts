import { PDFDocument, StandardFonts, rgb, PageSizes } from 'pdf-lib';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Normalizes arbitrary Unicode text to WinAnsi-safe characters supported by
 * pdf-lib StandardFonts (Helvetica, TimesRoman, Courier) so drawText never throws.
 */
export function sanitizeWinAnsi(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, '');
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function convertImageDataUrlToPngBytes(dataUrl: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return reject(new Error('Image has invalid dimensions'));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas context unavailable'));
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(async (blob) => {
        if (!blob) return reject(new Error('Image conversion failed'));
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = dataUrl;
  });
}

export function triggerBlobDownload(blob: Blob, downloadName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = downloadName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Parses page range specs like "all", "odd", "even", "1-3, 5".
 * Returns 0-based page indices.
 */
export function parsePageRange(rangeInput: string, totalPages: number): number[] {
  const normalized = rangeInput.trim().toLowerCase();
  if (!normalized || normalized === 'all') {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  if (normalized === 'odd') {
    const res: number[] = [];
    for (let i = 0; i < totalPages; i += 2) res.push(i);
    return res;
  }
  if (normalized === 'even') {
    const res: number[] = [];
    for (let i = 1; i < totalPages; i += 2) res.push(i);
    return res;
  }

  const indices: number[] = [];
  normalized.split(',').forEach((chunk) => {
    const part = chunk.trim();
    if (!part) return;
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-');
      const start = parseInt(startStr.trim(), 10);
      const end = parseInt(endStr.trim(), 10);
      if (!isNaN(start) && !isNaN(end)) {
        const step = start <= end ? 1 : -1;
        for (let n = start; step > 0 ? n <= end : n >= end; n += step) {
          if (n >= 1 && n <= totalPages) indices.push(n - 1);
        }
      }
    } else {
      const val = parseInt(part, 10);
      if (!isNaN(val) && val >= 1 && val <= totalPages) {
        indices.push(val - 1);
      }
    }
  });
  return indices;
}

/**
 * Generates a realistic 3-page sample PDF locally so users can try any tool instantly.
 */
export async function generateSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Quarterly Operations Overview - Sample PDF');
  doc.setAuthor('mypdfconverto.com Studio');
  doc.setSubject('Interactive Sample Document');
  doc.setKeywords(['sample', 'pdf', 'mypdfconverto']);
  doc.setCreator('mypdfconverto.com');

  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const pagesContent = [
    {
      kicker: 'DOCUMENT 01 - EXECUTIVE SUMMARY',
      title: 'Quarterly Operations Overview',
      body: [
        'This sample PDF was generated directly inside your browser by mypdfconverto.com.',
        'Use it to test editing, page reordering, page rotation, watermarking, digital signatures,',
        'PNG/JPG/WebP image export, text extraction, and metadata privacy scrubbing.',
        '',
        'Key Highlights:',
        '* 100% browser-side execution keeps confidential documents strictly on your device.',
        '* Zero server uploads, zero file size bottlenecks, and zero forced watermarks.',
        '* Compatible with modern desktop and mobile browsers.'
      ]
    },
    {
      kicker: 'DOCUMENT 02 - WORKFLOW BENCHMARKS',
      title: 'Document Conversion Capabilities',
      body: [
        'mypdfconverto.com combines seven everyday PDF workflows into a single lightweight studio:',
        '',
        '1. Visual PDF Editor: Stamp text, logos, signatures, headers, and page numbers.',
        '2. Multi-File Batch Merger: Combine multiple PDFs with custom per-file page ranges.',
        '3. Images to PDF: Package JPG, PNG, and WebP photos into print-ready A4 or Letter PDFs.',
        '4. PDF to Images: Render high-resolution PNG, JPG, or WebP sheets and export as ZIP.',
        '5. Text & Markdown to PDF: Draft clean, paginated PDFs directly from structured notes.'
      ]
    },
    {
      kicker: 'DOCUMENT 03 - APPROVAL & SIGN-OFF',
      title: 'Review & Signature Sheet',
      body: [
        'Try drawing your handwritten signature in the sidebar and dragging it onto the box below.',
        'You can also test extracting only Page 3 using the Split tool, or inspect and scrub',
        'this file embedded Author and Creator metadata in the Metadata & Privacy tab.',
        '',
        'Authorized Sign-Off Area:',
        '____________________________________________________________',
        'Prepared for testing on mypdfconverto.com'
      ]
    }
  ];

  pagesContent.forEach((content, index) => {
    const page = doc.addPage(PageSizes.A4);
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 54,
      y: height - 56,
      width: width - 108,
      height: 3,
      color: rgb(0.86, 0.15, 0.15)
    });

    page.drawText(sanitizeWinAnsi(content.kicker), {
      x: 54,
      y: height - 88,
      size: 10,
      font: bold,
      color: rgb(0.86, 0.15, 0.15)
    });

    page.drawText(sanitizeWinAnsi(content.title), {
      x: 54,
      y: height - 122,
      size: 24,
      font: bold,
      color: rgb(0.06, 0.09, 0.16)
    });

    let cursorY = height - 168;
    content.body.forEach((line) => {
      if (line === '') {
        cursorY -= 14;
      } else {
        page.drawText(sanitizeWinAnsi(line), {
          x: 54,
          y: cursorY,
          size: 11.5,
          font: regular,
          color: rgb(0.2, 0.25, 0.33)
        });
        cursorY -= 20;
      }
    });

    page.drawText(`Sample Document - Sheet ${index + 1} of ${pagesContent.length} - mypdfconverto.com`, {
      x: 54,
      y: 42,
      size: 9,
      font: regular,
      color: rgb(0.45, 0.5, 0.58)
    });
  });

  return doc.save({ useObjectStreams: true });
}

/**
 * Generates a second 2-page sample PDF for testing Multi-File Batch Merging.
 */
export async function generateAppendixSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Appendix Financial Addendum');
  doc.setAuthor('mypdfconverto.com');

  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const sheets = [
    {
      title: 'Appendix A - Cost Breakdown',
      lines: [
        'This secondary PDF lets you test combining multiple documents in Batch Merger.',
        'Try selecting page range "1" or "all" and reordering files before downloading.'
      ]
    },
    {
      title: 'Appendix B - Compliance Checklist',
      lines: [
        'All browser-side PDF operations preserve crisp vector text and page dimensions.',
        'Enable continuous page numbering to stamp sequential numbers across merged files.'
      ]
    }
  ];

  sheets.forEach((sheet, idx) => {
    const page = doc.addPage(PageSizes.A4);
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: 54,
      y: height - 56,
      width: width - 108,
      height: 3,
      color: rgb(0.12, 0.16, 0.24)
    });
    page.drawText(sheet.title, {
      x: 54,
      y: height - 104,
      size: 20,
      font: bold,
      color: rgb(0.06, 0.09, 0.16)
    });
    let y = height - 146;
    sheet.lines.forEach((line) => {
      page.drawText(line, {
        x: 54,
        y,
        size: 11.5,
        font: regular,
        color: rgb(0.2, 0.25, 0.33)
      });
      y -= 20;
    });
    page.drawText(`Appendix Sheet ${idx + 1} of ${sheets.length} - mypdfconverto.com`, {
      x: 54,
      y: 42,
      size: 9,
      font: regular,
      color: rgb(0.45, 0.5, 0.58)
    });
  });

  return doc.save({ useObjectStreams: true });
}
