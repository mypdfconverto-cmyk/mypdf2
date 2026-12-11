import React, { useState, useRef } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  Layers,
  Upload,
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
  RefreshCw,
  FileText,
  Sparkles
} from 'lucide-react';
import {
  formatBytes,
  parsePageRange,
  triggerBlobDownload,
  generateSamplePdfBytes,
  generateAppendixSamplePdfBytes
} from '../utils/pdfHelpers';

interface QueuedPdf {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  range: string;
  bytes: Uint8Array;
}

interface BatchMergePanelProps {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export default function BatchMergePanel({ onNotify }: BatchMergePanelProps) {
  const [queue, setQueue] = useState<QueuedPdf[]>([]);
  const [outputName, setOutputName] = useState('mypdfconverto_merged.pdf');
  const [addPageNumbers, setAddPageNumbers] = useState(true);
  const [merging, setMerging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: QueuedPdf[] = [];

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
        onNotify('error', `Skipped "${file.name}" — file may be encrypted or corrupted.`);
      }
    }

    if (added.length > 0) {
      setQueue((prev) => [...prev, ...added]);
      onNotify('success', `Added ${added.length} PDF ${added.length === 1 ? 'file' : 'files'} to the batch queue.`);
    }
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= queue.length) return;
    const next = [...queue];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    setQueue(next);
  };

  const updateRange = (id: string, value: string) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, range: value } : item)));
  };

  const removeItem = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const totalSelectedPages = queue.reduce(
    (sum, item) => sum + parsePageRange(item.range, item.pageCount).length,
    0
  );

  const executeBatchMerge = async () => {
    if (queue.length === 0) return;
    try {
      setMerging(true);
      const mergedDoc = await PDFDocument.create();
      const font = await mergedDoc.embedFont(StandardFonts.Helvetica);

      for (const item of queue) {
        const srcDoc = await PDFDocument.load(item.bytes);
        const indices = parsePageRange(item.range, item.pageCount);
        if (indices.length === 0) continue;
        const copied = await mergedDoc.copyPages(srcDoc, indices);
        copied.forEach((p) => mergedDoc.addPage(p));
      }

      const finalPages = mergedDoc.getPages();
      if (finalPages.length === 0) {
        onNotify('error', 'No pages matched your selected page ranges.');
        return;
      }

      if (addPageNumbers) {
        finalPages.forEach((page, i) => {
          const { width } = page.getSize();
          const label = `Page ${i + 1} of ${finalPages.length}`;
          const textWidth = font.widthOfTextAtSize(label, 9.5);
          page.drawText(label, {
            x: width - textWidth - 36,
            y: 22,
            size: 9.5,
            font,
            color: rgb(0.35, 0.4, 0.48)
          });
        });
      }

      const outBytes = await mergedDoc.save({ useObjectStreams: true });
      const cleanName = outputName.trim().endsWith('.pdf')
        ? outputName.trim()
        : `${outputName.trim() || 'mypdfconverto_merged'}.pdf`;
      triggerBlobDownload(new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }), cleanName);
      onNotify(
        'success',
        `Merged ${queue.length} PDFs (${finalPages.length} pages, ${formatBytes(outBytes.byteLength)}).`
      );
    } catch (err: any) {
      onNotify('error', `Batch merge failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setMerging(false);
    }
  };

  const loadSampleBatch = async () => {
    try {
      const [bytesA, bytesB] = await Promise.all([
        generateSamplePdfBytes(),
        generateAppendixSamplePdfBytes()
      ]);
      const [docA, docB] = await Promise.all([PDFDocument.load(bytesA), PDFDocument.load(bytesB)]);
      setQueue([
        {
          id: `sample-a-${Date.now()}`,
          name: 'quarterly_overview_sample.pdf',
          size: bytesA.byteLength,
          pageCount: docA.getPageCount(),
          range: '1-2',
          bytes: bytesA
        },
        {
          id: `sample-b-${Date.now() + 1}`,
          name: 'financial_appendix_sample.pdf',
          size: bytesB.byteLength,
          pageCount: docB.getPageCount(),
          range: 'all',
          bytes: bytesB
        }
      ]);
      onNotify('success', 'Loaded 2 sample PDFs. Customize their page ranges or click Merge & Download PDF.');
    } catch (err: any) {
      onNotify('error', `Could not load sample PDFs: ${err?.message || 'Unknown error'}`);
    }
  };

  return (
    <div className="p-6 md:p-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Upload + Options */}
        <div className="lg:col-span-4 space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            className="border-2 border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-7 bg-stone-50/70 dark:bg-slate-800/40 text-center cursor-pointer hover:border-red-500 transition-colors"
          >
            <Upload className="w-8 h-8 text-red-600 mx-auto mb-3" />
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
              Drop Multiple PDF Files
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Add as many PDFs as you need, pick custom page ranges per file, and combine them in order.
            </p>
            <span className="inline-block mt-4 px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg">
              Select PDFs
            </span>
            <input
              type="file"
              ref={inputRef}
              multiple
              accept="application/pdf"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>

          <div className="bg-stone-50 dark:bg-slate-800/50 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">
                Output Filename
              </label>
              <input
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={addPageNumbers}
                onChange={(e) => setAddPageNumbers(e.target.checked)}
                className="rounded accent-red-600 w-4 h-4"
              />
              <span>Stamp continuous page numbers on merged PDF</span>
            </label>

            <div className="pt-2 border-t border-stone-200 dark:border-slate-700 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>Queued files: {queue.length}</span>
              <span>Output pages: {totalSelectedPages}</span>
            </div>

            <button
              onClick={executeBatchMerge}
              disabled={queue.length === 0 || totalSelectedPages === 0 || merging}
              className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {merging ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Merging PDFs...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" /> Merge &amp; Download PDF
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right File Queue */}
        <div className="lg:col-span-8">
          {queue.length === 0 ? (
            <div className="h-full min-h-[340px] rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/50 dark:bg-slate-900/50 flex flex-col items-center justify-center text-center p-8">
              <Layers className="w-9 h-9 text-slate-400 mb-3" />
              <h4 className="font-semibold text-slate-800 dark:text-slate-200 text-sm">
                Multi-File Batch Merger Ready
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-md leading-relaxed">
                Drop 2 or more PDF files on the left. Unlike basic mergers, you can pick exact page ranges per file (such as <code className="font-mono">1-2, 5</code>, <code className="font-mono">odd</code>, or <code className="font-mono">all</code>) before compiling.
              </p>
              <button
                type="button"
                onClick={loadSampleBatch}
                className="mt-4 px-4 py-2 border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-red-600" /> Load 2 Sample PDFs
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                  {queue.length} {queue.length === 1 ? 'document' : 'documents'} · {totalSelectedPages} selected pages
                </span>
                <button
                  onClick={() => setQueue([])}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                >
                  Clear Queue
                </button>
              </div>

              <div className="divide-y divide-stone-200 dark:divide-slate-800 border border-stone-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
                {queue.map((item, idx) => {
                  const selectedCount = parsePageRange(item.range, item.pageCount).length;
                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-mono font-semibold text-slate-400 tabular-nums w-5 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <FileText className="w-4 h-4 text-red-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {item.pageCount} pages · {formatBytes(item.size)} · Using {selectedCount}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <label className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            Pages:
                          </label>
                          <input
                            type="text"
                            value={item.range}
                            onChange={(e) => updateRange(item.id, e.target.value)}
                            placeholder="all or 1-3"
                            className="w-24 text-xs font-mono px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                          />
                        </div>
                        <button
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          title="Move Up"
                          className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === queue.length - 1}
                          title="Move Down"
                          className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => removeItem(item.id)}
                          title="Remove"
                          className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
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
