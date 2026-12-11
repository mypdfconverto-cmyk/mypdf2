import React, { useState, useEffect } from 'react';
import { PDFDocument } from 'pdf-lib';
import { ShieldCheck, Eraser, Download, RefreshCw, Upload } from 'lucide-react';
import { formatBytes, triggerBlobDownload } from '../utils/pdfHelpers';

interface MetadataPanelProps {
  originalBytes: Uint8Array | null;
  fileName: string;
  fileSize: number;
  onTriggerUpload: () => void;
  onDropPdf: (e: React.DragEvent) => void;
  onLoadSample: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export default function MetadataPanel({
  originalBytes,
  fileName,
  fileSize,
  onTriggerUpload,
  onDropPdf,
  onLoadSample,
  onNotify
}: MetadataPanelProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [subject, setSubject] = useState('');
  const [keywords, setKeywords] = useState('');
  const [creator, setCreator] = useState('');
  const [producer, setProducer] = useState('');
  const [createdDate, setCreatedDate] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [dimensions, setDimensions] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!originalBytes) return;
    let active = true;
    (async () => {
      try {
        const doc = await PDFDocument.load(originalBytes, { updateMetadata: false });
        if (!active) return;
        setTitle(doc.getTitle() || '');
        setAuthor(doc.getAuthor() || '');
        setSubject(doc.getSubject() || '');
        setKeywords(doc.getKeywords() || '');
        setCreator(doc.getCreator() || '');
        setProducer(doc.getProducer() || '');
        const cDate = doc.getCreationDate();
        setCreatedDate(cDate ? cDate.toLocaleDateString() : '—');
        const count = doc.getPageCount();
        setPageCount(count);
        if (count > 0) {
          const p0 = doc.getPage(0);
          setDimensions(`${Math.round(p0.getWidth())} × ${Math.round(p0.getHeight())} pt`);
        }
      } catch (err: any) {
        onNotify('error', `Could not inspect metadata: ${err?.message || 'Unknown error'}`);
      }
    })();
    return () => {
      active = false;
    };
  }, [originalBytes]);

  const saveMetadataPdf = async (scrubAll: boolean) => {
    if (!originalBytes) return;
    try {
      setSaving(true);
      const doc = await PDFDocument.load(originalBytes, { updateMetadata: false });

      if (scrubAll) {
        doc.setTitle('');
        doc.setAuthor('');
        doc.setSubject('');
        doc.setKeywords([]);
        doc.setCreator('');
        doc.setProducer('');
        doc.setCreationDate(new Date(0));
        doc.setModificationDate(new Date(0));
        setTitle('');
        setAuthor('');
        setSubject('');
        setKeywords('');
        setCreator('');
        setProducer('');
        setCreatedDate('Scrubbed');
      } else {
        doc.setTitle(title);
        doc.setAuthor(author);
        doc.setSubject(subject);
        doc.setKeywords(
          keywords
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean)
        );
        doc.setCreator(creator);
        doc.setProducer(producer);
        doc.setModificationDate(new Date());
      }

      const bytes = await doc.save({ useObjectStreams: true });
      const prefix = scrubAll ? 'scrubbed_' : 'metadata_';
      triggerBlobDownload(
        new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
        `${prefix}${fileName || 'document.pdf'}`
      );
      onNotify(
        'success',
        scrubAll
          ? 'Stripped all hidden metadata fields and downloaded clean PDF.'
          : 'Updated PDF metadata properties and downloaded.'
      );
    } catch (err: any) {
      onNotify('error', `Save failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  if (!originalBytes) {
    return (
      <div className="p-8 md:p-10">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDropPdf}
          onClick={onTriggerUpload}
          className="max-w-lg mx-auto my-4 border-2 border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-10 bg-stone-50/70 dark:bg-slate-800/40 text-center cursor-pointer hover:border-red-500 transition-colors"
        >
          <ShieldCheck className="w-10 h-10 text-red-600 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-900 dark:text-white text-base">
            Inspect or Scrub Hidden PDF Metadata
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            Drag and drop a PDF here to view embedded author names, software producers, and SEO properties — or wipe them clean in one click.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <span className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Choose PDF File
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLoadSample();
              }}
              className="px-4 py-2 border border-stone-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
            >
              Try Sample PDF
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-stone-50 dark:bg-slate-800/50 border border-stone-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">Document Summary</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Filename</dt>
                <dd className="font-mono text-slate-800 dark:text-slate-200 truncate max-w-[160px]" title={fileName}>
                  {fileName}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Size</dt>
                <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{formatBytes(fileSize)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Pages</dt>
                <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{pageCount}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">First Page Size</dt>
                <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{dimensions || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Created Date</dt>
                <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{createdDate || '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="bg-red-50/70 dark:bg-red-950/30 border border-red-200/80 dark:border-red-900/50 rounded-xl p-5 space-y-3">
            <h4 className="font-semibold text-xs text-red-900 dark:text-red-200 flex items-center gap-1.5">
              <Eraser className="w-4 h-4 text-red-600" /> One-Click Privacy Scrub
            </h4>
            <p className="text-xs text-red-800/80 dark:text-red-300/80 leading-relaxed">
              Remove Author, Title, Subject, Keywords, Creator, Producer, and date fingerprints before sending contracts, resumes, or reports externally.
            </p>
            <button
              onClick={() => saveMetadataPdf(true)}
              disabled={saving}
              className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Eraser className="w-3.5 h-3.5" />}
              Strip All Metadata &amp; Download
            </button>
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-slate-800">
              <div>
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Edit SEO &amp; Document Properties
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Optimize embedded PDF metadata for search engines and document libraries.
                </p>
              </div>
              <button
                onClick={() => saveMetadataPdf(false)}
                disabled={saving}
                className="px-4 py-2 bg-slate-900 dark:bg-white dark:text-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Save Changes
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Document title"
                  className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">Author</label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Author or organization"
                  className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief document summary"
                  className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                  Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="invoice, quarterly, report"
                  className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">Creator App</label>
                <input
                  type="text"
                  value={creator}
                  onChange={(e) => setCreator(e.target.value)}
                  placeholder="Creating application"
                  className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">Producer</label>
                <input
                  type="text"
                  value={producer}
                  onChange={(e) => setProducer(e.target.value)}
                  placeholder="PDF producer library"
                  className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
