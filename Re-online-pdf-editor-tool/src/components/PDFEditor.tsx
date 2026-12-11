import React, { useState, useRef, useEffect } from 'react';
import { PDFDocument, rgb, degrees, StandardFonts, PageSizes } from 'pdf-lib';
import JSZip from 'jszip';
import {
  Upload,
  FileText,
  RotateCw,
  RotateCcw,
  Trash2,
  Type,
  Image as ImageIcon,
  Sliders,
  Check,
  Scissors,
  Minimize2,
  RefreshCw,
  Bookmark,
  PenTool,
  Download,
  ArrowUp,
  ArrowDown,
  Copy,
  FileImage,
  Images,
  FileType,
  X,
  AlertCircle,
  CheckCircle2,
  Archive,
  Layers,
  FilePlus2,
  ShieldCheck,
  CopyPlus,
  Search,
  Sun,
  Moon,
  Sparkles,
  Stamp,
  QrCode
} from 'lucide-react';
import {
  formatBytes,
  sanitizeWinAnsi,
  dataUrlToUint8Array,
  convertImageDataUrlToPngBytes,
  triggerBlobDownload,
  parsePageRange,
  generateSamplePdfBytes
} from '../utils/pdfHelpers';
import BatchMergePanel from './BatchMergePanel';
import BatchWatermarkPanel from './BatchWatermarkPanel';
import QrWatermarkPanel from './QrWatermarkPanel';
import TextToPdfPanel from './TextToPdfPanel';
import MetadataPanel from './MetadataPanel';
import HeaderFooterControls, {
  HeaderFooterConfig,
  DEFAULT_HEADER_FOOTER_CONFIG,
  resolvePageRunningZones,
  hasAnyHeaderFooterStamp
} from './HeaderFooterControls';

export type WorkspaceMode =
  | 'edit-pdf'
  | 'batch-merge'
  | 'batch-watermark'
  | 'qr-watermark'
  | 'images-to-pdf'
  | 'pdf-to-images'
  | 'pdf-to-text'
  | 'text-to-pdf'
  | 'metadata-inspector';

interface PDFEditorProps {
  activeMode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

interface RenderedPage {
  id: string;
  pageNumber: number;
  rotation: number;
  deleted: boolean;
}

interface OverlayItem {
  id: number;
  pageId: string;
  type: 'text' | 'image' | 'signature';
  text?: string;
  size?: number;
  color?: string;
  imageSrc?: string;
  xPercent: number;
  yPercent: number;
}

interface QueuedImage {
  id: string;
  name: string;
  size: number;
  dataUrl: string;
  width: number;
  height: number;
}

interface ExportedPageImage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

interface ExtractedPageText {
  page: number;
  text: string;
}

interface ToastMessage {
  type: 'success' | 'error' | 'info';
  text: string;
}

export default function PDFEditor({
  activeMode,
  onModeChange,
  darkMode,
  onToggleDarkMode
}: PDFEditorProps) {
  // Shared PDF document state
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [pagesState, setPagesState] = useState<RenderedPage[]>([]);
  const [overlays, setOverlays] = useState<OverlayItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [processing, setProcessing] = useState<boolean>(false);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Editor controls
  const [targetPageId, setTargetPageId] = useState<string>('');
  const [textStamp, setTextStamp] = useState<string>('Approved');
  const [textFontSize, setTextFontSize] = useState<number>(20);
  const [textColor, setTextColor] = useState<string>('#dc2626');
  const [watermarkText, setWatermarkText] = useState<string>('');
  const [watermarkSize, setWatermarkSize] = useState<number>(48);
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(18);
  const [headerFooterConfig, setHeaderFooterConfig] = useState<HeaderFooterConfig>(
    DEFAULT_HEADER_FOOTER_CONFIG
  );
  const [splitRange, setSplitRange] = useState<string>('1');
  const [isDrawing, setIsDrawing] = useState<boolean>(false);

  // Images -> PDF state
  const [queuedImages, setQueuedImages] = useState<QueuedImage[]>([]);
  const [imgPageSize, setImgPageSize] = useState<'a4' | 'a4-landscape' | 'letter' | 'auto'>('a4');
  const [imgMargin, setImgMargin] = useState<number>(24);

  // PDF -> Images state
  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [exportScale, setExportScale] = useState<number>(2);
  const [exportPageRange, setExportPageRange] = useState<string>('all');
  const [exportedImages, setExportedImages] = useState<ExportedPageImage[]>([]);

  // PDF -> Text state
  const [extractedPages, setExtractedPages] = useState<ExtractedPageText[]>([]);
  const [extractedText, setExtractedText] = useState<string>('');
  const [textSearch, setTextSearch] = useState<string>('');
  const [copiedText, setCopiedText] = useState<boolean>(false);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const multiImageInputRef = useRef<HTMLInputElement>(null);
  const signatureCanvasRef = useRef<HTMLCanvasElement>(null);
  const renderTasksRef = useRef<Record<string, any>>({});

  const showToast = (type: ToastMessage['type'], text: string) => {
    setToast({ type, text });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Configure signature pad ink
  useEffect(() => {
    if (signatureCanvasRef.current) {
      const ctx = signatureCanvasRef.current.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    }
  }, [originalBytes, activeMode]);

  const getPdfJs = () => {
    const lib = (window as unknown as { pdfjsLib?: any }).pdfjsLib;
    if (lib && lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
      lib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
    }
    return lib;
  };

  // Reliably render visible PDF canvases with task cancellation (prevents concurrent canvas render crashes)
  useEffect(() => {
    if (activeMode !== 'edit-pdf' || !originalBytes || pagesState.length === 0) return;
    const pdfjs = getPdfJs();
    if (!pdfjs) return;

    let cancelled = false;
    let loadingTask: any = null;

    const runRender = async () => {
      try {
        loadingTask = pdfjs.getDocument({ data: originalBytes.slice(0) });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        for (const pageMeta of pagesState) {
          if (cancelled || pageMeta.deleted) continue;
          const canvas = document.getElementById(`preview-canvas-${pageMeta.id}`) as HTMLCanvasElement | null;
          if (!canvas) continue;

          // Cancel any in-flight render on the same canvas
          const existingTask = renderTasksRef.current[pageMeta.id];
          if (existingTask && typeof existingTask.cancel === 'function') {
            try {
              existingTask.cancel();
            } catch {
              // ignore cancel error
            }
          }

          try {
            const page = await pdfDoc.getPage(pageMeta.pageNumber);
            if (cancelled) return;
            const viewport = page.getViewport({ scale: 1.0, rotation: pageMeta.rotation });
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;

            const renderTask = page.render({ canvasContext: ctx, viewport });
            renderTasksRef.current[pageMeta.id] = renderTask;
            await renderTask.promise;
          } catch (err: any) {
            if (err?.name !== 'RenderingCancelledException') {
              console.error('Canvas render error:', err);
            }
          }
        }
      } catch (err) {
        if (!cancelled) console.error('PDF preview error:', err);
      }
    };

    const rafId = requestAnimationFrame(() => {
      runRender();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      Object.values(renderTasksRef.current).forEach((task: any) => {
        if (task && typeof task.cancel === 'function') {
          try {
            task.cancel();
          } catch {
            // ignore
          }
        }
      });
      renderTasksRef.current = {};
      if (loadingTask && typeof loadingTask.destroy === 'function') {
        try {
          loadingTask.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, [activeMode, originalBytes, pagesState]);

  const activePages = pagesState.filter((p) => !p.deleted);

  useEffect(() => {
    if (activePages.length > 0 && !activePages.some((p) => p.id === targetPageId)) {
      setTargetPageId(activePages[0].id);
    }
  }, [pagesState, targetPageId]);

  const hydratePdfBytes = async (bytes: Uint8Array, name: string, size: number) => {
    const pdfjs = getPdfJs();
    if (!pdfjs) {
      showToast('error', 'PDF rendering engine is still loading. Please try again in a second.');
      return;
    }

    setFileName(name);
    setFileSize(size);
    setOriginalBytes(bytes);
    setExportedImages([]);
    setExtractedPages([]);
    setExtractedText('');
    setConfirmClear(false);

    const pdf = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;
    const pagesMeta: RenderedPage[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      pagesMeta.push({
        id: `page-${i}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: i,
        rotation: 0,
        deleted: false
      });
    }
    setPagesState(pagesMeta);
    setOverlays([]);
    if (pagesMeta.length > 0) setTargetPageId(pagesMeta[0].id);

    showToast('success', `Loaded "${name}" (${pdf.numPages} ${pdf.numPages === 1 ? 'page' : 'pages'}).`);
  };

  const loadPDFFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showToast('error', 'Please select a valid PDF (.pdf) document.');
      return;
    }
    try {
      setLoading(true);
      const bytes = new Uint8Array(await file.arrayBuffer());
      await hydratePdfBytes(bytes, file.name, file.size);
    } catch (err: any) {
      showToast('error', `Could not open PDF: ${err?.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const loadSamplePDF = async () => {
    try {
      setLoading(true);
      const bytes = await generateSamplePdfBytes();
      await hydratePdfBytes(bytes, 'mypdfconverto_sample.pdf', bytes.byteLength);
    } catch (err: any) {
      showToast('error', `Could not generate sample PDF: ${err?.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleDropPdf = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) loadPDFFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadPDFFile(file);
    e.target.value = '';
  };

  // Page manipulations (reactive useEffect handles re-rendering safely)
  const rotatePage = (pageId: string, angle: number) => {
    if (!originalBytes) return;
    setPagesState((prev) =>
      prev.map((p) => {
        if (p.id !== pageId) return p;
        let nextRot = (p.rotation + angle) % 360;
        if (nextRot < 0) nextRot += 360;
        return { ...p, rotation: nextRot };
      })
    );
  };

  const duplicatePage = (pageId: string) => {
    if (!originalBytes) return;
    setPagesState((prev) => {
      const idx = prev.findIndex((p) => p.id === pageId);
      if (idx === -1) return prev;
      const src = prev[idx];
      const clone: RenderedPage = {
        ...src,
        id: `page-${src.pageNumber}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      };
      return [...prev.slice(0, idx + 1), clone, ...prev.slice(idx + 1)];
    });
    showToast('info', 'Duplicated page sheet.');
  };

  const movePage = (pageId: string, direction: -1 | 1) => {
    if (!originalBytes) return;
    setPagesState((prev) => {
      const activeList = prev.filter((p) => !p.deleted);
      const activeIdx = activeList.findIndex((p) => p.id === pageId);
      const swapIdx = activeIdx + direction;
      if (activeIdx === -1 || swapIdx < 0 || swapIdx >= activeList.length) return prev;

      const fullIdxA = prev.findIndex((p) => p.id === activeList[activeIdx].id);
      const fullIdxB = prev.findIndex((p) => p.id === activeList[swapIdx].id);
      const updated = [...prev];
      const tmp = updated[fullIdxA];
      updated[fullIdxA] = updated[fullIdxB];
      updated[fullIdxB] = tmp;
      return updated;
    });
  };

  const deletePage = (pageId: string) => {
    if (activePages.length <= 1) {
      showToast('info', 'At least one page must remain in the document.');
      return;
    }
    setPagesState((prev) => prev.map((p) => (p.id === pageId ? { ...p, deleted: true } : p)));
    setOverlays((prev) => prev.filter((o) => o.pageId !== pageId));
  };

  // Signature pad helpers
  const getCanvasPoint = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height
    };
  };

  const startSign = (clientX: number, clientY: number) => {
    const canvas = signatureCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pt = getCanvasPoint(canvas, clientX, clientY);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setIsDrawing(true);
  };

  const moveSign = (clientX: number, clientY: number) => {
    if (!isDrawing) return;
    const canvas = signatureCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(canvas, clientX, clientY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const stopSign = () => setIsDrawing(false);

  const clearSignaturePad = () => {
    const canvas = signatureCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  // Overlays
  const addOverlayText = () => {
    if (!targetPageId || !textStamp.trim()) return;
    setOverlays((prev) => [
      ...prev,
      {
        id: Date.now(),
        pageId: targetPageId,
        type: 'text',
        text: textStamp.trim(),
        size: textFontSize,
        color: textColor,
        xPercent: 14,
        yPercent: 14
      }
    ]);
    showToast('info', 'Text annotation placed. Drag it directly on the page preview.');
  };

  const handleImageStampUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !targetPageId) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (!dataUrl) return;
      setOverlays((prev) => [
        ...prev,
        {
          id: Date.now(),
          pageId: targetPageId,
          type: 'image',
          imageSrc: dataUrl,
          xPercent: 20,
          yPercent: 20
        }
      ]);
      showToast('info', 'Image stamp placed. Drag to position.');
    };
    reader.readAsDataURL(file);
  };

  const placeSignatureOverlay = () => {
    const canvas = signatureCanvasRef.current;
    if (!canvas || !targetPageId) return;
    const blank = document.createElement('canvas');
    blank.width = canvas.width;
    blank.height = canvas.height;
    const dataUrl = canvas.toDataURL('image/png');
    if (dataUrl === blank.toDataURL('image/png')) {
      showToast('info', 'Draw your signature on the pad first.');
      return;
    }
    setOverlays((prev) => [
      ...prev,
      {
        id: Date.now(),
        pageId: targetPageId,
        type: 'signature',
        imageSrc: dataUrl,
        xPercent: 28,
        yPercent: 68
      }
    ]);
    clearSignaturePad();
    showToast('info', 'Signature added. Drag it into position on the page.');
  };

  const removeOverlay = (id: number) => setOverlays((prev) => prev.filter((o) => o.id !== id));

  // Compile & Download Edited PDF
  const compileAndDownloadPDF = async () => {
    if (!originalBytes) return;
    try {
      setProcessing(true);
      const sourceDoc = await PDFDocument.load(originalBytes);
      const outputDoc = await PDFDocument.create();
      const boldFont = await outputDoc.embedFont(StandardFonts.HelveticaBold);
      const runningFontEnum =
        headerFooterConfig.fontKey === 'times'
          ? StandardFonts.TimesRoman
          : headerFooterConfig.fontKey === 'courier'
          ? StandardFonts.Courier
          : StandardFonts.Helvetica;
      const runningFont = await outputDoc.embedFont(runningFontEnum);

      const hfHex = headerFooterConfig.color.replace('#', '');
      const hfR = hfHex.length === 6 ? parseInt(hfHex.slice(0, 2), 16) / 255 : 0.28;
      const hfG = hfHex.length === 6 ? parseInt(hfHex.slice(2, 4), 16) / 255 : 0.33;
      const hfB = hfHex.length === 6 ? parseInt(hfHex.slice(4, 6), 16) / 255 : 0.41;
      const runningColor = rgb(
        Number.isFinite(hfR) ? hfR : 0.28,
        Number.isFinite(hfG) ? hfG : 0.33,
        Number.isFinite(hfB) ? hfB : 0.41
      );

      const visibleList = pagesState.filter((p) => !p.deleted);

      for (let i = 0; i < visibleList.length; i++) {
        const pageMeta = visibleList[i];
        const [copiedPage] = await outputDoc.copyPages(sourceDoc, [pageMeta.pageNumber - 1]);

        if (pageMeta.rotation !== 0) {
          const currentRot = copiedPage.getRotation();
          copiedPage.setRotation(degrees((currentRot.angle + pageMeta.rotation) % 360));
        }

        const width = copiedPage.getWidth();
        const height = copiedPage.getHeight();

        // Diagonal Watermark
        if (watermarkText.trim() !== '') {
          const safeWatermark = sanitizeWinAnsi(watermarkText.trim());
          if (safeWatermark) {
            copiedPage.drawText(safeWatermark, {
              x: width / 5,
              y: height / 3,
              size: watermarkSize,
              font: boldFont,
              color: rgb(0.65, 0.68, 0.72),
              opacity: Math.max(0.05, Math.min(1, watermarkOpacity / 100)),
              rotate: degrees(45)
            });
          }
        }

        // Automated Page Numbers, Running Headers & Running Footers
        if (hasAnyHeaderFooterStamp(headerFooterConfig)) {
          const zones = resolvePageRunningZones(headerFooterConfig, i, visibleList.length);
          const sideInset = Math.max(24, Math.min(60, headerFooterConfig.marginPt + 10));
          const verticalInset = Math.max(16, Math.min(54, headerFooterConfig.marginPt));
          const rfSize = headerFooterConfig.fontSize;

          const drawBandSlot = (text: string, align: 'left' | 'center' | 'right', yPos: number) => {
            const clean = sanitizeWinAnsi(text.trim());
            if (!clean) return;
            const tw = runningFont.widthOfTextAtSize(clean, rfSize);
            const xPos =
              align === 'center'
                ? (width - tw) / 2
                : align === 'right'
                ? width - tw - sideInset
                : sideInset;
            copiedPage.drawText(clean, {
              x: Math.max(12, xPos),
              y: yPos,
              size: rfSize,
              font: runningFont,
              color: runningColor
            });
          };

          if (zones.hasHeader) {
            const topY = height - verticalInset;
            drawBandSlot(zones.top.left, 'left', topY);
            drawBandSlot(zones.top.center, 'center', topY);
            drawBandSlot(zones.top.right, 'right', topY);

            if (headerFooterConfig.showDividerRule) {
              copiedPage.drawLine({
                start: { x: sideInset, y: topY - 6 },
                end: { x: width - sideInset, y: topY - 6 },
                thickness: 0.6,
                color: runningColor,
                opacity: 0.28
              });
            }
          }

          if (zones.hasFooter) {
            const bottomY = Math.max(12, verticalInset - rfSize * 0.2);
            drawBandSlot(zones.bottom.left, 'left', bottomY);
            drawBandSlot(zones.bottom.center, 'center', bottomY);
            drawBandSlot(zones.bottom.right, 'right', bottomY);

            if (headerFooterConfig.showDividerRule) {
              copiedPage.drawLine({
                start: { x: sideInset, y: bottomY + rfSize + 4 },
                end: { x: width - sideInset, y: bottomY + rfSize + 4 },
                thickness: 0.6,
                color: runningColor,
                opacity: 0.28
              });
            }
          }
        }

        // Overlays
        const pageOverlays = overlays.filter((o) => o.pageId === pageMeta.id);
        for (const overlay of pageOverlays) {
          const targetX = (overlay.xPercent * width) / 100;
          const topDownY = (overlay.yPercent * height) / 100;

          if (overlay.type === 'text') {
            const safeText = sanitizeWinAnsi(overlay.text || '');
            if (!safeText) continue;
            const fontSizeVal = overlay.size || 16;
            const hex = overlay.color || '#0f172a';
            const r = parseInt(hex.substring(1, 3), 16) / 255;
            const g = parseInt(hex.substring(3, 5), 16) / 255;
            const b = parseInt(hex.substring(5, 7), 16) / 255;
            copiedPage.drawText(safeText, {
              x: targetX,
              y: Math.max(8, height - topDownY - fontSizeVal * 0.85),
              size: fontSizeVal,
              font: boldFont,
              color: rgb(r, g, b)
            });
          } else if ((overlay.type === 'image' || overlay.type === 'signature') && overlay.imageSrc) {
            let embeddedImage;
            if (overlay.imageSrc.startsWith('data:image/jpeg') || overlay.imageSrc.startsWith('data:image/jpg')) {
              const rawBytes = dataUrlToUint8Array(overlay.imageSrc);
              embeddedImage = await outputDoc.embedJpg(rawBytes);
            } else {
              const pngBytes = await convertImageDataUrlToPngBytes(overlay.imageSrc);
              embeddedImage = await outputDoc.embedPng(pngBytes);
            }
            const maxW = overlay.type === 'signature' ? width * 0.28 : width * 0.24;
            const scale = Math.min(1, maxW / embeddedImage.width);
            const dims = embeddedImage.scale(scale);
            copiedPage.drawImage(embeddedImage, {
              x: targetX,
              y: Math.max(8, height - topDownY - dims.height),
              width: dims.width,
              height: dims.height
            });
          }
        }

        outputDoc.addPage(copiedPage);
      }

      const finalPdfBytes = await outputDoc.save({ useObjectStreams: true });
      triggerBlobDownload(
        new Blob([new Uint8Array(finalPdfBytes)], { type: 'application/pdf' }),
        `edited_${fileName || 'document.pdf'}`
      );
      showToast('success', 'Edited PDF exported and downloaded.');
    } catch (err: any) {
      showToast('error', `Export failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  // Split & Extract PDF
  const executeSplitPDF = async (preset?: string) => {
    if (!originalBytes) return;
    const spec = preset ?? splitRange;
    try {
      setProcessing(true);
      const sourceDoc = await PDFDocument.load(originalBytes);
      const outDoc = await PDFDocument.create();
      const totalPages = sourceDoc.getPageCount();
      const indices = parsePageRange(spec, totalPages);

      if (indices.length === 0) {
        showToast(
          'error',
          spec === 'even' && totalPages < 2
            ? 'No even pages exist in a 1-page document.'
            : `Enter valid page numbers between 1 and ${totalPages} (or "odd", "even").`
        );
        return;
      }

      const copied = await outDoc.copyPages(sourceDoc, indices);
      copied.forEach((p) => outDoc.addPage(p));
      const outBytes = await outDoc.save({ useObjectStreams: true });
      triggerBlobDownload(
        new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
        `split_${spec.replace(/\s+/g, '')}_${fileName || 'document.pdf'}`
      );
      showToast('success', `Extracted ${indices.length} page(s) into a new PDF.`);
    } catch (err: any) {
      showToast('error', `Split failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  // Compress PDF
  const executeCompressPDF = async () => {
    if (!originalBytes) return;
    try {
      setProcessing(true);
      const sourceDoc = await PDFDocument.load(originalBytes);
      const compressedBytes = await sourceDoc.save({
        useObjectStreams: true,
        addDefaultPage: false
      });
      triggerBlobDownload(
        new Blob([new Uint8Array(compressedBytes)], { type: 'application/pdf' }),
        `compressed_${fileName || 'document.pdf'}`
      );
      const savedPct =
        fileSize > 0
          ? Math.max(0, Math.round(((fileSize - compressedBytes.byteLength) / fileSize) * 100))
          : 0;
      showToast(
        'success',
        `Compressed PDF ready (${formatBytes(fileSize)} → ${formatBytes(compressedBytes.byteLength)}${savedPct > 0 ? `, saved ${savedPct}%` : ''}).`
      );
    } catch (err: any) {
      showToast('error', `Compression failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  const clearWorkspace = () => {
    setOriginalBytes(null);
    setFileName('');
    setFileSize(0);
    setPagesState([]);
    setOverlays([]);
    setExportedImages([]);
    setExtractedPages([]);
    setExtractedText('');
    setConfirmClear(false);
    showToast('info', 'Document cleared from browser memory.');
  };

  // =========================================================
  // IMAGES TO PDF
  // =========================================================
  const addImagesToQueue = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newItems: QueuedImage[] = [];

    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });

      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve({ w: 800, h: 600 });
        img.src = dataUrl;
      });

      newItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        size: file.size,
        dataUrl,
        width: dims.w,
        height: dims.h
      });
    }

    if (newItems.length === 0) {
      showToast('error', 'Please pick valid JPG, PNG, or WebP images.');
      return;
    }

    setQueuedImages((prev) => [...prev, ...newItems]);
    showToast('success', `Queued ${newItems.length} ${newItems.length === 1 ? 'image' : 'images'}.`);
  };

  const moveQueuedImage = (index: number, dir: -1 | 1) => {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= queuedImages.length) return;
    const next = [...queuedImages];
    const tmp = next[index];
    next[index] = next[swapIdx];
    next[swapIdx] = tmp;
    setQueuedImages(next);
  };

  const convertImagesToPdf = async () => {
    if (queuedImages.length === 0) return;
    try {
      setProcessing(true);
      const pdfDoc = await PDFDocument.create();

      for (const item of queuedImages) {
        let embedded;
        if (item.dataUrl.startsWith('data:image/jpeg') || item.dataUrl.startsWith('data:image/jpg')) {
          const bytes = dataUrlToUint8Array(item.dataUrl);
          embedded = await pdfDoc.embedJpg(bytes);
        } else {
          const pngBytes = await convertImageDataUrlToPngBytes(item.dataUrl);
          embedded = await pdfDoc.embedPng(pngBytes);
        }

        if (imgPageSize === 'auto') {
          const page = pdfDoc.addPage([embedded.width + imgMargin * 2, embedded.height + imgMargin * 2]);
          page.drawImage(embedded, {
            x: imgMargin,
            y: imgMargin,
            width: embedded.width,
            height: embedded.height
          });
        } else {
          const [pageW, pageH] =
            imgPageSize === 'a4'
              ? PageSizes.A4
              : imgPageSize === 'a4-landscape'
              ? [PageSizes.A4[1], PageSizes.A4[0]]
              : PageSizes.Letter;
          const page = pdfDoc.addPage([pageW, pageH]);
          const availW = pageW - imgMargin * 2;
          const availH = pageH - imgMargin * 2;
          const scale = Math.min(availW / embedded.width, availH / embedded.height);
          const drawW = embedded.width * scale;
          const drawH = embedded.height * scale;
          page.drawImage(embedded, {
            x: (pageW - drawW) / 2,
            y: (pageH - drawH) / 2,
            width: drawW,
            height: drawH
          });
        }
      }

      const outBytes = await pdfDoc.save({ useObjectStreams: true });
      triggerBlobDownload(
        new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
        'mypdfconverto_images.pdf'
      );
      showToast('success', `Converted ${queuedImages.length} image(s) into a print-ready PDF.`);
    } catch (err: any) {
      showToast('error', `Conversion failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  // =========================================================
  // PDF TO IMAGES (PNG / JPG / WEBP)
  // =========================================================
  const convertPdfToImages = async () => {
    if (!originalBytes) return;
    const pdfjs = getPdfJs();
    if (!pdfjs) {
      showToast('error', 'PDF engine is still loading.');
      return;
    }

    try {
      setProcessing(true);
      const pdf = await pdfjs.getDocument({ data: originalBytes.slice(0) }).promise;
      const targetZeroBased = parsePageRange(exportPageRange, pdf.numPages);
      if (targetZeroBased.length === 0) {
        showToast('error', `Enter valid pages between 1 and ${pdf.numPages}, or "all".`);
        return;
      }

      const results: ExportedPageImage[] = [];
      const mime =
        exportFormat === 'png'
          ? 'image/png'
          : exportFormat === 'webp'
          ? 'image/webp'
          : 'image/jpeg';

      for (const idx of targetZeroBased) {
        const pageNum = idx + 1;
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: exportScale });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        if (exportFormat === 'jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        await page.render({ canvasContext: ctx, viewport }).promise;
        results.push({
          pageNumber: pageNum,
          dataUrl: canvas.toDataURL(mime, 0.92),
          width: Math.round(viewport.width),
          height: Math.round(viewport.height)
        });
      }

      setExportedImages(results);
      showToast('success', `Rendered ${results.length} page(s) to ${exportFormat.toUpperCase()}.`);
    } catch (err: any) {
      showToast('error', `Image export failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  const downloadAllImagesZip = async () => {
    if (exportedImages.length === 0) return;
    try {
      setProcessing(true);
      const zip = new JSZip();
      const base = (fileName || 'document').replace(/\.pdf$/i, '');
      const firstUrl = exportedImages[0]?.dataUrl || '';
      const resolvedExt = firstUrl.startsWith('data:image/webp')
        ? 'webp'
        : firstUrl.startsWith('data:image/jpeg')
        ? 'jpg'
        : 'png';

      exportedImages.forEach((img) => {
        const base64Data = img.dataUrl.split(',')[1];
        zip.file(`${base}_page_${img.pageNumber}.${resolvedExt}`, base64Data, { base64: true });
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(blob, `${base}_pages_${resolvedExt}.zip`);
      showToast('success', 'Downloaded ZIP archive with all converted page images.');
    } catch (err: any) {
      showToast('error', `ZIP creation failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  // =========================================================
  // PDF TO TEXT / MARKDOWN / JSON
  // =========================================================
  const extractPdfText = async () => {
    if (!originalBytes) return;
    const pdfjs = getPdfJs();
    if (!pdfjs) {
      showToast('error', 'PDF engine is still loading.');
      return;
    }

    try {
      setProcessing(true);
      const pdf = await pdfjs.getDocument({ data: originalBytes.slice(0) }).promise;
      const pagesOut: ExtractedPageText[] = [];

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const strings = content.items
          .map((item: any) => ('str' in item ? item.str : ''))
          .filter(Boolean);
        pagesOut.push({
          page: i,
          text: strings.join(' ').replace(/\s+/g, ' ').trim()
        });
      }

      setExtractedPages(pagesOut);
      setExtractedText(pagesOut.map((p) => `--- Page ${p.page} ---\n${p.text}`).join('\n\n'));
      showToast('success', `Extracted text from ${pdf.numPages} page(s).`);
    } catch (err: any) {
      showToast('error', `Text extraction failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  const copyExtractedText = async () => {
    if (!extractedText) return;
    try {
      await navigator.clipboard.writeText(extractedText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      showToast('error', 'Clipboard access was blocked by the browser.');
    }
  };

  const downloadExtractedFormat = (format: 'txt' | 'md' | 'json') => {
    if (!extractedText) return;
    const base = (fileName || 'document').replace(/\.pdf$/i, '');

    if (format === 'txt') {
      triggerBlobDownload(new Blob([extractedText], { type: 'text/plain;charset=utf-8' }), `${base}.txt`);
    } else if (format === 'md') {
      const md = extractedPages.map((p) => `## Page ${p.page}\n\n${p.text}`).join('\n\n---\n\n');
      triggerBlobDownload(new Blob([md || extractedText], { type: 'text/markdown;charset=utf-8' }), `${base}.md`);
    } else {
      const payload = JSON.stringify(
        {
          source: fileName || 'document.pdf',
          exportedBy: 'mypdfconverto.com',
          pageCount: extractedPages.length,
          pages: extractedPages
        },
        null,
        2
      );
      triggerBlobDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), `${base}.json`);
    }
  };

  const wordCount = extractedText.trim() ? extractedText.trim().split(/\s+/).length : 0;
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 220));
  const searchMatchCount =
    textSearch.trim() && extractedText
      ? (extractedText.match(new RegExp(textSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')) || []).length
      : 0;

  const modeTabs: { id: WorkspaceMode; label: string; icon: React.ReactNode }[] = [
    { id: 'edit-pdf', label: 'Edit & Organize', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'batch-merge', label: 'Batch Merger', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'batch-watermark', label: 'Batch Watermark', icon: <Stamp className="w-3.5 h-3.5" /> },
    { id: 'qr-watermark', label: 'QR Stamp', icon: <QrCode className="w-3.5 h-3.5" /> },
    { id: 'images-to-pdf', label: 'Images to PDF', icon: <Images className="w-3.5 h-3.5" /> },
    { id: 'pdf-to-images', label: 'PDF to Images', icon: <FileImage className="w-3.5 h-3.5" /> },
    { id: 'pdf-to-text', label: 'PDF to Text', icon: <FileType className="w-3.5 h-3.5" /> },
    { id: 'text-to-pdf', label: 'Text to PDF', icon: <FilePlus2 className="w-3.5 h-3.5" /> },
    { id: 'metadata-inspector', label: 'Metadata & Privacy', icon: <ShieldCheck className="w-3.5 h-3.5" /> }
  ];

  const usesSharedPdf =
    activeMode === 'edit-pdf' ||
    activeMode === 'qr-watermark' ||
    activeMode === 'pdf-to-images' ||
    activeMode === 'pdf-to-text' ||
    activeMode === 'metadata-inspector';

  return (
    <div
      className="bg-white dark:bg-slate-900 rounded-2xl border border-stone-200 dark:border-slate-800 overflow-hidden shadow-sm"
      id="converter-workspace"
    >
      {/* Top Studio Bar: Mode Switcher + Theme Toggle */}
      <div className="bg-stone-50 dark:bg-slate-950/70 border-b border-stone-200 dark:border-slate-800 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-stone-200/70 dark:bg-slate-800/80 rounded-xl overflow-x-auto max-w-full">
          {modeTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onModeChange(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeMode === tab.id
                  ? 'bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {originalBytes && usesSharedPdf && (
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono text-slate-800 dark:text-slate-200 truncate max-w-[140px]" title={fileName}>
                {fileName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{activePages.length}p</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatBytes(fileSize)}</span>
              {!confirmClear ? (
                <button
                  onClick={() => setConfirmClear(true)}
                  className="text-red-600 dark:text-red-400 hover:underline font-semibold ml-1 whitespace-nowrap cursor-pointer"
                >
                  Clear
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 ml-1">
                  <button
                    onClick={clearWorkspace}
                    className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Yes
                  </button>
                  <button
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-0.5 rounded bg-stone-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                  >
                    No
                  </button>
                </span>
              )}
            </div>
          )}

          <button
            onClick={onToggleDarkMode}
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Status Notification Bar */}
      {toast && (
        <div
          className={`px-5 py-3 border-b text-xs font-medium flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
              : toast.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-200'
              : 'bg-stone-100 dark:bg-slate-800/80 border-stone-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Hidden shared PDF input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="application/pdf"
        className="hidden"
      />

      {/* ================================================================= */}
      {/* TAB 1: EDIT & ORGANIZE PDF                                        */}
      {/* ================================================================= */}
      {activeMode === 'edit-pdf' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-stone-200 dark:divide-slate-800">
          {/* Left Toolbox */}
          <div className="xl:col-span-4 p-5 md:p-6 bg-stone-50/50 dark:bg-slate-950/30 flex flex-col justify-between">
            <div>
              {!originalBytes ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDropPdf}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-8 bg-white dark:bg-slate-900 text-center cursor-pointer hover:border-red-500 transition-colors"
                >
                  <Upload className="w-9 h-9 text-red-600 mx-auto mb-3" />
                  <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                    {loading ? 'Loading PDF...' : 'Drop a PDF or Click to Browse'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Annotate, sign, number pages, add headers, watermark, duplicate, split, or compress locally.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <span className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg">
                      Choose PDF File
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        loadSamplePDF();
                      }}
                      className="px-3.5 py-2 border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-red-600" /> Try Sample PDF
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Target Page Selector */}
                  <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Active Page for Overlays
                      </label>
                      <button
                        onClick={clearWorkspace}
                        className="md:hidden text-xs font-semibold text-red-600 cursor-pointer"
                      >
                        Clear File
                      </button>
                    </div>
                    <select
                      value={targetPageId}
                      onChange={(e) => setTargetPageId(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    >
                      {activePages.map((p, idx) => (
                        <option key={p.id} value={p.id}>
                          Page {idx + 1} (Source #{p.pageNumber})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Text Annotation */}
                  <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                    <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-3">
                      <Type className="w-3.5 h-3.5 text-red-600" /> Text Annotation
                    </h4>
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={textStamp}
                        onChange={(e) => setTextStamp(e.target.value)}
                        className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        placeholder="Enter stamp text..."
                      />
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">Size</label>
                          <input
                            type="number"
                            min={8}
                            max={96}
                            value={textFontSize}
                            onChange={(e) => setTextFontSize(Number(e.target.value))}
                            className="w-full text-xs px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">Color</label>
                          <input
                            type="color"
                            value={textColor}
                            onChange={(e) => setTextColor(e.target.value)}
                            className="w-12 h-8 p-0.5 border border-stone-200 dark:border-slate-700 rounded-lg cursor-pointer bg-white"
                          />
                        </div>
                      </div>
                      <button
                        onClick={addOverlayText}
                        className="w-full py-2 px-3 bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        Place Text on Page
                      </button>
                    </div>
                  </div>

                  {/* Automated Page Numbers, Running Headers & Footers */}
                  <HeaderFooterControls
                    config={headerFooterConfig}
                    totalPages={activePages.length}
                    onChange={setHeaderFooterConfig}
                  />

                  {/* Signature Pad */}
                  <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                    <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-2">
                      <PenTool className="w-3.5 h-3.5 text-red-600" /> Handwritten Signature
                    </h4>
                    <canvas
                      ref={signatureCanvasRef}
                      width={280}
                      height={96}
                      onMouseDown={(e) => startSign(e.clientX, e.clientY)}
                      onMouseMove={(e) => moveSign(e.clientX, e.clientY)}
                      onMouseUp={stopSign}
                      onMouseLeave={stopSign}
                      onTouchStart={(e) => {
                        e.preventDefault();
                        const t = e.touches[0];
                        if (t) startSign(t.clientX, t.clientY);
                      }}
                      onTouchMove={(e) => {
                        e.preventDefault();
                        const t = e.touches[0];
                        if (t) moveSign(t.clientX, t.clientY);
                      }}
                      onTouchEnd={stopSign}
                      className="border border-stone-200 dark:border-slate-700 rounded-lg bg-white cursor-crosshair w-full h-[96px] touch-none"
                    />
                    <div className="flex gap-2 mt-2.5">
                      <button
                        onClick={clearSignaturePad}
                        className="flex-1 py-1.5 px-3 border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-50 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Clear
                      </button>
                      <button
                        onClick={placeSignatureOverlay}
                        className="flex-1 py-1.5 px-3 bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Add Signature
                      </button>
                    </div>
                  </div>

                  {/* Logo Stamp + Watermark */}
                  <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <ImageIcon className="w-3.5 h-3.5 text-red-600" /> Logo Stamp
                      </h4>
                      <button
                        onClick={() => imageInputRef.current?.click()}
                        className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                      >
                        Upload Image
                      </button>
                      <input
                        type="file"
                        ref={imageInputRef}
                        onChange={handleImageStampUpload}
                        accept="image/*"
                        className="hidden"
                      />
                    </div>

                    <div className="pt-3 border-t border-stone-100 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <Bookmark className="w-3.5 h-3.5 text-red-600" /> Diagonal Watermark
                        </h4>
                        <button
                          type="button"
                          onClick={() => onModeChange('batch-watermark')}
                          className="text-[11px] font-semibold text-red-600 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Advanced Batch →
                        </button>
                      </div>
                      <input
                        type="text"
                        value={watermarkText}
                        onChange={(e) => setWatermarkText(e.target.value)}
                        placeholder="Optional watermark text..."
                        className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      />
                      {watermarkText.trim() && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">Size</label>
                            <input
                              type="number"
                              min={12}
                              max={120}
                              value={watermarkSize}
                              onChange={(e) => setWatermarkSize(Number(e.target.value))}
                              className="w-full text-xs px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">Opacity %</label>
                            <input
                              type="number"
                              min={5}
                              max={100}
                              value={watermarkOpacity}
                              onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                              className="w-full text-xs px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 tabular-nums"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Split & Compress */}
                  <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                    <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-red-600" /> Split &amp; Compress
                    </h4>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={splitRange}
                        onChange={(e) => setSplitRange(e.target.value)}
                        placeholder="e.g. 1-2, 4"
                        className="flex-1 text-xs font-mono px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      />
                      <button
                        onClick={() => executeSplitPDF()}
                        disabled={processing}
                        className="px-3.5 py-2 bg-slate-900 dark:bg-white dark:text-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        Extract
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => executeSplitPDF('odd')}
                        disabled={processing}
                        className="flex-1 py-1.5 px-2.5 border border-stone-200 dark:border-slate-700 hover:bg-stone-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold rounded-lg cursor-pointer"
                      >
                        Odd Pages
                      </button>
                      <button
                        onClick={() => executeSplitPDF('even')}
                        disabled={processing}
                        className="flex-1 py-1.5 px-2.5 border border-stone-200 dark:border-slate-700 hover:bg-stone-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold rounded-lg cursor-pointer"
                      >
                        Even Pages
                      </button>
                      <button
                        onClick={executeCompressPDF}
                        disabled={processing}
                        className="flex-1 py-1.5 px-2.5 border border-stone-200 dark:border-slate-700 hover:border-red-400 text-slate-800 dark:text-slate-100 text-[11px] font-semibold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Minimize2 className="w-3 h-3 text-red-600" /> Compress
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {originalBytes && (
              <div className="mt-6 pt-4 border-t border-stone-200 dark:border-slate-800">
                <button
                  onClick={compileAndDownloadPDF}
                  disabled={processing}
                  className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {processing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> Exporting PDF...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" /> Download Edited PDF
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Right Preview Stage */}
          <div className="xl:col-span-8 p-5 md:p-8 canvas-backdrop min-h-[540px] flex flex-col items-center justify-center">
            {!originalBytes ? (
              <div className="text-center max-w-md py-10">
                <div className="w-14 h-14 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl flex items-center justify-center mx-auto mb-4 text-red-600">
                  <FileText className="w-7 h-7" />
                </div>
                <h3 className="font-display font-semibold text-slate-900 dark:text-white text-lg">
                  Visual Page Studio
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  Drop a PDF on the left or click <strong>Try Sample PDF</strong> to inspect every sheet, reorder or duplicate pages, drag signatures and annotations, and export cleanly.
                </p>
              </div>
            ) : (
              <div className="w-full space-y-6 flex flex-col items-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Reorder, rotate, duplicate, or remove pages individually. Drag stamps anywhere over a sheet.
                </p>

                {activePages.map((page, visibleIdx) => {
                  const pageOverlays = overlays.filter((o) => o.pageId === page.id);
                  const runningZones = hasAnyHeaderFooterStamp(headerFooterConfig)
                    ? resolvePageRunningZones(headerFooterConfig, visibleIdx, activePages.length)
                    : null;
                  const runningFontCss =
                    headerFooterConfig.fontKey === 'times'
                      ? 'Georgia, "Times New Roman", serif'
                      : headerFooterConfig.fontKey === 'courier'
                      ? '"JetBrains Mono", "Courier New", monospace'
                      : '"Plus Jakarta Sans", Helvetica, Arial, sans-serif';
                  return (
                    <div
                      key={page.id}
                      className="relative bg-white dark:bg-slate-900 rounded-xl border border-stone-200 dark:border-slate-800 shadow-sm p-3 max-w-full"
                    >
                      <div className="flex items-center justify-between gap-4 pb-2.5 mb-2.5 border-b border-stone-100 dark:border-slate-800">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                          Page {visibleIdx + 1} of {activePages.length}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => movePage(page.id, -1)}
                            disabled={visibleIdx === 0}
                            title="Move Up"
                            className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => movePage(page.id, 1)}
                            disabled={visibleIdx === activePages.length - 1}
                            title="Move Down"
                            className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => rotatePage(page.id, -90)}
                            title="Rotate Left"
                            className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => rotatePage(page.id, 90)}
                            title="Rotate Right"
                            className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => duplicatePage(page.id)}
                            title="Duplicate Page"
                            className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deletePage(page.id)}
                            title="Remove Page"
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="relative inline-block overflow-hidden rounded-lg bg-white border border-stone-200/70">
                        <canvas id={`preview-canvas-${page.id}`} className="block max-w-full" />

                        {/* Live Running Header Preview */}
                        {runningZones?.hasHeader && (
                          <div
                            className="absolute inset-x-0 pointer-events-none select-none"
                            style={{
                              top: `${Math.max(8, headerFooterConfig.marginPt * 0.72)}px`,
                              paddingLeft: `${Math.max(16, (headerFooterConfig.marginPt + 10) * 0.85)}px`,
                              paddingRight: `${Math.max(16, (headerFooterConfig.marginPt + 10) * 0.85)}px`,
                              fontFamily: runningFontCss,
                              fontSize: `${Math.max(8, headerFooterConfig.fontSize)}px`,
                              color: headerFooterConfig.color,
                              lineHeight: 1.2
                            }}
                          >
                            <div
                              className="grid grid-cols-3 items-center gap-2 pb-1"
                              style={{
                                borderBottom: headerFooterConfig.showDividerRule
                                  ? `1px solid ${headerFooterConfig.color}44`
                                  : 'none'
                              }}
                            >
                              <span className="text-left truncate">{runningZones.top.left}</span>
                              <span className="text-center truncate">{runningZones.top.center}</span>
                              <span className="text-right truncate">{runningZones.top.right}</span>
                            </div>
                          </div>
                        )}

                        {/* Live Running Footer Preview */}
                        {runningZones?.hasFooter && (
                          <div
                            className="absolute inset-x-0 pointer-events-none select-none"
                            style={{
                              bottom: `${Math.max(8, headerFooterConfig.marginPt * 0.65)}px`,
                              paddingLeft: `${Math.max(16, (headerFooterConfig.marginPt + 10) * 0.85)}px`,
                              paddingRight: `${Math.max(16, (headerFooterConfig.marginPt + 10) * 0.85)}px`,
                              fontFamily: runningFontCss,
                              fontSize: `${Math.max(8, headerFooterConfig.fontSize)}px`,
                              color: headerFooterConfig.color,
                              lineHeight: 1.2
                            }}
                          >
                            <div
                              className="grid grid-cols-3 items-center gap-2 pt-1"
                              style={{
                                borderTop: headerFooterConfig.showDividerRule
                                  ? `1px solid ${headerFooterConfig.color}44`
                                  : 'none'
                              }}
                            >
                              <span className="text-left truncate">{runningZones.bottom.left}</span>
                              <span className="text-center truncate">{runningZones.bottom.center}</span>
                              <span className="text-right truncate">{runningZones.bottom.right}</span>
                            </div>
                          </div>
                        )}

                        {pageOverlays.map((overlay) => (
                          <div
                            key={overlay.id}
                            className="absolute border border-dashed border-red-600 bg-white/90 px-2 py-1 rounded shadow-sm flex items-center gap-1.5 cursor-move select-none touch-none"
                            style={{ left: `${overlay.xPercent}%`, top: `${overlay.yPercent}%` }}
                            onPointerDown={(e) => {
                              const parent = e.currentTarget.parentElement;
                              if (!parent) return;
                              const rect = parent.getBoundingClientRect();

                              const handlePointerMove = (moveEv: PointerEvent) => {
                                const x = ((moveEv.clientX - rect.left) / rect.width) * 100;
                                const y = ((moveEv.clientY - rect.top) / rect.height) * 100;
                                setOverlays((prev) =>
                                  prev.map((o) =>
                                    o.id === overlay.id
                                      ? {
                                          ...o,
                                          xPercent: Math.max(0, Math.min(x, 85)),
                                          yPercent: Math.max(0, Math.min(y, 90))
                                        }
                                      : o
                                  )
                                );
                              };

                              const handlePointerUp = () => {
                                document.removeEventListener('pointermove', handlePointerMove);
                                document.removeEventListener('pointerup', handlePointerUp);
                              };

                              document.addEventListener('pointermove', handlePointerMove);
                              document.addEventListener('pointerup', handlePointerUp);
                            }}
                          >
                            {overlay.type === 'text' && (
                              <span
                                style={{
                                  color: overlay.color,
                                  fontSize: `${Math.max(11, (overlay.size || 16) * 0.75)}px`,
                                  fontWeight: 700
                                }}
                              >
                                {overlay.text}
                              </span>
                            )}
                            {(overlay.type === 'image' || overlay.type === 'signature') && overlay.imageSrc && (
                              <img
                                src={overlay.imageSrc}
                                alt={overlay.type === 'signature' ? 'Signature' : 'Stamp'}
                                className="max-h-12 max-w-[120px] object-contain pointer-events-none"
                              />
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                removeOverlay(overlay.id);
                              }}
                              aria-label="Remove overlay"
                              className="p-0.5 rounded hover:bg-red-100 text-red-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: MULTI-FILE BATCH MERGER                                    */}
      {/* ================================================================= */}
      {activeMode === 'batch-merge' && <BatchMergePanel onNotify={showToast} />}

      {/* ================================================================= */}
      {/* TAB 3: BATCH WATERMARK CONFIGURATION                              */}
      {/* ================================================================= */}
      {activeMode === 'batch-watermark' && (
        <BatchWatermarkPanel
          currentStudioBytes={originalBytes}
          currentStudioName={fileName}
          currentStudioSize={fileSize}
          onNotify={showToast}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 4: QR CODE WATERMARKING & VERIFICATION                        */}
      {/* ================================================================= */}
      {activeMode === 'qr-watermark' && (
        <QrWatermarkPanel
          originalBytes={originalBytes}
          fileName={fileName}
          fileSize={fileSize}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onDropPdf={handleDropPdf}
          onLoadSample={loadSamplePDF}
          onNotify={showToast}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 3: IMAGES TO PDF                                              */}
      {/* ================================================================= */}
      {activeMode === 'images-to-pdf' && (
        <div className="p-6 md:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  addImagesToQueue(e.dataTransfer.files);
                }}
                onClick={() => multiImageInputRef.current?.click()}
                className="border-2 border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-7 bg-stone-50/70 dark:bg-slate-800/40 text-center cursor-pointer hover:border-red-500 transition-colors"
              >
                <Images className="w-9 h-9 text-red-600 mx-auto mb-3" />
                <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                  Add JPG, PNG, or WebP Images
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  Drag multiple photos or scans here, reorder them freely, and bundle into a clean PDF.
                </p>
                <span className="inline-block mt-4 px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg">
                  Select Images
                </span>
                <input
                  type="file"
                  ref={multiImageInputRef}
                  multiple
                  accept="image/*"
                  onChange={(e) => {
                    addImagesToQueue(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>

              <div className="bg-stone-50 dark:bg-slate-800/50 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">
                    Page Orientation &amp; Size
                  </label>
                  <select
                    value={imgPageSize}
                    onChange={(e) =>
                      setImgPageSize(e.target.value as 'a4' | 'a4-landscape' | 'letter' | 'auto')
                    }
                    className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="a4">A4 Portrait</option>
                    <option value="a4-landscape">A4 Landscape</option>
                    <option value="letter">US Letter</option>
                    <option value="auto">Fit Page to Original Image</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5 tabular-nums">
                    Page Margin ({imgMargin}px)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={4}
                    value={imgMargin}
                    onChange={(e) => setImgMargin(Number(e.target.value))}
                    className="w-full accent-red-600"
                  />
                </div>

                <button
                  onClick={convertImagesToPdf}
                  disabled={queuedImages.length === 0 || processing}
                  className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {processing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> Creating PDF...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" /> Convert {queuedImages.length || ''} Image
                      {queuedImages.length === 1 ? '' : 's'} to PDF
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-8">
              {queuedImages.length === 0 ? (
                <div className="h-full min-h-[340px] rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/50 dark:bg-slate-900/40 flex flex-col items-center justify-center text-center p-8">
                  <ImageIcon className="w-9 h-9 text-slate-400 mb-3" />
                  <h4 className="font-semibold text-slate-800 dark:text-slate-200 text-sm">
                    No images queued yet
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                    Add receipts, ID scans, slides, or photos to package them into a single clean PDF document.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {queuedImages.length} {queuedImages.length === 1 ? 'image' : 'images'} queued
                    </span>
                    <button
                      onClick={() => setQueuedImages([])}
                      className="text-xs text-red-600 hover:text-red-700 font-semibold cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {queuedImages.map((img, idx) => (
                      <div
                        key={img.id}
                        className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
                      >
                        <div className="h-36 bg-stone-100 dark:bg-slate-800 flex items-center justify-center p-2 overflow-hidden">
                          <img
                            src={img.dataUrl}
                            alt={img.name}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <div className="p-3 border-t border-stone-100 dark:border-slate-800 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {img.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              Page {idx + 1} · {formatBytes(img.size)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => moveQueuedImage(idx, -1)}
                              disabled={idx === 0}
                              title="Move Earlier"
                              className="p-1 rounded border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => moveQueuedImage(idx, 1)}
                              disabled={idx === queuedImages.length - 1}
                              title="Move Later"
                              className="p-1 rounded border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() =>
                                setQueuedImages((prev) => prev.filter((item) => item.id !== img.id))
                              }
                              title="Remove"
                              className="p-1 rounded border border-red-200 dark:border-red-900/60 text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: PDF TO IMAGES (PNG / JPG / WEBP)                           */}
      {/* ================================================================= */}
      {activeMode === 'pdf-to-images' && (
        <div className="p-6 md:p-8">
          {!originalBytes ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDropPdf}
              onClick={() => fileInputRef.current?.click()}
              className="max-w-lg mx-auto my-6 border-2 border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-10 bg-stone-50/70 dark:bg-slate-800/40 text-center cursor-pointer hover:border-red-500 transition-colors"
            >
              <FileImage className="w-10 h-10 text-red-600 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-900 dark:text-white text-base">
                Convert PDF Pages to PNG, JPG, or WebP
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Export all sheets or a custom page range at up to 3x print resolution and download individually or as a ZIP.
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <span className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg">
                  Choose PDF File
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    loadSamplePDF();
                  }}
                  className="px-4 py-2 border border-stone-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                >
                  Try Sample PDF
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-stone-200 dark:border-slate-800">
                <div className="flex flex-wrap items-end gap-3.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Format
                    </label>
                    <select
                      value={exportFormat}
                      onChange={(e) => setExportFormat(e.target.value as 'png' | 'jpeg' | 'webp')}
                      className="text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      <option value="png">PNG (Lossless)</option>
                      <option value="jpeg">JPG (Compact)</option>
                      <option value="webp">WebP (Web Optimized)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Resolution
                    </label>
                    <select
                      value={exportScale}
                      onChange={(e) => setExportScale(Number(e.target.value))}
                      className="text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      <option value={1.5}>Standard (1.5x)</option>
                      <option value={2}>High Resolution (2x)</option>
                      <option value={3}>Print Quality (3x)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Pages
                    </label>
                    <input
                      type="text"
                      value={exportPageRange}
                      onChange={(e) => setExportPageRange(e.target.value)}
                      placeholder="all or 1-3"
                      className="w-28 text-xs font-mono px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    onClick={convertPdfToImages}
                    disabled={processing}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {processing ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileImage className="w-3.5 h-3.5" />
                    )}
                    Render Images
                  </button>
                </div>

                {exportedImages.length > 0 && (
                  <button
                    onClick={downloadAllImagesZip}
                    disabled={processing}
                    className="px-4 py-2 bg-slate-900 dark:bg-white dark:text-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" /> Download ZIP ({exportedImages.length})
                  </button>
                )}
              </div>

              {exportedImages.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  Pick your format, resolution, and page range above, then click <strong>Render Images</strong>.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {exportedImages.map((img) => {
                    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
                    const base = (fileName || 'document').replace(/\.pdf$/i, '');
                    return (
                      <div
                        key={img.pageNumber}
                        className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden"
                      >
                        <div className="h-52 bg-stone-100 dark:bg-slate-800 p-3 flex items-center justify-center">
                          <img
                            src={img.dataUrl}
                            alt={`Page ${img.pageNumber}`}
                            className="max-h-full max-w-full object-contain shadow-sm"
                          />
                        </div>
                        <div className="p-3.5 border-t border-stone-100 dark:border-slate-800 flex items-center justify-between gap-2">
                          <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              Page {img.pageNumber}
                            </span>
                            <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                            <span>
                              {img.width} × {img.height}px
                            </span>
                          </div>
                          <a
                            href={img.dataUrl}
                            download={`${base}_page_${img.pageNumber}.${ext}`}
                            className="px-3 py-1.5 bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5 text-red-600" /> {ext.toUpperCase()}
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: PDF TO TEXT / MARKDOWN / JSON                              */}
      {/* ================================================================= */}
      {activeMode === 'pdf-to-text' && (
        <div className="p-6 md:p-8">
          {!originalBytes ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDropPdf}
              onClick={() => fileInputRef.current?.click()}
              className="max-w-lg mx-auto my-6 border-2 border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-10 bg-stone-50/70 dark:bg-slate-800/40 text-center cursor-pointer hover:border-red-500 transition-colors"
            >
              <FileType className="w-10 h-10 text-red-600 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-900 dark:text-white text-base">
                Extract Text to TXT, Markdown, or JSON
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Pull clean text page-by-page with instant word count, reading time, keyword search, and structured exports.
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <span className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg">
                  Choose PDF File
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    loadSamplePDF();
                  }}
                  className="px-4 py-2 border border-stone-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                >
                  Try Sample PDF
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={extractPdfText}
                    disabled={processing}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {processing ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileType className="w-3.5 h-3.5" />
                    )}
                    Extract Text
                  </button>
                  {extractedText && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {wordCount.toLocaleString()} words · {extractedText.length.toLocaleString()} chars · ~
                      {readingMinutes} min read
                    </span>
                  )}
                </div>

                {extractedText && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={textSearch}
                        onChange={(e) => setTextSearch(e.target.value)}
                        placeholder="Find word..."
                        className="w-36 text-xs pl-8 pr-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    {textSearch.trim() && (
                      <span className="text-xs font-mono text-red-600 dark:text-red-400 tabular-nums">
                        {searchMatchCount} {searchMatchCount === 1 ? 'match' : 'matches'}
                      </span>
                    )}
                    <button
                      onClick={copyExtractedText}
                      className="px-3 py-1.5 border border-stone-200 dark:border-slate-700 hover:bg-stone-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedText ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      onClick={() => downloadExtractedFormat('txt')}
                      className="px-3 py-1.5 bg-slate-900 dark:bg-white dark:text-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      .TXT
                    </button>
                    <button
                      onClick={() => downloadExtractedFormat('md')}
                      className="px-3 py-1.5 border border-stone-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-stone-50 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      .MD
                    </button>
                    <button
                      onClick={() => downloadExtractedFormat('json')}
                      className="px-3 py-1.5 border border-stone-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-stone-50 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      .JSON
                    </button>
                  </div>
                )}
              </div>

              <textarea
                value={extractedText}
                onChange={(e) => setExtractedText(e.target.value)}
                rows={14}
                placeholder='Click "Extract Text" to pull clean text from every page...'
                className="w-full p-4 text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-100 bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/30"
              />
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: TEXT & MARKDOWN TO PDF                                     */}
      {/* ================================================================= */}
      {activeMode === 'text-to-pdf' && <TextToPdfPanel onNotify={showToast} />}

      {/* ================================================================= */}
      {/* TAB 7: METADATA INSPECTOR & PRIVACY SCRUBBER                      */}
      {/* ================================================================= */}
      {activeMode === 'metadata-inspector' && (
        <MetadataPanel
          originalBytes={originalBytes}
          fileName={fileName}
          fileSize={fileSize}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onDropPdf={handleDropPdf}
          onLoadSample={loadSamplePDF}
          onNotify={showToast}
        />
      )}
    </div>
  );
}
