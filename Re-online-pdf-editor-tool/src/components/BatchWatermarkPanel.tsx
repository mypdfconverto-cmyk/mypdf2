import React, { useState, useRef, useEffect, useMemo } from 'react';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import JSZip from 'jszip';
import {
  Stamp,
  Upload,
  FileText,
  Trash2,
  Download,
  RefreshCw,
  Sparkles,
  Grid3X3,
  Square,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Archive,
  CheckCircle2,
  MinusCircle
} from 'lucide-react';
import {
  formatBytes,
  sanitizeWinAnsi,
  parsePageRange,
  triggerBlobDownload,
  generateSamplePdfBytes,
  generateAppendixSamplePdfBytes
} from '../utils/pdfHelpers';

export interface WatermarkQueuedPdf {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  range: string;
  bytes: Uint8Array;
}

type AnchorPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

type WatermarkFontKey = 'helvetica' | 'times' | 'courier';
type LayoutMode = 'single' | 'tiled';

interface BatchWatermarkPanelProps {
  currentStudioBytes: Uint8Array | null;
  currentStudioName: string;
  currentStudioSize: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const STAMP_PRESETS = ['CONFIDENTIAL', 'DRAFT', 'APPROVED', 'COPY', 'DO NOT DISTRIBUTE', 'SAMPLE'];

const COLOR_SWATCHES = [
  { label: 'Slate', hex: '#475569' },
  { label: 'Crimson', hex: '#dc2626' },
  { label: 'Navy', hex: '#1d4ed8' },
  { label: 'Emerald', hex: '#15803d' },
  { label: 'Obsidian', hex: '#0f172a' }
];

const ANCHOR_GRID: { id: AnchorPosition; label: string; xFrac: number; yFrac: number }[] = [
  { id: 'top-left', label: 'Top Left', xFrac: 0.22, yFrac: 0.82 },
  { id: 'top-center', label: 'Top Center', xFrac: 0.5, yFrac: 0.82 },
  { id: 'top-right', label: 'Top Right', xFrac: 0.78, yFrac: 0.82 },
  { id: 'middle-left', label: 'Middle Left', xFrac: 0.22, yFrac: 0.5 },
  { id: 'center', label: 'Center', xFrac: 0.5, yFrac: 0.5 },
  { id: 'middle-right', label: 'Middle Right', xFrac: 0.78, yFrac: 0.5 },
  { id: 'bottom-left', label: 'Bottom Left', xFrac: 0.22, yFrac: 0.18 },
  { id: 'bottom-center', label: 'Bottom Center', xFrac: 0.5, yFrac: 0.18 },
  { id: 'bottom-right', label: 'Bottom Right', xFrac: 0.78, yFrac: 0.18 }
];

const ANGLE_PRESETS = [-45, 0, 30, 45, 90];

function hexToRgbUnit(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 0.28, g: 0.33, b: 0.41 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return {
    r: Number.isFinite(r) ? r : 0.28,
    g: Number.isFinite(g) ? g : 0.33,
    b: Number.isFinite(b) ? b : 0.41
  };
}

export default function BatchWatermarkPanel({
  currentStudioBytes,
  currentStudioName,
  currentStudioSize,
  onNotify
}: BatchWatermarkPanelProps) {
  // Queue state
  const [queue, setQueue] = useState<WatermarkQueuedPdf[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string>('');
  const [previewPageNum, setPreviewPageNum] = useState<number>(1);
  const [processing, setProcessing] = useState<boolean>(false);
  const [processingSingleId, setProcessingSingleId] = useState<string | null>(null);

  // Stamp configuration state
  const [stampText, setStampText] = useState<string>('CONFIDENTIAL');
  const [fontKey, setFontKey] = useState<WatermarkFontKey>('helvetica');
  const [fontSize, setFontSize] = useState<number>(48);
  const [opacityPct, setOpacityPct] = useState<number>(24);
  const [angleDeg, setAngleDeg] = useState<number>(45);
  const [colorHex, setColorHex] = useState<string>('#dc2626');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('single');
  const [anchor, setAnchor] = useState<AnchorPosition>('center');
  const [tileDensity, setTileDensity] = useState<'sparse' | 'balanced' | 'dense'>('balanced');

  // Preview canvas dimensions (tracks real PDF page size in points for accurate scale)
  const [previewDims, setPreviewDims] = useState<{ widthPt: number; heightPt: number }>({
    widthPt: 595,
    heightPt: 842
  });
  const [previewBoxWidth, setPreviewBoxWidth] = useState<number>(420);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewRenderTaskRef = useRef<any>(null);

  useEffect(() => {
    const el = previewBoxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width;
      if (width && width > 40) setPreviewBoxWidth(width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const selectedFile = useMemo(
    () => queue.find((item) => item.id === selectedFileId) || queue[0] || null,
    [queue, selectedFileId]
  );

  // Keep selectedFileId & previewPageNum valid when queue changes
  useEffect(() => {
    if (queue.length === 0) {
      setSelectedFileId('');
      setPreviewPageNum(1);
      setPreviewDims({ widthPt: 595, heightPt: 842 });
      return;
    }
    const exists = queue.find((f) => f.id === selectedFileId);
    if (!exists) {
      setSelectedFileId(queue[0].id);
      setPreviewPageNum(1);
    } else if (previewPageNum > exists.pageCount) {
      setPreviewPageNum(exists.pageCount);
    }
  }, [queue, selectedFileId, previewPageNum]);

  // Render live PDF page preview via PDF.js
  useEffect(() => {
    if (!selectedFile) return;
    const pdfjs = (window as unknown as { pdfjsLib?: any }).pdfjsLib;
    if (!pdfjs) return;
    if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
    }

    let cancelled = false;
    let loadingTask: any = null;

    const renderPreview = async () => {
      try {
        loadingTask = pdfjs.getDocument({ data: selectedFile.bytes.slice(0) });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        const safePage = Math.max(1, Math.min(previewPageNum, pdfDoc.numPages));
        const page = await pdfDoc.getPage(safePage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        setPreviewDims({ widthPt: baseViewport.width, heightPt: baseViewport.height });

        const targetScale = Math.min(1.15, 520 / Math.max(1, baseViewport.width));
        const viewport = page.getViewport({ scale: targetScale });
        const canvas = previewCanvasRef.current;
        if (!canvas) return;

        if (previewRenderTaskRef.current && typeof previewRenderTaskRef.current.cancel === 'function') {
          try {
            previewRenderTaskRef.current.cancel();
          } catch {
            // ignore cancel error
          }
        }

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const renderTask = page.render({ canvasContext: ctx, viewport });
        previewRenderTaskRef.current = renderTask;
        await renderTask.promise;
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) {
          console.error('Watermark preview render error:', err);
        }
      }
    };

    const rafId = requestAnimationFrame(() => {
      renderPreview();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (previewRenderTaskRef.current && typeof previewRenderTaskRef.current.cancel === 'function') {
        try {
          previewRenderTaskRef.current.cancel();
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
  }, [selectedFile, previewPageNum]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: WatermarkQueuedPdf[] = [];

    for (const file of Array.from(files)) {
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        continue;
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await PDFDocument.load(bytes);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          size: file.size,
          pageCount: doc.getPageCount(),
          range: 'all',
          bytes
        });
      } catch {
        onNotify('error', `Skipped "${file.name}" — file may be encrypted or invalid.`);
      }
    }

    if (added.length > 0) {
      setQueue((prev) => [...prev, ...added]);
      if (!selectedFileId) {
        setSelectedFileId(added[0].id);
        setPreviewPageNum(1);
      }
      onNotify(
        'success',
        `Added ${added.length} PDF ${added.length === 1 ? 'file' : 'files'} to the watermark queue.`
      );
    }
  };

  const importCurrentStudioPdf = async () => {
    if (!currentStudioBytes) return;
    try {
      const doc = await PDFDocument.load(currentStudioBytes);
      const item: WatermarkQueuedPdf = {
        id: `studio-${Date.now()}`,
        name: currentStudioName || 'studio_document.pdf',
        size: currentStudioSize || currentStudioBytes.byteLength,
        pageCount: doc.getPageCount(),
        range: 'all',
        bytes: currentStudioBytes.slice(0)
      };
      setQueue((prev) => [...prev, item]);
      setSelectedFileId(item.id);
      setPreviewPageNum(1);
      onNotify('success', `Imported "${item.name}" from the active workspace.`);
    } catch (err: any) {
      onNotify('error', `Could not import current PDF: ${err?.message || 'Unknown error'}`);
    }
  };

  const loadSampleBatch = async () => {
    try {
      const [bytesA, bytesB] = await Promise.all([
        generateSamplePdfBytes(),
        generateAppendixSamplePdfBytes()
      ]);
      const [docA, docB] = await Promise.all([PDFDocument.load(bytesA), PDFDocument.load(bytesB)]);
      const firstId = `wm-sample-a-${Date.now()}`;
      setQueue([
        {
          id: firstId,
          name: 'quarterly_overview_sample.pdf',
          size: bytesA.byteLength,
          pageCount: docA.getPageCount(),
          range: 'all',
          bytes: bytesA
        },
        {
          id: `wm-sample-b-${Date.now() + 1}`,
          name: 'financial_appendix_sample.pdf',
          size: bytesB.byteLength,
          pageCount: docB.getPageCount(),
          range: 'all',
          bytes: bytesB
        }
      ]);
      setSelectedFileId(firstId);
      setPreviewPageNum(1);
      onNotify('success', 'Loaded 2 sample PDFs. Adjust text, opacity, angle, and placement, then export.');
    } catch (err: any) {
      onNotify('error', `Could not load sample PDFs: ${err?.message || 'Unknown error'}`);
    }
  };

  const updateFileRange = (id: string, value: string) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, range: value } : item)));
  };

  const applyRangePresetToAll = (preset: 'all' | 'odd' | 'even' | 'first' | 'skip-cover') => {
    setQueue((prev) =>
      prev.map((item) => {
        if (preset === 'first') return { ...item, range: '1' };
        if (preset === 'skip-cover') {
          return { ...item, range: item.pageCount > 1 ? `2-${item.pageCount}` : 'all' };
        }
        return { ...item, range: preset };
      })
    );
  };

  const removeFile = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const resetDefaults = () => {
    setStampText('CONFIDENTIAL');
    setFontKey('helvetica');
    setFontSize(48);
    setOpacityPct(24);
    setAngleDeg(45);
    setColorHex('#dc2626');
    setLayoutMode('single');
    setAnchor('center');
    setTileDensity('balanced');
  };

  // Core PDF vector watermarking engine
  const stampSinglePdfBytes = async (item: WatermarkQueuedPdf): Promise<{ bytes: Uint8Array; stampedCount: number }> => {
    const cleanText = sanitizeWinAnsi(stampText.trim());
    if (!cleanText) {
      throw new Error('Enter watermark text using standard characters before stamping.');
    }

    const pdfDoc = await PDFDocument.load(item.bytes);
    const fontEnum =
      fontKey === 'times'
        ? StandardFonts.TimesRomanBold
        : fontKey === 'courier'
        ? StandardFonts.CourierBold
        : StandardFonts.HelveticaBold;
    const font = await pdfDoc.embedFont(fontEnum);

    const totalPages = pdfDoc.getPageCount();
    const targetIndices = new Set(parsePageRange(item.range, totalPages));
    const { r, g, b } = hexToRgbUnit(colorHex);
    const opacity = Math.max(0.05, Math.min(1, opacityPct / 100));
    const theta = (angleDeg * Math.PI) / 180;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const textW = font.widthOfTextAtSize(cleanText, fontSize);
    const textH = font.heightAtSize(fontSize) * 0.7;

    const drawCenteredStamp = (page: any, cx: number, cy: number) => {
      const offsetX = (textW / 2) * cosT - (textH / 2) * sinT;
      const offsetY = (textW / 2) * sinT + (textH / 2) * cosT;
      page.drawText(cleanText, {
        x: cx - offsetX,
        y: cy - offsetY,
        size: fontSize,
        font,
        color: rgb(r, g, b),
        opacity,
        rotate: degrees(angleDeg)
      });
    };

    const pages = pdfDoc.getPages();
    let stampedCount = 0;

    pages.forEach((page, pageIdx) => {
      if (!targetIndices.has(pageIdx)) return;
      stampedCount += 1;
      const { width, height } = page.getSize();

      if (layoutMode === 'single') {
        const anchorDef = ANCHOR_GRID.find((a) => a.id === anchor) || ANCHOR_GRID[4];
        drawCenteredStamp(page, width * anchorDef.xFrac, height * anchorDef.yFrac);
      } else {
        const cols = tileDensity === 'sparse' ? 2 : tileDensity === 'dense' ? 4 : 3;
        const rows = tileDensity === 'sparse' ? 3 : tileDensity === 'dense' ? 5 : 4;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const cx = ((col + 0.5) / cols) * width;
            const cy = ((row + 0.5) / rows) * height;
            drawCenteredStamp(page, cx, cy);
          }
        }
      }
    });

    const outBytes = await pdfDoc.save({ useObjectStreams: true });
    return { bytes: new Uint8Array(outBytes), stampedCount };
  };

  const downloadSingleStamped = async (item: WatermarkQueuedPdf) => {
    if (!stampText.trim()) {
      onNotify('error', 'Enter custom watermark text first.');
      return;
    }
    try {
      setProcessingSingleId(item.id);
      const { bytes, stampedCount } = await stampSinglePdfBytes(item);
      if (stampedCount === 0) {
        onNotify('error', `No pages matched range "${item.range}" in ${item.name}.`);
        return;
      }
      const outName = `watermarked_${item.name}`;
      triggerBlobDownload(new Blob([bytes], { type: 'application/pdf' }), outName);
      onNotify('success', `Stamped ${stampedCount} page(s) in "${item.name}" and downloaded.`);
    } catch (err: any) {
      onNotify('error', `Watermark failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessingSingleId(null);
    }
  };

  const executeBatchWatermark = async () => {
    if (queue.length === 0) return;
    if (!stampText.trim()) {
      onNotify('error', 'Enter custom watermark text before exporting.');
      return;
    }

    try {
      setProcessing(true);

      if (queue.length === 1) {
        const single = queue[0];
        const { bytes, stampedCount } = await stampSinglePdfBytes(single);
        if (stampedCount === 0) {
          onNotify('error', `No pages matched range "${single.range}".`);
          return;
        }
        triggerBlobDownload(
          new Blob([bytes], { type: 'application/pdf' }),
          `watermarked_${single.name}`
        );
        onNotify(
          'success',
          `Stamped "${stampText.trim()}" onto ${stampedCount} page(s) (${formatBytes(bytes.byteLength)}).`
        );
        return;
      }

      const zip = new JSZip();
      let totalStampedPages = 0;
      const usedNames = new Set<string>();

      for (const item of queue) {
        const { bytes, stampedCount } = await stampSinglePdfBytes(item);
        totalStampedPages += stampedCount;
        let zipFileName = `watermarked_${item.name}`;
        let counter = 2;
        while (usedNames.has(zipFileName)) {
          zipFileName = `watermarked_${counter}_${item.name}`;
          counter += 1;
        }
        usedNames.add(zipFileName);
        zip.file(zipFileName, bytes);
      }

      if (totalStampedPages === 0) {
        onNotify('error', 'No pages matched your selected page ranges across the queue.');
        return;
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(zipBlob, 'mypdfconverto_watermarked_batch.zip');
      onNotify(
        'success',
        `Batch watermarked ${queue.length} PDFs (${totalStampedPages} pages stamped) into a ZIP archive.`
      );
    } catch (err: any) {
      onNotify('error', `Batch watermarking failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setProcessing(false);
    }
  };

  const totalTargetedPages = useMemo(
    () => queue.reduce((sum, item) => sum + parsePageRange(item.range, item.pageCount).length, 0),
    [queue]
  );

  const isPreviewPageTargeted = useMemo(() => {
    if (!selectedFile) return true;
    const indices = parsePageRange(selectedFile.range, selectedFile.pageCount);
    return indices.includes(previewPageNum - 1);
  }, [selectedFile, previewPageNum]);

  const previewFontCss =
    fontKey === 'times'
      ? 'Georgia, "Times New Roman", serif'
      : fontKey === 'courier'
      ? '"JetBrains Mono", "Courier New", monospace'
      : '"Plus Jakarta Sans", Helvetica, Arial, sans-serif';

  // Proportional scale factor for preview text vs PDF points
  const previewContainerWidthPx = 420;
  const previewScaleRatio = previewBoxWidth / Math.max(1, previewDims.widthPt);
  const previewFontSizePx = Math.max(8, fontSize * previewScaleRatio);

  const selectedAnchorDef = ANCHOR_GRID.find((a) => a.id === anchor) || ANCHOR_GRID[4];
  const tileCols = tileDensity === 'sparse' ? 2 : tileDensity === 'dense' ? 4 : 3;
  const tileRows = tileDensity === 'sparse' ? 3 : tileDensity === 'dense' ? 5 : 4;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-stone-200 dark:divide-slate-800">
      {/* Left Configuration Column */}
      <div className="xl:col-span-5 p-5 md:p-6 bg-stone-50/50 dark:bg-slate-950/30 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-sm text-slate-950 dark:text-white flex items-center gap-2">
              <Stamp className="w-4 h-4 text-red-600" /> Batch Watermark Configuration
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize text, opacity, angle, color, and page ranges across one or multiple PDFs.
            </p>
          </div>
          <button
            type="button"
            onClick={resetDefaults}
            title="Reset Watermark Settings"
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>

        {/* 1. Custom Stamp Text & Presets */}
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div>
            <label
              htmlFor="batch-watermark-text"
              className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5"
            >
              Watermark Stamp Text
            </label>
            <input
              id="batch-watermark-text"
              type="text"
              value={stampText}
              onChange={(e) => setStampText(e.target.value)}
              placeholder="e.g. CONFIDENTIAL — INTERNAL USE"
              className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STAMP_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setStampText(preset)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  stampText === preset
                    ? 'bg-red-600 text-white'
                    : 'bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Opacity, Angle & Font Size Sliders */}
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
          {/* Opacity */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="watermark-opacity-slider" className="font-semibold text-slate-700 dark:text-slate-200">
                Opacity
              </label>
              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">{opacityPct}%</span>
            </div>
            <input
              id="watermark-opacity-slider"
              type="range"
              min={5}
              max={100}
              step={1}
              value={opacityPct}
              onChange={(e) => setOpacityPct(Number(e.target.value))}
              className="w-full accent-red-600 cursor-pointer"
            />
          </div>

          {/* Angle */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="watermark-angle-slider" className="font-semibold text-slate-700 dark:text-slate-200">
                Rotation Angle
              </label>
              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {angleDeg > 0 ? `+${angleDeg}°` : `${angleDeg}°`}
              </span>
            </div>
            <input
              id="watermark-angle-slider"
              type="range"
              min={-90}
              max={90}
              step={5}
              value={angleDeg}
              onChange={(e) => setAngleDeg(Number(e.target.value))}
              className="w-full accent-red-600 cursor-pointer"
            />
            <div className="mt-2 flex items-center gap-1.5">
              {ANGLE_PRESETS.map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => setAngleDeg(deg)}
                  className={`flex-1 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors tabular-nums cursor-pointer ${
                    angleDeg === deg
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {deg > 0 ? `+${deg}°` : `${deg}°`}
                </button>
              ))}
            </div>
          </div>

          {/* Font Size */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="watermark-size-slider" className="font-semibold text-slate-700 dark:text-slate-200">
                Font Size
              </label>
              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">{fontSize} pt</span>
            </div>
            <input
              id="watermark-size-slider"
              type="range"
              min={12}
              max={110}
              step={2}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-full accent-red-600 cursor-pointer"
            />
          </div>

          {/* Typeface + Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-stone-100 dark:border-slate-800">
            <div>
              <label
                htmlFor="watermark-font-select"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5"
              >
                Typeface
              </label>
              <select
                id="watermark-font-select"
                value={fontKey}
                onChange={(e) => setFontKey(e.target.value as WatermarkFontKey)}
                className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/60 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="helvetica">Helvetica Bold</option>
                <option value="times">Times Roman Bold</option>
                <option value="courier">Courier Mono Bold</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">
                Stamp Color
              </label>
              <div className="flex items-center gap-1.5">
                {COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.label}
                    aria-label={`Select ${swatch.label} color`}
                    onClick={() => setColorHex(swatch.hex)}
                    className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                      colorHex.toLowerCase() === swatch.hex
                        ? 'ring-2 ring-red-600 ring-offset-1 dark:ring-offset-slate-900 scale-105 border-white'
                        : 'border-stone-300 dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom watermark color"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                  className="w-7 h-7 p-0.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3. Placement Mode: Single 3x3 Anchor OR Tiled Grid */}
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Stamp Pattern
            </span>
            <div className="inline-flex items-center gap-1 p-0.5 bg-stone-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setLayoutMode('single')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                  layoutMode === 'single'
                    ? 'bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Square className="w-3 h-3" /> Single Stamp
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('tiled')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                  layoutMode === 'tiled'
                    ? 'bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Grid3X3 className="w-3 h-3" /> Tiled Grid
              </button>
            </div>
          </div>

          {layoutMode === 'single' ? (
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                <span>Anchor Position</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {selectedAnchorDef.label}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 max-w-[210px]">
                {ANCHOR_GRID.map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => setAnchor(pos.id)}
                    title={pos.label}
                    className={`h-8 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer ${
                      anchor === pos.id
                        ? 'bg-red-600 border-red-600 text-white'
                        : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-red-400'
                    }`}
                  >
                    {pos.id === 'center'
                      ? 'Center'
                      : pos.id
                          .split('-')
                          .map((w) => w[0].toUpperCase())
                          .join('')}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-2">
                Tile Density Across Each Page
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['sparse', 'balanced', 'dense'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setTileDensity(level)}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold capitalize border transition-colors cursor-pointer ${
                      tileDensity === level
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'bg-stone-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-stone-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 4. Primary Export Action */}
        <div className="pt-1 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums px-1">
            <span>
              Queue: {queue.length} {queue.length === 1 ? 'PDF' : 'PDFs'}
            </span>
            <span>Targeted pages: {totalTargetedPages}</span>
          </div>

          <button
            type="button"
            onClick={executeBatchWatermark}
            disabled={queue.length === 0 || totalTargetedPages === 0 || !stampText.trim() || processing}
            className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {processing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Stamping Pages...
              </>
            ) : queue.length > 1 ? (
              <>
                <Archive className="w-4 h-4" /> Stamp All &amp; Download ZIP ({queue.length} PDFs)
              </>
            ) : (
              <>
                <Download className="w-4 h-4" /> Apply Watermark &amp; Download PDF
              </>
            )}
          </button>
        </div>
      </div>

      {/* Right Stage: Live Preview + Multi-PDF Batch Queue */}
      <div className="xl:col-span-7 p-5 md:p-6 space-y-6">
        {/* Live Preview Card */}
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
          <div className="px-4 py-3 bg-stone-50 dark:bg-slate-950/60 border-b border-stone-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                Live Stamp Preview
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                {selectedFile ? selectedFile.name : 'A4 Sample Sheet'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {selectedFile && (
                <span
                  className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                    isPreviewPageTargeted
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {isPreviewPageTargeted ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Stamped
                    </>
                  ) : (
                    <>
                      <MinusCircle className="w-3.5 h-3.5" /> Skipped by range
                    </>
                  )}
                </span>
              )}

              {selectedFile && selectedFile.pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewPageNum((p) => Math.max(1, p - 1))}
                    disabled={previewPageNum <= 1}
                    aria-label="Previous preview page"
                    className="p-1 rounded border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums px-1.5">
                    {previewPageNum}/{selectedFile.pageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewPageNum((p) => Math.min(selectedFile.pageCount, p + 1))}
                    disabled={previewPageNum >= selectedFile.pageCount}
                    aria-label="Next preview page"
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
              {selectedFile ? (
                <canvas
                  ref={previewCanvasRef}
                  className="block w-full h-full object-contain"
                />
              ) : (
                /* Clean paper wireframe when no PDF is loaded yet */
                <div className="w-full h-full p-8 flex flex-col justify-between bg-white text-slate-300">
                  <div className="space-y-3">
                    <div className="h-1 w-full bg-red-600/70 rounded" />
                    <div className="h-4 w-2/3 bg-slate-200 rounded mt-5" />
                    <div className="h-2.5 w-full bg-slate-100 rounded mt-4" />
                    <div className="h-2.5 w-11/12 bg-slate-100 rounded" />
                    <div className="h-2.5 w-4/5 bg-slate-100 rounded" />
                    <div className="h-2.5 w-full bg-slate-100 rounded mt-6" />
                    <div className="h-2.5 w-5/6 bg-slate-100 rounded" />
                    <div className="h-2.5 w-3/4 bg-slate-100 rounded" />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>Preview Sheet · A4</span>
                    <span>mypdfconverto.com</span>
                  </div>
                </div>
              )}

              {/* Live Vector-Matched Watermark Overlay */}
              {stampText.trim() && isPreviewPageTargeted && (
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                  {layoutMode === 'single' ? (
                    <span
                      style={{
                        position: 'absolute',
                        left: `${selectedAnchorDef.xFrac * 100}%`,
                        top: `${(1 - selectedAnchorDef.yFrac) * 100}%`,
                        transform: `translate(-50%, -50%) rotate(${-angleDeg}deg)`,
                        fontFamily: previewFontCss,
                        fontWeight: 700,
                        fontSize: `${previewFontSizePx}px`,
                        lineHeight: 1,
                        color: colorHex,
                        opacity: opacityPct / 100,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {stampText}
                    </span>
                  ) : (
                    Array.from({ length: tileRows }).map((_, rIdx) =>
                      Array.from({ length: tileCols }).map((__, cIdx) => {
                        const xPct = ((cIdx + 0.5) / tileCols) * 100;
                        const yPct = (1 - (rIdx + 0.5) / tileRows) * 100;
                        return (
                          <span
                            key={`${rIdx}-${cIdx}`}
                            style={{
                              position: 'absolute',
                              left: `${xPct}%`,
                              top: `${yPct}%`,
                              transform: `translate(-50%, -50%) rotate(${-angleDeg}deg)`,
                              fontFamily: previewFontCss,
                              fontWeight: 700,
                              fontSize: `${previewFontSizePx}px`,
                              lineHeight: 1,
                              color: colorHex,
                              opacity: opacityPct / 100,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {stampText}
                          </span>
                        );
                      })
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Multi-PDF Dropzone & Queue */}
        <div className="space-y-3.5">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-5 bg-stone-50/70 dark:bg-slate-800/40 text-center cursor-pointer hover:border-red-500 transition-colors"
          >
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 flex items-center justify-center text-red-600 shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-900 dark:text-white text-xs sm:text-sm">
                    Drop One or Multiple PDFs to Watermark
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Configure per-file page ranges (e.g. <code className="font-mono">all</code>,{' '}
                    <code className="font-mono">odd</code>, <code className="font-mono">2-5</code>) and export locally.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="px-3.5 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg whitespace-nowrap">
                  Select PDFs
                </span>
                {currentStudioBytes && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      importCurrentStudioPdf();
                    }}
                    className="px-3 py-2 border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Use Active PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    loadSampleBatch();
                  }}
                  className="px-3 py-2 border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-red-600" /> Load Samples
                </button>
              </div>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              multiple
              accept="application/pdf"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>

          {queue.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                    Apply range to all:
                  </span>
                  {(
                    [
                      { id: 'all', label: 'All Pages' },
                      { id: 'odd', label: 'Odd' },
                      { id: 'even', label: 'Even' },
                      { id: 'first', label: 'Page 1 Only' },
                      { id: 'skip-cover', label: 'Skip Cover (2+)' }
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyRangePresetToAll(preset.id)}
                      className="px-2 py-1 rounded-md text-[11px] font-semibold border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-red-400 transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setQueue([])}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                >
                  Clear Queue
                </button>
              </div>

              <div className="divide-y divide-stone-200 dark:divide-slate-800 border border-stone-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
                {queue.map((item) => {
                  const matchedCount = parsePageRange(item.range, item.pageCount).length;
                  const isSelected = selectedFile?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSelectedFileId(item.id);
                        setPreviewPageNum(1);
                      }}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-red-50/50 dark:bg-red-950/20'
                          : 'hover:bg-stone-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-red-600' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {item.pageCount} {item.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                            {formatBytes(item.size)} · Stamping {matchedCount}
                          </p>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1.5">
                          <label className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            Pages:
                          </label>
                          <input
                            type="text"
                            value={item.range}
                            onChange={(e) => updateFileRange(item.id, e.target.value)}
                            placeholder="all or 1-3"
                            className="w-24 text-xs font-mono px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => downloadSingleStamped(item)}
                          disabled={processingSingleId === item.id || matchedCount === 0}
                          title="Download stamped PDF"
                          className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-red-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                        >
                          {processingSingleId === item.id ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => removeFile(item.id)}
                          title="Remove from queue"
                          className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
