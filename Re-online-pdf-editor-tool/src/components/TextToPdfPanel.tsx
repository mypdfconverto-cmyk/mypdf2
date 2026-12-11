import React, { useState, useRef } from 'react';
import { PDFDocument, StandardFonts, rgb, PageSizes } from 'pdf-lib';
import { FilePlus2, Download, RefreshCw, Sparkles, Upload } from 'lucide-react';
import { triggerBlobDownload, sanitizeWinAnsi } from '../utils/pdfHelpers';

interface TextToPdfPanelProps {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const SAMPLE_MARKDOWN = `# Project Delivery Proposal

## Executive Overview
Prepared cleanly with mypdfconverto.com. Use standard headings, subheadings, and bullet lists to generate crisp, print-ready PDF documents directly from your browser without installing office software.

## Scope & Deliverables
- Complete visual layout audit and accessibility verification
- High-resolution asset optimization for desktop and mobile devices
- Full client-side PDF export with zero external cloud dependencies
- Final documentation handoff and search engine metadata setup

## Next Steps
Review the milestones above and confirm your target launch date. All formatting, automatic word wrapping, and multi-page pagination are handled automatically when you click Convert Text to PDF.`;

export default function TextToPdfPanel({ onNotify }: TextToPdfPanelProps) {
  const [docTitle, setDocTitle] = useState('Untitled Document');
  const [content, setContent] = useState('');
  const [fontChoice, setFontChoice] = useState<'helvetica' | 'times' | 'courier'>('helvetica');
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4');
  const [fontSize, setFontSize] = useState<number>(11);
  const [includePageNumbers, setIncludePageNumbers] = useState<boolean>(true);
  const [creating, setCreating] = useState<boolean>(false);
  const txtImportRef = useRef<HTMLInputElement>(null);

  const loadTemplate = () => {
    setDocTitle('Project Delivery Proposal');
    setContent(SAMPLE_MARKDOWN);
    onNotify('info', 'Loaded sample Markdown template.');
  };

  const handleImportTextFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setContent(String(reader.result || ''));
      setDocTitle(file.name.replace(/\.(txt|md|markdown)$/i, ''));
      onNotify('success', `Imported "${file.name}" into the editor.`);
    };
    reader.readAsText(file);
  };

  const breakLongWord = (word: string, font: any, size: number, maxWidth: number): string[] => {
    const parts: string[] = [];
    let chunk = '';
    for (const ch of word) {
      const next = chunk + ch;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        chunk = next;
      } else {
        if (chunk) parts.push(chunk);
        chunk = ch;
      }
    }
    if (chunk) parts.push(chunk);
    return parts;
  };

  const wrapParagraph = (text: string, font: any, size: number, maxWidth: number): string[] => {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
        }
        const splitPieces = breakLongWord(word, font, size, maxWidth);
        lines.push(...splitPieces.slice(0, -1));
        currentLine = splitPieces[splitPieces.length - 1] || '';
        continue;
      }

      const test = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidth) {
        currentLine = test;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines.length > 0 ? lines : [''];
  };

  const generatePdf = async () => {
    if (!content.trim()) {
      onNotify('info', 'Type, paste, or import some text or Markdown first.');
      return;
    }

    try {
      setCreating(true);
      const pdfDoc = await PDFDocument.create();
      pdfDoc.setTitle(sanitizeWinAnsi(docTitle.trim() || 'Document'));
      pdfDoc.setCreator('mypdfconverto.com');

      const regularFontEnum =
        fontChoice === 'times'
          ? StandardFonts.TimesRoman
          : fontChoice === 'courier'
          ? StandardFonts.Courier
          : StandardFonts.Helvetica;

      const boldFontEnum =
        fontChoice === 'times'
          ? StandardFonts.TimesRomanBold
          : fontChoice === 'courier'
          ? StandardFonts.CourierBold
          : StandardFonts.HelveticaBold;

      const regularFont = await pdfDoc.embedFont(regularFontEnum);
      const boldFont = await pdfDoc.embedFont(boldFontEnum);

      const [pageW, pageH] = pageSize === 'a4' ? PageSizes.A4 : PageSizes.Letter;
      const marginX = 56;
      const marginTop = 62;
      const marginBottom = 56;
      const maxWidth = pageW - marginX * 2;

      let page = pdfDoc.addPage([pageW, pageH]);
      let cursorY = pageH - marginTop;

      const ensureSpace = (neededHeight: number) => {
        if (cursorY - neededHeight < marginBottom) {
          page = pdfDoc.addPage([pageW, pageH]);
          cursorY = pageH - marginTop;
        }
      };

      const rawLines = content.replace(/\r\n/g, '\n').split('\n');

      for (const rawLine of rawLines) {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          cursorY -= fontSize * 0.9;
          continue;
        }

        const safeLine = sanitizeWinAnsi(trimmed);
        if (!safeLine) continue;

        if (safeLine.startsWith('# ')) {
          const hText = safeLine.slice(2).trim();
          const hSize = fontSize + 9;
          const wrapped = wrapParagraph(hText, boldFont, hSize, maxWidth);
          cursorY -= 6;
          for (const line of wrapped) {
            ensureSpace(hSize + 10);
            page.drawText(line, {
              x: marginX,
              y: cursorY,
              size: hSize,
              font: boldFont,
              color: rgb(0.06, 0.09, 0.16)
            });
            cursorY -= hSize + 8;
          }
          page.drawRectangle({
            x: marginX,
            y: cursorY + 4,
            width: 64,
            height: 2,
            color: rgb(0.86, 0.15, 0.15)
          });
          cursorY -= 12;
        } else if (safeLine.startsWith('## ')) {
          const hText = safeLine.slice(3).trim();
          const hSize = fontSize + 4;
          const wrapped = wrapParagraph(hText, boldFont, hSize, maxWidth);
          cursorY -= 8;
          for (const line of wrapped) {
            ensureSpace(hSize + 8);
            page.drawText(line, {
              x: marginX,
              y: cursorY,
              size: hSize,
              font: boldFont,
              color: rgb(0.12, 0.16, 0.24)
            });
            cursorY -= hSize + 6;
          }
          cursorY -= 4;
        } else if (safeLine.startsWith('- ') || safeLine.startsWith('* ')) {
          const bText = safeLine.slice(2).trim();
          const wrapped = wrapParagraph(bText, regularFont, fontSize, maxWidth - 18);
          wrapped.forEach((line, idx) => {
            ensureSpace(fontSize + 6);
            if (idx === 0) {
              page.drawText('*', {
                x: marginX + 4,
                y: cursorY,
                size: fontSize,
                font: boldFont,
                color: rgb(0.86, 0.15, 0.15)
              });
            }
            page.drawText(line, {
              x: marginX + 18,
              y: cursorY,
              size: fontSize,
              font: regularFont,
              color: rgb(0.2, 0.25, 0.33)
            });
            cursorY -= fontSize * 1.5;
          });
        } else {
          const wrapped = wrapParagraph(safeLine, regularFont, fontSize, maxWidth);
          for (const line of wrapped) {
            ensureSpace(fontSize + 6);
            page.drawText(line, {
              x: marginX,
              y: cursorY,
              size: fontSize,
              font: regularFont,
              color: rgb(0.2, 0.25, 0.33)
            });
            cursorY -= fontSize * 1.55;
          }
        }
      }

      const allPages = pdfDoc.getPages();
      if (includePageNumbers) {
        allPages.forEach((pg, idx) => {
          const label = `Page ${idx + 1} of ${allPages.length}`;
          const w = regularFont.widthOfTextAtSize(label, 9);
          pg.drawText(label, {
            x: pageW - marginX - w,
            y: 26,
            size: 9,
            font: regularFont,
            color: rgb(0.45, 0.5, 0.58)
          });
        });
      }

      const outBytes = await pdfDoc.save({ useObjectStreams: true });
      const slug = (docTitle.trim() || 'document')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      triggerBlobDownload(
        new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
        `${slug || 'document'}_mypdfconverto.pdf`
      );
      onNotify('success', `Generated ${allPages.length}-page PDF cleanly from your text.`);
    } catch (err: any) {
      onNotify('error', `Could not generate PDF: ${err?.message || 'Unknown error'}`);
    } finally {
      setCreating(false);
    }
  };

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <div className="p-6 md:p-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-stone-50 dark:bg-slate-800/50 border border-stone-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <FilePlus2 className="w-4 h-4 text-red-600" /> Document Settings
              </h3>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => txtImportRef.current?.click()}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Import
                </button>
                <button
                  onClick={loadTemplate}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Sample
                </button>
                <input
                  type="file"
                  ref={txtImportRef}
                  accept=".txt,.md,.markdown,text/plain,text/markdown"
                  onChange={handleImportTextFile}
                  className="hidden"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                PDF Document Title
              </label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                  Typography
                </label>
                <select
                  value={fontChoice}
                  onChange={(e) => setFontChoice(e.target.value as 'helvetica' | 'times' | 'courier')}
                  className="w-full text-xs px-2.5 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="helvetica">Helvetica Sans</option>
                  <option value="times">Times Editorial</option>
                  <option value="courier">Courier Mono</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                  Paper Size
                </label>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter')}
                  className="w-full text-xs px-2.5 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="a4">A4 Portrait</option>
                  <option value="letter">US Letter</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5 tabular-nums">
                Body Font Size ({fontSize}pt)
              </label>
              <input
                type="range"
                min={9}
                max={16}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full accent-red-600"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePageNumbers}
                onChange={(e) => setIncludePageNumbers(e.target.checked)}
                className="rounded accent-red-600 w-4 h-4"
              />
              <span>Add bottom-right page numbering</span>
            </label>

            <button
              onClick={generatePdf}
              disabled={creating || !content.trim()}
              className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {creating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Building PDF...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" /> Convert Text to PDF
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col">
          <div className="flex items-center justify-between mb-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Supports <code className="font-mono text-slate-700 dark:text-slate-200"># Heading</code>,{' '}
              <code className="font-mono text-slate-700 dark:text-slate-200">## Subheading</code>, and{' '}
              <code className="font-mono text-slate-700 dark:text-slate-200">- Bullet lists</code>
            </span>
            <span className="tabular-nums font-mono">{wordCount} words</span>
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={16}
            placeholder={'# Document Heading\n\nWrite, paste, or import a .txt/.md file here...\n\n- Bullet point one\n- Bullet point two'}
            className="w-full flex-1 p-4 text-sm font-mono leading-relaxed text-slate-900 dark:text-slate-100 bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/30"
          />
        </div>
      </div>
    </div>
  );
}
