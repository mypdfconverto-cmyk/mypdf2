import React, { useState, useRef, useEffect, useMemo } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import {
  QrCode,
  Upload,
  Download,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  Link2,
  FileText,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  CheckCircle2,
  MinusCircle,
  Copy,
  Check,
  AlertTriangle
} from 'lucide-react';
import {
  formatBytes,
  sanitizeWinAnsi,
  dataUrlToUint8Array,
  parsePageRange,
  triggerBlobDownload
} from '../utils/pdfHelpers';

type QrPayloadMode = 'url' | 'verify' | 'text';
type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';
type QrAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

interface QrWatermarkPanelProps {
  originalBytes: Uint8Array | null;
  fileName: string;
  fileSize: number;
  onTriggerUpload: () => void;
  onDropPdf: (e: React.DragEvent) => void;
  onLoadSample: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const COLOR_SWATCHES = [
  { label: 'Obsidian', hex: '#0f172a' },
  { label: 'Crimson', hex: '#dc2626' },
  { label: 'Navy', hex: '#1d4ed8' },
  { label: 'Forest', hex: '#15803d' },
  { label: 'Slate', hex: '#334155' }
];

const ANCHOR_OPTIONS: { id: QrAnchor; label: string; short: string }[] = [
  { id: 'top-left', label: 'Top Left', short: 'TL' },
  { id: 'top-center', label: 'Top Center', short: 'TC' },
  { id: 'top-right', label: 'Top Right', short: 'TR' },
  { id: 'middle-left', label: 'Middle Left', short: 'ML' },
  { id: 'center', label: 'Center', short: 'Center' },
  { id: 'middle-right', label: 'Middle Right', short: 'MR' },
  { id: 'bottom-left', label: 'Bottom Left', short: 'BL' },
  { id: 'bottom-center', label: 'Bottom Center', short: 'BC' },
  { id: 'bottom-right', label: 'Bottom Right', short: 'BR' }
];

function hexToRgbUnit(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 0.06, g: 0.09, b: 0.16 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return {
    r: Number.isFinite(r) ? r : 0.06,
    g: Number.isFinite(g) ? g : 0.09,
    b: Number.isFinite(b) ? b : 0.16
  };
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return 'local-preview-checksum';
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function QrWatermarkPanel({
  originalBytes,
  fileName,
  fileSize,
  onTriggerUpload,
  onDropPdf,
  onLoadSample,
  onNotify
}: QrWatermarkPanelProps) {
  // Payload configuration
  const [payloadMode, setPayloadMode] = useState<QrPayloadMode>('url');
  const [customUrl, setCustomUrl] = useState<string>('https://mypdfconverto.com/verify?page={page}');
  const [verifyBaseUrl, setVerifyBaseUrl] = useState<string>('https://mypdfconverto.com/verify');
  const [verifyDocId, setVerifyDocId] = useState<string>('DOC-2026-001');
  const [plainTextPayload, setPlainTextPayload] = useState<string>(
    'Verified Original Document — Issued by mypdfconverto.com'
  );
  const [captionText, setCaptionText] = useState<string>('Scan to Verify · P.{page}');

  // Visual style & placement
  const [qrSizePt, setQrSizePt] = useState<number>(76);
  const [opacityPct, setOpacityPct] = useState<number>(95);
  const [fgColor, setFgColor] = useState<string>('#0f172a');
  const [whiteBackdrop, setWhiteBackdrop] = useState<boolean>(true);
  const [errorLevel, setErrorLevel] = useState<QrErrorCorrection>('M');
  const [anchor, setAnchor] = useState<QrAnchor>('bottom-right');
  const [marginPt, setMarginPt] = useState<number>(26);
  const [pageRange, setPageRange] = useState<string>('all');

  // Document & preview state
  const [pageCount, setPageCount] = useState<number>(1);
  const [previewPageNum, setPreviewPageNum] = useState<number>(1);
  const [docHashHex, setDocHashHex] = useState<string>('');
  const [copiedHash, setCopiedHash] = useState<boolean>(false);
  const [previewQrDataUrl, setPreviewQrDataUrl] = useState<string>('');
  const [previewDims, setPreviewDims] = useState<{ widthPt: number; heightPt: number }>({
    widthPt: 595,
    heightPt: 842
  });
  const [previewBoxWidth, setPreviewBoxWidth] = useState<number>(420);
  const [processing, setProcessing] = useState<boolean>(false);

  const previewBoxRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<any>(null);

  // Track responsive preview container width
  useEffect(() => {
    const el = previewBoxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w && w > 40) setPreviewBoxWidth(w);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Compute SHA-256 fingerprint & page count whenever PDF changes
  useEffect(() => {
    let active = true;
    if (!originalBytes) {
      setDocHashHex('');
      setPageCount(1);
      setPreviewPageNum(1);
      setPreviewDims({ widthPt: 595, heightPt: 842 });
      return;
    }

    (async () => {
      try {
        const [hash, doc] = await Promise.all([
          computeSha256Hex(originalBytes),
          PDFDocument.load(originalBytes)
        ]);
        if (!active) return;
        setDocHashHex(hash);
        const total = doc.getPageCount();
        setPageCount(total);
        setPreviewPageNum((prev) => Math.max(1, Math.min(prev, total)));
      } catch (err) {
        console.error('QR panel PDF inspect error:', err);
      }
    })();

    return () => {
      active = false;
    };
  }, [originalBytes]);

  // Build resolved payload string for a given 1-based page number
  const resolvePayloadForPage = (pageNum: number, totalPages: number): string => {
    const shortHash = (docHashHex || '0000000000000000').slice(0, 16);
    if (payloadMode === 'url') {
      return customUrl
        .trim()
        .replace(/\{page\}/gi, String(pageNum))
        .replace(/\{total\}/gi, String(totalPages))
        .replace(/\{hash\}/gi, shortHash);
    }
    if (payloadMode === 'verify') {
      const base = verifyBaseUrl.trim().replace(/\/+$/, '');
      const cleanId = encodeURIComponent(verifyDocId.trim() || 'DOC');
      if (base) {
        return `${base}?id=${cleanId}&sha256=${shortHash}&p=${pageNum}/${totalPages}`;
      }
      return `ID:${verifyDocId.trim() || 'DOC'}|SHA256:${shortHash}|PAGE:${pageNum}/${totalPages}`;
    }
    return plainTextPayload
      .trim()
      .replace(/\{page\}/gi, String(pageNum))
      .replace(/\{total\}/gi, String(totalPages))
      .replace(/\{hash\}/gi, shortHash);
  };

  const resolveCaptionForPage = (pageNum: number, totalPages: number): string => {
    const shortHash = (docHashHex || 'SAMPLE').slice(0, 8).toUpperCase();
    return captionText
      .trim()
      .replace(/\{page\}/gi, String(pageNum))
      .replace(/\{total\}/gi, String(totalPages))
      .replace(/\{hash\}/gi, shortHash);
  };

  const currentPreviewPayload = useMemo(
    () => resolvePayloadForPage(previewPageNum, pageCount),
    [
      payloadMode,
      customUrl,
      verifyBaseUrl,
      verifyDocId,
      plainTextPayload,
      docHashHex,
      previewPageNum,
      pageCount
    ]
  );

  const currentPreviewCaption = useMemo(
    () => resolveCaptionForPage(previewPageNum, pageCount),
    [captionText, docHashHex, previewPageNum, pageCount]
  );

  // Generate live scannable QR PNG preview whenever payload or style changes
  useEffect(() => {
    let cancelled = false;
    const text = currentPreviewPayload || 'https://mypdfconverto.com';

    QRCode.toDataURL(text, {
      errorCorrectionLevel: errorLevel,
      margin: 1,
      width: 360,
      color: {
        dark: fgColor,
        light: whiteBackdrop ? '#ffffff' : '#00000000'
      }
    })
      .then((url) => {
        if (!cancelled) setPreviewQrDataUrl(url);
      })
      .catch((err) => {
        console.error('QR generation failed:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [currentPreviewPayload, errorLevel, fgColor, whiteBackdrop]);

  // Render live PDF page canvas via PDF.js
  useEffect(() => {
    if (!originalBytes) return;
    const pdfjs = (window as unknown as { pdfjsLib?: any }).pdfjsLib;
    if (!pdfjs) return;
    if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
    }

    let cancelled = false;
    let loadingTask: any = null;

    const runRender = async () => {
      try {
        loadingTask = pdfjs.getDocument({ data: originalBytes.slice(0) });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        const safePage = Math.max(1, Math.min(previewPageNum, pdfDoc.numPages));
        const page = await pdfDoc.getPage(safePage);
        if (cancelled) return;

        const baseVp = page.getViewport({ scale: 1 });
        setPreviewDims({ widthPt: baseVp.width, heightPt: baseVp.height });

        const targetScale = Math.min(1.15, 520 / Math.max(1, baseVp.width));
        const viewport = page.getViewport({ scale: targetScale });
        const canvas = previewCanvasRef.current;
        if (!canvas) return;

        if (renderTaskRef.current && typeof renderTaskRef.current.cancel === 'function') {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
        }

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) {
          console.error('QR preview PDF render error:', err);
        }
      }
    };

    const rafId = requestAnimationFrame(() => {
      runRender();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (renderTaskRef.current && typeof renderTaskRef.current.cancel === 'function') {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
      if (loadingTask && typeof loadingTask.destroy === 'function') {
        try {
          loadingTask.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, [originalBytes, previewPageNum]);

  const targetedIndices = useMemo(() => {
    const normalized = pageRange.trim().toLowerCase();
    if (normalized === 'last') return [Math.max(0, pageCount - 1)];
    if (normalized === 'first') return [0];
    return parsePageRange(pageRange, pageCount);
  }, [pageRange, pageCount]);

  const isPreviewPageTargeted = useMemo(() => {
    if (!originalBytes) return true;
    return targetedIndices.includes(previewPageNum - 1);
  }, [originalBytes, targetedIndices, previewPageNum]);

  const resetDefaults = () => {
    setPayloadMode('url');
    setCustomUrl('https://mypdfconverto.com/verify?page={page}');
    setVerifyBaseUrl('https://mypdfconverto.com/verify');
    setVerifyDocId('DOC-2026-001');
    setPlainTextPayload('Verified Original Document — Issued by mypdfconverto.com');
    setCaptionText('Scan to Verify · P.{page}');
    setQrSizePt(76);
    setOpacityPct(95);
    setFgColor('#0f172a');
    setWhiteBackdrop(true);
    setErrorLevel('M');
    setAnchor('bottom-right');
    setMarginPt(26);
    setPageRange('all');
  };

  const copyChecksum = async () => {
    if (!docHashHex) return;
    try {
      await navigator.clipboard.writeText(docHashHex);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      onNotify('error', 'Clipboard access was blocked by the browser.');
    }
  };

  const downloadStandaloneQrPng = async () => {
    if (!currentPreviewPayload) {
      onNotify('error', 'Enter a URL or verification payload first.');
      return;
    }
    try {
      const hiResUrl = await QRCode.toDataURL(currentPreviewPayload, {
        errorCorrectionLevel: errorLevel,
        margin: 2,
        width: 720,
        color: {
          dark: fgColor,
          light: whiteBackdrop ? '#ffffff' : '#00000000'
        }
      });
      const bytes = dataUrlToUint8Array(hiResUrl);
      triggerBlobDownload(
        new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
        `qr_code_page_${previewPageNum}.png`
      );
      onNotify('success', 'Downloaded standalone high-resolution QR code PNG.');
    } catch (err: any) {
      onNotify('error', `Could not export QR image: ${err?.message || 'Unknown error'}`);
    }
  };

  const executeQrStampExport = async () => {
    if (!originalBytes) return;
    if (!currentPreviewPayload) {
      onNotify('error', 'Enter a valid URL, verification ID, or text payload for the QR code.');
      return;
    }

    try {
      setProcessing(true);
      const pdfDoc = await PDFDocument.load(originalBytes);
      const total = pdfDoc.getPageCount();
      const normRange = pageRange.trim().toLowerCase();
      const indices =
        normRange === 'last'
          ? [Math.max(0, total - 1)]
          : normRange === 'first'
          ? [0]
          : parsePageRange(pageRange, total);

      if (indices.length === 0) {
        onNotify('error', `No pages matched "${pageRange}". Enter a valid range between 1 and ${total}.`);
        return;
      }

      const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const { r, g, b } = hexToRgbUnit(fgColor);
      const opacity = Math.max(0.2, Math.min(1, opacityPct / 100));
      const pad = whiteBackdrop ? 6 : 0;

      // Cache identical QR payloads across pages so static URLs only embed once
      const qrCache = new Map<string, any>();

      const pages = pdfDoc.getPages();
      for (const pageIdx of indices) {
        const page = pages[pageIdx];
        if (!page) continue;

        const pageNum = pageIdx + 1;
        const payload = resolvePayloadForPage(pageNum, total);
        if (!payload) continue;

        let embeddedQr = qrCache.get(payload);
        if (!embeddedQr) {
          const qrDataUrl = await QRCode.toDataURL(payload, {
            errorCorrectionLevel: errorLevel,
            margin: 1,
            width: 512,
            color: {
              dark: fgColor,
              light: whiteBackdrop ? '#ffffff' : '#00000000'
            }
          });
          const pngBytes = dataUrlToUint8Array(qrDataUrl);
          embeddedQr = await pdfDoc.embedPng(pngBytes);
          qrCache.set(payload, embeddedQr);
        }

        const captionRaw = resolveCaptionForPage(pageNum, total);
        const safeCaption = sanitizeWinAnsi(captionRaw);
        const captionH = safeCaption ? 13 : 0;

        const { width, height } = page.getSize();
        const boxW = qrSizePt + pad * 2;
        const boxH = qrSizePt + pad * 2 + captionH;

        const isLeft = anchor.endsWith('left');
        const isRight = anchor.endsWith('right');
        const isTop = anchor.startsWith('top');
        const isBottom = anchor.startsWith('bottom');

        const boxX = isLeft
          ? marginPt
          : isRight
          ? Math.max(8, width - boxW - marginPt)
          : (width - boxW) / 2;

        const boxY = isBottom
          ? marginPt
          : isTop
          ? Math.max(8, height - boxH - marginPt)
          : (height - boxH) / 2;

        if (whiteBackdrop) {
          page.drawRectangle({
            x: boxX,
            y: boxY,
            width: boxW,
            height: boxH,
            color: rgb(1, 1, 1),
            borderColor: rgb(0.84, 0.86, 0.89),
            borderWidth: 0.75,
            opacity
          });
        }

        page.drawImage(embeddedQr, {
          x: boxX + pad,
          y: boxY + pad + captionH,
          width: qrSizePt,
          height: qrSizePt,
          opacity
        });

        if (safeCaption) {
          let fontSize = 7.5;
          let textW = font.widthOfTextAtSize(safeCaption, fontSize);
          const maxTextW = boxW - 6;
          if (textW > maxTextW && textW > 0) {
            fontSize = Math.max(5.5, (fontSize * maxTextW) / textW);
            textW = font.widthOfTextAtSize(safeCaption, fontSize);
          }
          page.drawText(safeCaption, {
            x: boxX + (boxW - textW) / 2,
            y: boxY + pad + 2.5,
            size: fontSize,
            font,
            color: rgb(r, g, b),
            opacity
          });
        }
      }

      const outBytes = await pdfDoc.save({ useObjectStreams: true });
      triggerBlobDownload(
        new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
        `qr_verified_${fileName || 'document.pdf'}`
      );
      onNotify(
        'success',
        `Embedded scannable QR code onto ${indices.length} ${indices.length === 1 ? 'page' : 'pages'} (${formatBytes(outBytes.byteLength)}).`
      );
    } catch (err: any) {
      onNotify('error', `QR stamping failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  // Proportional preview positioning math matching PDF export 1:1
  const previewContainerWidthPx = 420;
  const scale = previewBoxWidth / Math.max(1, previewDims.widthPt);
  const padPt = whiteBackdrop ? 6 : 0;
  const captionHPt = currentPreviewCaption ? 13 : 0;
  const boxWPt = qrSizePt + padPt * 2;
  const boxHPt = qrSizePt + padPt * 2 + captionHPt;

  const isLeft = anchor.endsWith('left');
  const isRight = anchor.endsWith('right');
  const isTop = anchor.startsWith('top');
  const isBottom = anchor.startsWith('bottom');

  const previewQrLeftPx = isLeft
    ? marginPt * scale
    : isRight
    ? Math.max(4, previewBoxWidth - boxWPt * scale - marginPt * scale)
    : (previewBoxWidth - boxWPt * scale) / 2;

  const previewBoxHeightPx = previewBoxWidth * (previewDims.heightPt / Math.max(1, previewDims.widthPt));
  const previewQrTopPx = isTop
    ? marginPt * scale
    : isBottom
    ? Math.max(4, previewBoxHeightPx - boxHPt * scale - marginPt * scale)
    : (previewBoxHeightPx - boxHPt * scale) / 2;

  const selectedAnchorLabel = ANCHOR_OPTIONS.find((a) => a.id === anchor)?.label || 'Bottom Right';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-stone-200 dark:divide-slate-800">
      {/* Left Configuration Column */}
      <div className="xl:col-span-5 p-5 md:p-6 bg-stone-50/50 dark:bg-slate-950/30 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-sm text-slate-950 dark:text-white flex items-center gap-2">
              <QrCode className="w-4 h-4 text-red-600" /> QR Code Watermark &amp; Verification
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Embed scannable URLs or SHA-256 verification codes onto PDF pages.
            </p>
          </div>
          <button
            type="button"
            onClick={resetDefaults}
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>

        {/* 1. Payload Type & Content */}
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
          <div className="grid grid-cols-3 gap-1 p-1 bg-stone-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: 'url', label: 'Custom URL', icon: <Link2 className="w-3.5 h-3.5" /> },
                { id: 'verify', label: 'Verify Hash', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
                { id: 'text', label: 'Plain Text', icon: <FileText className="w-3.5 h-3.5" /> }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPayloadMode(tab.id)}
                className={`py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  payloadMode === tab.id
                    ? 'bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {payloadMode === 'url' && (
            <div>
              <label
                htmlFor="qr-custom-url"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5"
              >
                Destination URL
              </label>
              <input
                id="qr-custom-url"
                type="url"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://yourdomain.com/verify?page={page}"
                className="w-full text-xs font-mono px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                Supports dynamic tokens: <code className="font-mono">{'{page}'}</code>,{' '}
                <code className="font-mono">{'{total}'}</code>, and{' '}
                <code className="font-mono">{'{hash}'}</code>.
              </p>
            </div>
          )}

          {payloadMode === 'verify' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="qr-verify-doc-id"
                    className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block mb-1"
                  >
                    Document Reference ID
                  </label>
                  <input
                    id="qr-verify-doc-id"
                    type="text"
                    value={verifyDocId}
                    onChange={(e) => setVerifyDocId(e.target.value)}
                    placeholder="INV-2026-001"
                    className="w-full text-xs font-mono px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qr-verify-base-url"
                    className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block mb-1"
                  >
                    Verification Portal URL
                  </label>
                  <input
                    id="qr-verify-base-url"
                    type="url"
                    value={verifyBaseUrl}
                    onChange={(e) => setVerifyBaseUrl(e.target.value)}
                    placeholder="https://mypdfconverto.com/verify"
                    className="w-full text-xs font-mono px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block">
                    Live SHA-256 Document Fingerprint
                  </span>
                  <span className="text-[11px] font-mono text-slate-800 dark:text-slate-200 block truncate">
                    {docHashHex || 'Load a PDF to compute real SHA-256 hash'}
                  </span>
                </div>
                {docHashHex && (
                  <button
                    type="button"
                    onClick={copyChecksum}
                    title="Copy full SHA-256 hash"
                    className="p-1.5 rounded-md border border-stone-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white shrink-0 cursor-pointer"
                  >
                    {copiedHash ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {payloadMode === 'text' && (
            <div>
              <label
                htmlFor="qr-plain-text"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5"
              >
                Embedded Text / Contact / Serial
              </label>
              <textarea
                id="qr-plain-text"
                rows={2}
                value={plainTextPayload}
                onChange={(e) => setPlainTextPayload(e.target.value)}
                placeholder="Enter text, serial number, or mailto: link..."
                className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="qr-caption"
              className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5"
            >
              Stamp Caption Label (optional)
            </label>
            <input
              id="qr-caption"
              type="text"
              value={captionText}
              onChange={(e) => setCaptionText(e.target.value)}
              placeholder="e.g. Scan to Verify · Page {page}"
              className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* 2. Size, Opacity, Error Correction & Color */}
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="qr-size-slider" className="font-semibold text-slate-700 dark:text-slate-200">
                  QR Size
                </label>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {qrSizePt} pt
                </span>
              </div>
              <input
                id="qr-size-slider"
                type="range"
                min={44}
                max={156}
                step={4}
                value={qrSizePt}
                onChange={(e) => setQrSizePt(Number(e.target.value))}
                className="w-full accent-red-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="qr-opacity-slider" className="font-semibold text-slate-700 dark:text-slate-200">
                  Opacity
                </label>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {opacityPct}%
                </span>
              </div>
              <input
                id="qr-opacity-slider"
                type="range"
                min={25}
                max={100}
                step={5}
                value={opacityPct}
                onChange={(e) => setOpacityPct(Number(e.target.value))}
                className="w-full accent-red-600 cursor-pointer"
              />
            </div>
          </div>

          {opacityPct < 60 && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Keep opacity above 60% for reliable mobile camera scanning.</span>
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-stone-100 dark:border-slate-800">
            <div>
              <label
                htmlFor="qr-ec-level"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5"
              >
                Error Correction
              </label>
              <select
                id="qr-ec-level"
                value={errorLevel}
                onChange={(e) => setErrorLevel(e.target.value as QrErrorCorrection)}
                className="w-full text-xs px-2.5 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="L">L — Compact (7%)</option>
                <option value="M">M — Standard (15%)</option>
                <option value="Q">Q — Durable (25%)</option>
                <option value="H">H — High Print Resilience (30%)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">
                QR Ink Color
              </label>
              <div className="flex items-center gap-1.5">
                {COLOR_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.label}
                    aria-label={`Select ${sw.label} QR color`}
                    onClick={() => setFgColor(sw.hex)}
                    className={`w-7 h-7 rounded-lg border cursor-pointer ${
                      fgColor.toLowerCase() === sw.hex
                        ? 'ring-2 ring-red-600 ring-offset-1 dark:ring-offset-slate-900 border-white'
                        : 'border-stone-300 dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom QR ink color"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value)}
                  className="w-7 h-7 p-0.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white cursor-pointer"
                />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={whiteBackdrop}
              onChange={(e) => setWhiteBackdrop(e.target.checked)}
              className="rounded accent-red-600 w-4 h-4"
            />
            <span>Add crisp white quiet-zone frame behind QR code</span>
          </label>
        </div>

        {/* 3. Placement Anchor, Margin & Page Range */}
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Anchor Position</span>
                <span>{selectedAnchorLabel}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 max-w-[180px]">
                {ANCHOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.label}
                    onClick={() => setAnchor(opt.id)}
                    className={`h-8 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer ${
                      anchor === opt.id
                        ? 'bg-red-600 border-red-600 text-white'
                        : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-red-400'
                    }`}
                  >
                    {opt.short}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label htmlFor="qr-margin-slider" className="font-semibold text-slate-700 dark:text-slate-200">
                    Edge Margin
                  </label>
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {marginPt} pt
                  </span>
                </div>
                <input
                  id="qr-margin-slider"
                  type="range"
                  min={12}
                  max={64}
                  step={2}
                  value={marginPt}
                  onChange={(e) => setMarginPt(Number(e.target.value))}
                  className="w-full accent-red-600 cursor-pointer"
                />
              </div>

              <div>
                <label
                  htmlFor="qr-page-range"
                  className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block mb-1"
                >
                  Target Pages
                </label>
                <input
                  id="qr-page-range"
                  type="text"
                  value={pageRange}
                  onChange={(e) => setPageRange(e.target.value)}
                  placeholder="all, first, last, or 1-3"
                  className="w-full text-xs font-mono px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {(['all', 'first', 'last', 'odd', 'even'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPageRange(preset)}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize cursor-pointer ${
                        pageRange.trim().toLowerCase() === preset
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Primary Export Action */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={executeQrStampExport}
            disabled={!originalBytes || targetedIndices.length === 0 || !currentPreviewPayload || processing}
            className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {processing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Embedding QR...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" /> Stamp QR &amp; Download PDF
              </>
            )}
          </button>

          <button
            type="button"
            onClick={downloadStandaloneQrPng}
            disabled={!currentPreviewPayload}
            title="Download standalone QR code PNG"
            className="px-4 py-3 border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-stone-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-red-600" /> QR PNG
          </button>
        </div>
      </div>

      {/* Right Stage: Upload Bar + Live Verifiable QR Sheet Preview */}
      <div className="xl:col-span-7 p-5 md:p-6 space-y-5">
        {!originalBytes && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDropPdf}
            onClick={onTriggerUpload}
            className="border-2 border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-5 bg-stone-50/70 dark:bg-slate-800/40 cursor-pointer hover:border-red-500 transition-colors"
          >
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 text-left">
                <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 flex items-center justify-center text-red-600 shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-900 dark:text-white text-xs sm:text-sm">
                    Drop a PDF to Embed Scannable QR Codes
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Compute a local SHA-256 fingerprint or stamp custom verification URLs across any page range.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3.5 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg whitespace-nowrap">
                  Choose PDF
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onLoadSample();
                  }}
                  className="px-3 py-2 border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-red-600" /> Sample PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Live Document Sheet Preview */}
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
          <div className="px-4 py-3 bg-stone-50 dark:bg-slate-950/60 border-b border-stone-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                Live QR Sheet Preview
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                {originalBytes ? `${fileName} (${formatBytes(fileSize)})` : 'A4 Preview Sheet'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {originalBytes && (
                <span
                  className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                    isPreviewPageTargeted
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {isPreviewPageTargeted ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> QR Stamped
                    </>
                  ) : (
                    <>
                      <MinusCircle className="w-3.5 h-3.5" /> Skipped
                    </>
                  )}
                </span>
              )}

              {originalBytes && pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewPageNum((p) => Math.max(1, p - 1))}
                    disabled={previewPageNum <= 1}
                    aria-label="Previous page"
                    className="p-1 rounded border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums px-1.5">
                    {previewPageNum}/{pageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewPageNum((p) => Math.min(pageCount, p + 1))}
                    disabled={previewPageNum >= pageCount}
                    aria-label="Next page"
                    className="p-1 rounded border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="p-5 sm:p-6 canvas-backdrop flex items-center justify-center">
            <div
              ref={previewBoxRef}
              className="relative bg-white shadow-md border border-stone-200 overflow-hidden select-none"
              style={{
                width: '100%',
                maxWidth: `${previewContainerWidthPx}px`,
                aspectRatio: `${previewDims.widthPt} / ${previewDims.heightPt}`
              }}
            >
              {originalBytes ? (
                <canvas
                  ref={previewCanvasRef}
                  className="block w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full p-8 flex flex-col justify-between bg-white">
                  <div className="space-y-3">
                    <div className="h-1 w-full bg-red-600/75 rounded" />
                    <div className="h-4 w-3/5 bg-slate-200 rounded mt-5" />
                    <div className="h-2.5 w-full bg-slate-100 rounded mt-4" />
                    <div className="h-2.5 w-11/12 bg-slate-100 rounded" />
                    <div className="h-2.5 w-4/5 bg-slate-100 rounded" />
                    <div className="h-2.5 w-full bg-slate-100 rounded mt-6" />
                    <div className="h-2.5 w-5/6 bg-slate-100 rounded" />
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    Scan the preview QR with your phone camera to test
                  </div>
                </div>
              )}

              {/* Live Scannable QR Stamp Overlay */}
              {previewQrDataUrl && isPreviewPageTargeted && (
                <div
                  className="absolute pointer-events-none flex flex-col items-center"
                  style={{
                    left: `${previewQrLeftPx}px`,
                    top: `${previewQrTopPx}px`,
                    width: `${boxWPt * scale}px`,
                    height: `${boxHPt * scale}px`,
                    padding: `${padPt * scale}px`,
                    backgroundColor: whiteBackdrop ? '#ffffff' : 'transparent',
                    border: whiteBackdrop ? '1px solid #d6dbe2' : 'none',
                    opacity: opacityPct / 100
                  }}
                >
                  <img
                    src={previewQrDataUrl}
                    alt="QR code stamp preview"
                    style={{
                      width: `${qrSizePt * scale}px`,
                      height: `${qrSizePt * scale}px`,
                      imageRendering: 'pixelated'
                    }}
                  />
                  {currentPreviewCaption && (
                    <span
                      className="w-full text-center font-bold truncate"
                      style={{
                        color: fgColor,
                        fontSize: `${Math.max(6, 7.5 * scale)}px`,
                        lineHeight: `${Math.max(8, captionHPt * scale)}px`
                      }}
                    >
                      {currentPreviewCaption}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Decoded Payload Readout Strip */}
          <div className="px-4 py-3 bg-stone-50 dark:bg-slate-950/60 border-t border-stone-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-2">
                Encoded QR Payload (Page {previewPageNum}):
              </span>
              <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
                {currentPreviewPayload || '—'}
              </code>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums shrink-0">
              {originalBytes ? `Stamping ${targetedIndices.length}/${pageCount} pages` : 'Live test preview'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
