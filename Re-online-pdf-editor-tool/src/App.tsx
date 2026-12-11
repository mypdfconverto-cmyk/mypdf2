import React, { useState, useEffect } from 'react';
import PDFEditor, { WorkspaceMode } from './components/PDFEditor';
import LegalPage, {
  LegalPageSlug,
  LEGAL_PAGE_META,
  VALID_LEGAL_PAGES
} from './components/LegalPage';
import {
  ChevronDown,
  ArrowRight,
  Images,
  FileImage,
  FileType,
  Layers,
  Sliders,
  FilePlus2,
  ShieldCheck,
  CheckCircle2,
  Stamp,
  QrCode
} from 'lucide-react';

const TOOL_SEO_META: Record<
  WorkspaceMode,
  { title: string; description: string; label: string }
> = {
  'edit-pdf': {
    label: 'Edit & Organize PDF',
    title: 'mypdfconverto.com – Free Online PDF Converter & Editor',
    description:
      'Convert images, text, and Markdown to PDF or export PDFs to PNG, JPG, and TXT. Batch merge, split, compress, number, sign, and scrub metadata privately in your browser.'
  },
  'batch-merge': {
    label: 'Batch PDF Merger',
    title: 'Batch Merge PDF Files with Page Ranges – mypdfconverto.com',
    description:
      'Combine multiple PDF documents in one click with custom per-file page ranges and automatic continuous page numbering—100% locally in your browser.'
  },
  'batch-watermark': {
    label: 'Batch PDF Watermark Studio',
    title: 'Batch Watermark PDF Pages with Custom Text, Opacity & Angle – mypdfconverto.com',
    description:
      'Stamp custom text watermarks across multiple PDF files and page ranges with live preview, adjustable opacity, rotation angle, color, 3x3 positioning, and tiled grid mode.'
  },
  'qr-watermark': {
    label: 'QR Code PDF Watermarking',
    title: 'Embed Verifiable QR Codes & Custom URLs on PDF Pages – mypdfconverto.com',
    description:
      'Stamp scannable QR codes, custom per-page URLs, and SHA-256 document verification fingerprints onto PDF pages with live preview, anchor placement, and zero server uploads.'
  },
  'images-to-pdf': {
    label: 'Images to PDF Converter',
    title: 'Convert JPG, PNG & WebP Images to PDF – mypdfconverto.com',
    description:
      'Turn photos, receipts, and scans into clean A4 Portrait, A4 Landscape, or US Letter PDFs with adjustable margins and instant browser-side conversion.'
  },
  'pdf-to-images': {
    label: 'PDF to PNG, JPG & WebP',
    title: 'Convert PDF to PNG, JPG or WebP Images – mypdfconverto.com',
    description:
      'Export PDF pages to crisp PNG, JPG, or WebP images at up to 3x print resolution and download individually or together as a single ZIP archive.'
  },
  'pdf-to-text': {
    label: 'PDF to Text, Markdown & JSON',
    title: 'Extract PDF Text to TXT, Markdown & JSON – mypdfconverto.com',
    description:
      'Pull searchable text from multi-page PDF files with live word count, reading time, keyword search, and instant TXT, Markdown, or JSON download.'
  },
  'text-to-pdf': {
    label: 'Text & Markdown to PDF',
    title: 'Convert Text & Markdown to Formatted PDF – mypdfconverto.com',
    description:
      'Draft clean, paginated PDFs directly from plain text or Markdown headings and bullet lists with selectable typography and automatic page numbering.'
  },
  'metadata-inspector': {
    label: 'PDF Metadata & Privacy Scrubber',
    title: 'Inspect & Scrub Hidden PDF Metadata – mypdfconverto.com',
    description:
      'View and edit PDF SEO properties or erase hidden author, creator, and producer metadata in one click before sharing private files.'
  }
};

const VALID_MODES = Object.keys(TOOL_SEO_META) as WorkspaceMode[];

function getInitialModeFromUrl(): WorkspaceMode {
  if (typeof window === 'undefined') return 'edit-pdf';
  const param = new URLSearchParams(window.location.search).get('tool') as WorkspaceMode | null;
  if (param && VALID_MODES.includes(param)) return param;
  return 'edit-pdf';
}

function getInitialLegalPageFromUrl(): LegalPageSlug | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('page') as LegalPageSlug | null;
  if (param && VALID_LEGAL_PAGES.includes(param)) return param;
  return null;
}

function getInitialTheme(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem('mypdfconverto-theme') === 'dark';
}

interface BentoTool {
  mode: WorkspaceMode;
  num: string;
  title: string;
  desc: string;
  detail: string;
  icon: React.ReactNode;
  featured?: boolean;
}

export default function App() {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(getInitialModeFromUrl);
  const [activeLegalPage, setActiveLegalPage] = useState<LegalPageSlug | null>(getInitialLegalPageFromUrl);
  const [darkMode, setDarkMode] = useState<boolean>(getInitialTheme);
  const [faqOpen, setFaqOpen] = useState<Record<number, boolean>>({ 0: true });
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitted, setContactSubmitted] = useState(false);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('mypdfconverto-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('mypdfconverto-theme', 'light');
    }
  }, [darkMode]);

  // Dynamic SEO metadata, OpenGraph, Canonical, and JSON-LD for both Tools and Legal Pages
  useEffect(() => {
    let title: string;
    let description: string;
    let canonicalUrl: string;

    if (activeLegalPage) {
      const legalMeta = LEGAL_PAGE_META[activeLegalPage];
      title = legalMeta.seoTitle;
      description = legalMeta.seoDescription;
      canonicalUrl = `https://mypdfconverto.com/?page=${activeLegalPage}`;
    } else {
      const toolMeta = TOOL_SEO_META[workspaceMode];
      title = toolMeta.title;
      description = toolMeta.description;
      canonicalUrl =
        workspaceMode === 'edit-pdf'
          ? 'https://mypdfconverto.com/'
          : `https://mypdfconverto.com/?tool=${workspaceMode}`;
    }

    document.title = title;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[property="og:url"]', canonicalUrl);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);

    // Inject or remove dynamic WebPage + BreadcrumbList JSON-LD for Legal Pages
    const existingLd = document.getElementById('dynamic-legal-jsonld');
    if (activeLegalPage) {
      const legalMeta = LEGAL_PAGE_META[activeLegalPage];
      const ldPayload = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebPage',
            name: legalMeta.heading,
            url: canonicalUrl,
            description: legalMeta.seoDescription,
            isPartOf: {
              '@type': 'WebSite',
              name: 'mypdfconverto.com',
              url: 'https://mypdfconverto.com/'
            }
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'Home',
                item: 'https://mypdfconverto.com/'
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: legalMeta.navLabel,
                item: canonicalUrl
              }
            ]
          }
        ]
      };
      const script = existingLd || document.createElement('script');
      script.id = 'dynamic-legal-jsonld';
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(ldPayload);
      if (!existingLd) document.head.appendChild(script);
    } else if (existingLd) {
      existingLd.remove();
    }

    try {
      const current = new URL(window.location.href);
      if (activeLegalPage) {
        current.searchParams.delete('tool');
        current.searchParams.set('page', activeLegalPage);
      } else {
        current.searchParams.delete('page');
        if (workspaceMode === 'edit-pdf') {
          current.searchParams.delete('tool');
        } else {
          current.searchParams.set('tool', workspaceMode);
        }
      }
      window.history.replaceState({}, '', current.toString());
    } catch {
      // Ignore history restrictions in sandboxed frames
    }
  }, [workspaceMode, activeLegalPage]);

  const toggleFaq = (index: number) => {
    setFaqOpen((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  const openToolMode = (mode: WorkspaceMode) => {
    setActiveLegalPage(null);
    setWorkspaceMode(mode);
    setTimeout(() => {
      const el = document.getElementById('converter-workspace');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const openHomeSection = (sectionId: string) => {
    setActiveLegalPage(null);
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const openLegalPage = (slug: LegalPageSlug) => {
    setActiveLegalPage(slug);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const bentoTools: BentoTool[] = [
    {
      mode: 'batch-merge',
      num: '01',
      title: 'Multi-File Batch Merger',
      desc: 'Drop multiple PDFs together, specify exact page slices per file (1-2, odd, or all), reorder the sequence, and stamp continuous page numbers.',
      detail: 'Custom per-file ranges · Continuous page numbers',
      icon: <Layers className="w-5 h-5" />
    },
    {
      mode: 'batch-watermark',
      num: '02',
      title: 'Batch Watermark Studio',
      desc: 'Stamp custom text, opacity, angle, color, and typography across multiple PDFs with a live sheet preview, 9-point anchor grid, or tiled pattern.',
      detail: 'Custom opacity & angle · Single or tiled grid',
      icon: <Stamp className="w-5 h-5" />
    },
    {
      mode: 'qr-watermark',
      num: '03',
      title: 'QR Code Verification Stamp',
      desc: 'Embed scannable QR codes with custom per-page URLs or local SHA-256 document checksums, custom captions, error correction, and exact placement.',
      detail: 'SHA-256 hash · Per-page URLs · PNG export',
      icon: <QrCode className="w-5 h-5" />
    },
    {
      mode: 'metadata-inspector',
      num: '04',
      title: 'Metadata & Privacy Scrubber',
      desc: 'Inspect hidden Author, Title, Subject, Keywords, and software tags embedded in any PDF — edit them for SEO or wipe every field clean in one click.',
      detail: '1-click privacy scrub · SEO metadata editor',
      icon: <ShieldCheck className="w-5 h-5" />
    },
    {
      mode: 'text-to-pdf',
      num: '05',
      title: 'Text & Markdown to PDF',
      desc: 'Draft clean, print-ready PDFs directly from plain notes, imported .txt/.md files, or Markdown headings and bullet lists with automatic wrapping.',
      detail: 'Helvetica, Times & Courier · A4 & Letter',
      icon: <FilePlus2 className="w-5 h-5" />
    },
    {
      mode: 'images-to-pdf',
      num: '06',
      title: 'Images to PDF Converter',
      desc: 'Combine JPG, PNG, and WebP photos or scans into A4 Portrait, A4 Landscape, US Letter, or exact-fit PDF sheets with custom margins.',
      detail: 'JPG, PNG & WebP · Reorderable queue',
      icon: <Images className="w-5 h-5" />
    },
    {
      mode: 'pdf-to-images',
      num: '07',
      title: 'PDF to PNG, JPG & WebP',
      desc: 'Render all pages or a custom range at up to 3x print resolution and download individual sheets or a single bundled ZIP archive.',
      detail: 'Up to 3x DPI · One-click ZIP bundle',
      icon: <FileImage className="w-5 h-5" />
    },
    {
      mode: 'pdf-to-text',
      num: '08',
      title: 'PDF to TXT, Markdown & JSON',
      desc: 'Extract readable text page-by-page with instant word count, reading time, keyword search, clipboard copy, and structured downloads.',
      detail: 'Live search · .TXT / .MD / .JSON export',
      icon: <FileType className="w-5 h-5" />
    },
    {
      mode: 'edit-pdf',
      num: '09',
      title: 'Visual PDF Editor, Headers & Signer',
      desc: 'Rotate, reorder, or duplicate sheets; stamp automated page numbers, running headers, and footers; attach signatures; and split or compress.',
      detail: 'Running headers/footers · Signatures · Compression',
      icon: <Sliders className="w-5 h-5" />
    }
  ];

  const faqs = [
    {
      q: 'Are my PDF files uploaded to a server on mypdfconverto.com?',
      a: 'No. Every conversion, merge, split, compression, metadata scrub, and edit executes 100% locally inside your web browser. Your files never leave your device.'
    },
    {
      q: 'What makes mypdfconverto.com different from other PDF converter sites?',
      a: 'Beyond standard editing, mypdfconverto.com includes a Multi-File Batch Merger with per-file page ranges, a Markdown & Text to PDF creator, a one-click Metadata Privacy Scrubber, automatic page numbering, and PNG/JPG/WebP/ZIP/JSON export—all free with zero file uploads.'
    },
    {
      q: 'Does mypdfconverto.com add any branding or forced watermarks?',
      a: 'Never. Every file you export is completely clean unless you choose to add your own custom watermark.'
    },
    {
      q: 'Can I strip hidden author and software metadata from a PDF?',
      a: 'Yes. Open the Metadata & Privacy tab to inspect Title, Author, Subject, Creator, and dates, edit them for SEO, or scrub all hidden metadata fields in one click before downloading.'
    },
    {
      q: 'Is mypdfconverto.com free to use without creating an account?',
      a: 'Yes. There is no registration, no daily file limit, and no paywall for core conversions.'
    }
  ];

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactSubmitted(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-red-600 selection:text-white transition-colors duration-200">
      {/* Clean 3-Zone Header (Contact & FAQ removed from header) */}
      <header className="bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur border-b border-stone-200 dark:border-slate-800 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-8">
          <button
            onClick={() => openHomeSection('top')}
            className="flex items-center gap-2.5 text-slate-950 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="32" height="32" rx="8" fill="#DC2626" />
              <path
                d="M10 7.5h8.5L23.5 12.5V23.5a1 1 0 0 1-1 1h-12.5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M18.5 7.5V12.5H23.5"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M12.5 17.2H19.5M12.5 20.8H16.8"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </svg>
            <span className="font-display font-bold text-lg tracking-tight">
              mypdfconverto<span className="text-red-600 dark:text-red-500">.com</span>
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <button
              onClick={() => openHomeSection('tools')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              All Tools
            </button>
            <button
              onClick={() => openToolMode('batch-merge')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Batch Merger
            </button>
            <button
              onClick={() => openToolMode('batch-watermark')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Watermark
            </button>
            <button
              onClick={() => openToolMode('images-to-pdf')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Images to PDF
            </button>
            <button
              onClick={() => openHomeSection('workflow')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Workflow
            </button>
          </nav>

          <button
            onClick={() => openToolMode('edit-pdf')}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Launch Studio
          </button>
        </div>
      </header>

      {/* Main View: Dedicated Legal Page OR Main Converter Studio */}
      <main id="top" className="flex-1 py-10 md:py-14 px-6 md:px-10 max-w-7xl mx-auto w-full">
        {activeLegalPage ? (
          <LegalPage
            slug={activeLegalPage}
            onSelectLegal={openLegalPage}
            onBackHome={(mode) => {
              if (mode) {
                openToolMode(mode);
              } else {
                openHomeSection('top');
              }
            }}
          />
        ) : (
          <>
            {/* Editorial Hero */}
            <section className="text-center max-w-3xl mx-auto mb-10">
              <p className="text-xs font-semibold text-red-600 dark:text-red-400 tracking-wide mb-3">
                mypdfconverto.com · Private Browser-Side PDF Studio
              </p>
              <h1
                className="text-4xl sm:text-5xl font-extrabold tracking-tight font-display text-slate-950 dark:text-white leading-[1.1]"
                style={{ textWrap: 'balance' }}
              >
                Convert, Merge &amp; Scrub PDFs Without Uploading a Single Byte
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-4 leading-relaxed max-w-2xl mx-auto">
                Nine precision PDF tools in one fast workspace — batch merge with page ranges, batch watermark, embed verifiable QR codes, stamp running headers and page numbers, convert Images or Markdown to PDF, and scrub metadata locally.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  9 Built-in PDF Engines
                </span>
                <span aria-hidden="true">·</span>
                <span>0 KB Sent to Cloud</span>
                <span aria-hidden="true">·</span>
                <span>Zero Forced Watermarks</span>
                <span aria-hidden="true">·</span>
                <span>No Sign-Up Required</span>
              </div>
            </section>

            {/* Dominant Workspace Focal Anchor */}
            <PDFEditor
              activeMode={workspaceMode}
              onModeChange={setWorkspaceMode}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            />

            {/* Balanced Capabilities Grid */}
            <section className="mt-24 pt-16 border-t border-stone-200 dark:border-slate-800" id="tools">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                <div className="max-w-2xl">
                  <h2 className="text-2xl md:text-3xl font-bold font-display text-slate-950 dark:text-white tracking-tight">
                    Nine Specialized PDF Tools on mypdfconverto.com
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Built to go beyond basic converters. Select any module below to jump straight into its workspace.
                  </p>
                </div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  100% Client-Side Execution
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {bentoTools.map((tool) => (
                  <button
                    key={tool.mode}
                    onClick={() => openToolMode(tool.mode)}
                    className={`text-left bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-6 hover:border-red-500 dark:hover:border-red-500 transition-colors group cursor-pointer flex flex-col justify-between ${
                      tool.featured ? 'lg:col-span-2' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-4">
                        <div className="w-10 h-10 rounded-xl bg-stone-100 dark:bg-slate-800 text-red-600 dark:text-red-400 flex items-center justify-center group-hover:bg-red-600 group-hover:text-white transition-colors">
                          {tool.icon}
                        </div>
                        <span className="text-xs font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                          {tool.num}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-base text-slate-950 dark:text-white">
                        {tool.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                        {tool.desc}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-stone-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {tool.detail}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 whitespace-nowrap shrink-0 group-hover:gap-1.5 transition-all">
                        Open <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Clean 3-Step Workflow */}
            <section className="mt-24 pt-16 border-t border-stone-200 dark:border-slate-800" id="workflow">
              <div className="max-w-2xl mb-10">
                <h2 className="text-2xl md:text-3xl font-bold font-display text-slate-950 dark:text-white tracking-tight">
                  How Local Processing Keeps Documents Fast &amp; Private
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                  Traditional PDF converters upload your private files to remote servers. mypdfconverto.com performs every operation right inside your browser tab.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <article className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-6">
                  <span className="text-xs font-mono font-semibold text-red-600 dark:text-red-400">
                    01. Load Locally
                  </span>
                  <h3 className="font-display font-bold text-base text-slate-950 dark:text-white mt-2">
                    Instant In-Memory Reading
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Drop PDFs, photos, or Markdown text into the workspace. Even large multi-page documents open instantly with zero network upload wait.
                  </p>
                </article>

                <article className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-6">
                  <span className="text-xs font-mono font-semibold text-red-600 dark:text-red-400">
                    02. Convert or Refine
                  </span>
                  <h3 className="font-display font-bold text-base text-slate-950 dark:text-white mt-2">
                    Full Control Over Every Sheet
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Select custom page ranges, attach handwritten signatures, stamp automatic page numbers, scrub author metadata, or switch image formats freely.
                  </p>
                </article>

                <article className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-6">
                  <span className="text-xs font-mono font-semibold text-red-600 dark:text-red-400">
                    03. Export Clean Files
                  </span>
                  <h3 className="font-display font-bold text-base text-slate-950 dark:text-white mt-2">
                    Direct Browser Download
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Download your finished PDF, ZIP archive of PNG/JPG/WebP images, or structured TXT/MD/JSON text cleanly — closing the tab wipes all data.
                  </p>
                </article>
              </div>
            </section>

            {/* FAQ Section (Synced with FAQPage JSON-LD) */}
            <section className="mt-24 pt-16 border-t border-stone-200 dark:border-slate-800" id="faq">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-5">
                  <h2 className="text-2xl md:text-3xl font-bold font-display text-slate-950 dark:text-white tracking-tight leading-tight">
                    Frequently Asked Questions
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-3 leading-relaxed">
                    Straight answers about document security, supported formats, metadata scrubbing, and free access on mypdfconverto.com.
                  </p>

                  <div className="mt-6 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5">
                    <div className="flex items-center gap-2.5 text-slate-950 dark:text-white font-semibold text-sm">
                      <ShieldCheck className="w-5 h-5 text-red-600 shrink-0" />
                      <span>Built for Confidential Documents</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                      Because files stay in your local browser memory, contracts, tax forms, IDs, and client invoices never touch third-party storage buckets.
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-7 space-y-3">
                  {faqs.map((faq, idx) => {
                    const isOpen = !!faqOpen[idx];
                    return (
                      <div
                        key={idx}
                        className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden"
                      >
                        <button
                          onClick={() => toggleFaq(idx)}
                          aria-expanded={isOpen}
                          className="w-full text-left px-5 py-4 flex items-center justify-between gap-4 cursor-pointer"
                        >
                          <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                            {faq.q}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                              isOpen ? 'rotate-180 text-red-600' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="px-5 pb-4 pt-1 text-sm text-slate-600 dark:text-slate-400 border-t border-stone-100 dark:border-slate-800 leading-relaxed">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Support & Feedback Section */}
            <section className="mt-24 pt-16 border-t border-stone-200 dark:border-slate-800 max-w-xl mx-auto" id="contact">
              <div className="text-center mb-8">
                <h2 className="text-2xl md:text-3xl font-bold font-display text-slate-950 dark:text-white tracking-tight">
                  Need Support or Have Feedback?
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                  Write directly to{' '}
                  <a
                    href="mailto:support@mypdfconverto.com"
                    className="text-red-600 dark:text-red-400 font-medium hover:underline"
                  >
                    support@mypdfconverto.com
                  </a>{' '}
                  or send a note below.
                </p>
              </div>

              {contactSubmitted ? (
                <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-2xl p-8 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
                  <h3 className="font-display font-bold text-slate-950 dark:text-white text-base">
                    Message Sent
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                    Thanks for contacting mypdfconverto.com. We review every inquiry promptly.
                  </p>
                  <button
                    onClick={() => setContactSubmitted(false)}
                    className="mt-5 px-4 py-2 bg-slate-900 dark:bg-white dark:text-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleContactSubmit}
                  className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 p-6 rounded-2xl space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                        Your Name
                      </label>
                      <input
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Jordan Patel"
                        className="w-full text-sm px-3.5 py-2.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="you@mypdfconverto.com"
                        className="w-full text-sm px-3.5 py-2.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                      Message
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="How can we help with your PDF workflow?"
                      className="w-full text-sm px-3.5 py-2.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold text-sm rounded-xl transition-colors cursor-pointer"
                  >
                    Send Message
                  </button>
                </form>
              )}
            </section>
          </>
        )}
      </main>

      {/* Editorial Footer with Dedicated SEO Legal Pages */}
      <footer className="bg-slate-950 text-slate-400 border-t border-slate-800 py-12 px-6 md:px-10 mt-20">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-4">
            <button
              onClick={() => openHomeSection('top')}
              className="flex items-center gap-2.5 text-white mb-3 cursor-pointer"
            >
              <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <rect width="32" height="32" rx="8" fill="#DC2626" />
                <path
                  d="M10 7.5h8.5L23.5 12.5V23.5a1 1 0 0 1-1 1h-12.5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path d="M18.5 7.5V12.5H23.5" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
              </svg>
              <span className="font-display font-bold text-base tracking-tight">
                mypdfconverto.com
              </span>
            </button>
            <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
              Private browser-side PDF converter and document studio. Convert, batch merge, split, compress, sign, and scrub PDFs with zero server uploads.
            </p>
            <p className="text-xs text-slate-400 mt-3">
              Support:{' '}
              <a href="mailto:support@mypdfconverto.com" className="text-slate-200 hover:underline">
                support@mypdfconverto.com
              </a>
            </p>
          </div>

          <div className="md:col-span-4">
            <h4 className="text-white text-xs font-semibold mb-3.5">PDF Studio Tools</h4>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <button
                onClick={() => openToolMode('edit-pdf')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                Edit &amp; Organize
              </button>
              <button
                onClick={() => openToolMode('batch-merge')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                Batch Merger
              </button>
              <button
                onClick={() => openToolMode('batch-watermark')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                Batch Watermark
              </button>
              <button
                onClick={() => openToolMode('qr-watermark')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                QR Code Stamp
              </button>
              <button
                onClick={() => openToolMode('images-to-pdf')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                Images to PDF
              </button>
              <button
                onClick={() => openToolMode('pdf-to-images')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                PDF to PNG/JPG/WebP
              </button>
              <button
                onClick={() => openToolMode('pdf-to-text')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                PDF to Text/MD/JSON
              </button>
              <button
                onClick={() => openToolMode('text-to-pdf')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                Text &amp; MD to PDF
              </button>
              <button
                onClick={() => openToolMode('metadata-inspector')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                Metadata Scrubber
              </button>
            </div>
          </div>

          <div className="md:col-span-4">
            <h4 className="text-white text-xs font-semibold mb-3.5">Legal &amp; Company</h4>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <a
                href="/?page=privacy-policy"
                onClick={(e) => {
                  e.preventDefault();
                  openLegalPage('privacy-policy');
                }}
                className="hover:text-white transition-colors"
              >
                Privacy Policy
              </a>
              <a
                href="/?page=terms-of-service"
                onClick={(e) => {
                  e.preventDefault();
                  openLegalPage('terms-of-service');
                }}
                className="hover:text-white transition-colors"
              >
                Terms of Service
              </a>
              <a
                href="/?page=disclaimer"
                onClick={(e) => {
                  e.preventDefault();
                  openLegalPage('disclaimer');
                }}
                className="hover:text-white transition-colors"
              >
                Disclaimer
              </a>
              <a
                href="/?page=cookie-policy"
                onClick={(e) => {
                  e.preventDefault();
                  openLegalPage('cookie-policy');
                }}
                className="hover:text-white transition-colors"
              >
                Cookie Policy
              </a>
              <a
                href="/?page=about-us"
                onClick={(e) => {
                  e.preventDefault();
                  openLegalPage('about-us');
                }}
                className="hover:text-white transition-colors"
              >
                About Us
              </a>
              <button
                onClick={() => openHomeSection('faq')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                FAQ
              </button>
              <button
                onClick={() => openHomeSection('contact')}
                className="text-left hover:text-white transition-colors cursor-pointer"
              >
                Support
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto border-t border-slate-800/80 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
          <span>&copy; 2026 mypdfconverto.com. All rights reserved.</span>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="/?page=privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                openLegalPage('privacy-policy');
              }}
              className="hover:text-white transition-colors"
            >
              Privacy
            </a>
            <a
              href="/?page=terms-of-service"
              onClick={(e) => {
                e.preventDefault();
                openLegalPage('terms-of-service');
              }}
              className="hover:text-white transition-colors"
            >
              Terms
            </a>
            <a
              href="/?page=disclaimer"
              onClick={(e) => {
                e.preventDefault();
                openLegalPage('disclaimer');
              }}
              className="hover:text-white transition-colors"
            >
              Disclaimer
            </a>
            <a
              href="/?page=cookie-policy"
              onClick={(e) => {
                e.preventDefault();
                openLegalPage('cookie-policy');
              }}
              className="hover:text-white transition-colors"
            >
              Cookies
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
