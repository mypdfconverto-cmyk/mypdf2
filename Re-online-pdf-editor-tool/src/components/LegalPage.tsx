import React from 'react';
import { ArrowLeft, ShieldCheck, FileText, AlertTriangle, Cookie, Info } from 'lucide-react';
import { WorkspaceMode } from './PDFEditor';

export type LegalPageSlug =
  | 'privacy-policy'
  | 'terms-of-service'
  | 'disclaimer'
  | 'cookie-policy'
  | 'about-us';

export interface LegalMeta {
  slug: LegalPageSlug;
  navLabel: string;
  heading: string;
  seoTitle: string;
  seoDescription: string;
  lastUpdated: string;
}

export const LEGAL_PAGE_META: Record<LegalPageSlug, LegalMeta> = {
  'privacy-policy': {
    slug: 'privacy-policy',
    navLabel: 'Privacy Policy',
    heading: 'Privacy Policy',
    seoTitle: 'Privacy Policy – mypdfconverto.com',
    seoDescription:
      'Learn how mypdfconverto.com protects your document privacy with 100% browser-side PDF conversion, zero cloud uploads, and no file storage.',
    lastUpdated: 'December 11, 2026'
  },
  'terms-of-service': {
    slug: 'terms-of-service',
    navLabel: 'Terms of Service',
    heading: 'Terms of Service',
    seoTitle: 'Terms of Service – mypdfconverto.com',
    seoDescription:
      'Read the Terms of Service governing the free online PDF converter, batch merger, editor, and metadata scrubber at mypdfconverto.com.',
    lastUpdated: 'December 11, 2026'
  },
  disclaimer: {
    slug: 'disclaimer',
    navLabel: 'Disclaimer',
    heading: 'Disclaimer',
    seoTitle: 'Disclaimer – mypdfconverto.com',
    seoDescription:
      'Important usage disclaimer, backup recommendations, and browser-side processing details for PDF tools on mypdfconverto.com.',
    lastUpdated: 'December 11, 2026'
  },
  'cookie-policy': {
    slug: 'cookie-policy',
    navLabel: 'Cookie Policy',
    heading: 'Cookie & Local Storage Policy',
    seoTitle: 'Cookie & Local Storage Policy – mypdfconverto.com',
    seoDescription:
      'Understand how mypdfconverto.com uses minimal browser local storage for Light/Dark theme preferences without invasive tracking cookies.',
    lastUpdated: 'December 11, 2026'
  },
  'about-us': {
    slug: 'about-us',
    navLabel: 'About Us',
    heading: 'About mypdfconverto.com',
    seoTitle: 'About Us – Private Online PDF Studio | mypdfconverto.com',
    seoDescription:
      'Discover the mission behind mypdfconverto.com — a fast, private, zero-upload PDF converter and document studio built for everyday productivity.',
    lastUpdated: 'December 11, 2026'
  }
};

export const VALID_LEGAL_PAGES = Object.keys(LEGAL_PAGE_META) as LegalPageSlug[];

interface LegalPageProps {
  slug: LegalPageSlug;
  onSelectLegal: (slug: LegalPageSlug) => void;
  onBackHome: (mode?: WorkspaceMode) => void;
}

export default function LegalPage({ slug, onSelectLegal, onBackHome }: LegalPageProps) {
  const meta = LEGAL_PAGE_META[slug];

  const pageIcons: Record<LegalPageSlug, React.ReactNode> = {
    'privacy-policy': <ShieldCheck className="w-4 h-4" />,
    'terms-of-service': <FileText className="w-4 h-4" />,
    disclaimer: <AlertTriangle className="w-4 h-4" />,
    'cookie-policy': <Cookie className="w-4 h-4" />,
    'about-us': <Info className="w-4 h-4" />
  };

  return (
    <div className="max-w-6xl mx-auto py-8 md:py-12">
      {/* Breadcrumb + Back button */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-stone-200 dark:border-slate-800">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <button
            onClick={() => onBackHome()}
            className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
          >
            Home
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 dark:text-slate-100 font-medium">{meta.navLabel}</span>
        </nav>

        <button
          onClick={() => onBackHome('edit-pdf')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-red-500 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-red-600" /> Back to PDF Converter
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 mt-8">
        {/* Sidebar Navigation across all Legal Pages */}
        <aside className="lg:col-span-3">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
            Legal &amp; Information
          </p>
          <nav aria-label="Legal documents" className="space-y-1">
            {VALID_LEGAL_PAGES.map((itemSlug) => {
              const item = LEGAL_PAGE_META[itemSlug];
              const active = itemSlug === slug;
              return (
                <button
                  key={itemSlug}
                  onClick={() => onSelectLegal(itemSlug)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-red-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {pageIcons[itemSlug]}
                  <span>{item.navLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 p-4 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <p className="font-semibold text-slate-900 dark:text-white mb-1">Questions?</p>
            <p>
              Email our team directly at{' '}
              <a
                href="mailto:support@mypdfconverto.com"
                className="text-red-600 dark:text-red-400 font-medium hover:underline break-all"
              >
                support@mypdfconverto.com
              </a>
            </p>
          </div>
        </aside>

        {/* Main Semantic Article */}
        <article className="lg:col-span-9 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10">
          <header className="pb-6 border-b border-stone-200 dark:border-slate-800">
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              mypdfconverto.com · Last updated {meta.lastUpdated}
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold font-display tracking-tight text-slate-950 dark:text-white mt-2">
              {meta.heading}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-3 leading-relaxed">
              {meta.seoDescription}
            </p>
          </header>

          <div className="mt-8 space-y-7 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {slug === 'privacy-policy' && (
              <>
                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    1. Zero-Upload, 100% Browser-Side Processing
                  </h2>
                  <p>
                    At <strong>mypdfconverto.com</strong>, your files never leave your computer, tablet, or phone. Every tool on our website — including Edit &amp; Organize PDF, Multi-File Batch Merger, Images to PDF, PDF to PNG/JPG/WebP, PDF to Text/Markdown/JSON, Text &amp; Markdown to PDF, and Metadata &amp; Privacy Scrubber — executes completely inside your web browser using client-side JavaScript and HTML5 Canvas.
                  </p>
                  <p className="mt-2">
                    We do not upload, transmit, inspect, log, or store any PDF documents, images, text extracts, or drawn signatures on remote servers. Closing your browser tab or clicking &ldquo;Clear&rdquo; immediately releases all document bytes from local device memory.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    2. Information We Do and Do Not Collect
                  </h2>
                  <ul className="list-disc pl-5 space-y-1.5">
                    <li>
                      <strong>No Document Collection:</strong> We never see file names, file contents, metadata, or downloaded outputs.
                    </li>
                    <li>
                      <strong>No Mandatory Accounts:</strong> You can use every conversion tool on mypdfconverto.com without registering, logging in, or sharing personal contact details.
                    </li>
                    <li>
                      <strong>Voluntary Support Messages:</strong> If you email <a href="mailto:support@mypdfconverto.com" className="text-red-600 dark:text-red-400 hover:underline">support@mypdfconverto.com</a> or submit the support form, we use your name and email solely to reply to your request.
                    </li>
                  </ul>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    3. Local Preferences &amp; Third-Party Assets
                  </h2>
                  <p>
                    mypdfconverto.com saves your Light/Dark appearance choice in your browser&apos;s <code className="font-mono text-xs">localStorage</code> under the key <code className="font-mono text-xs">mypdfconverto-theme</code>. Standard browser requests load static typography from Google Fonts and the PDF.js rendering library from Cloudflare CDN; neither service ever receives your local documents.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    4. Your Privacy Rights (GDPR &amp; CCPA)
                  </h2>
                  <p>
                    Because mypdfconverto.com does not maintain user databases or retain uploaded files, you maintain complete custody of your documents at all times. If you have previously emailed our support address and would like your correspondence deleted, contact <a href="mailto:support@mypdfconverto.com" className="text-red-600 dark:text-red-400 hover:underline">support@mypdfconverto.com</a> and we will erase it promptly.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    5. Policy Updates
                  </h2>
                  <p>
                    We may revise this Privacy Policy occasionally to reflect new browser tools or regulatory requirements. The effective date at the top of this page always shows the latest revision.
                  </p>
                </section>
              </>
            )}

            {slug === 'terms-of-service' && (
              <>
                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    1. Acceptance of Terms
                  </h2>
                  <p>
                    By accessing or using <strong>mypdfconverto.com</strong>, you agree to be bound by these Terms of Service. If you do not agree with any part of these terms, please refrain from using the website.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    2. Permitted Use &amp; User Responsibility
                  </h2>
                  <p>
                    mypdfconverto.com provides free, client-side PDF conversion and editing tools for personal, educational, and commercial workflows. You agree to process only documents that you own or have legal authorization to convert, merge, modify, or sign.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    3. Intellectual Property &amp; File Ownership
                  </h2>
                  <p>
                    You retain 100% ownership and all intellectual property rights over every PDF, image, text snippet, and signature you process in your browser. mypdfconverto.com claims zero rights to your files and never adds forced branding or watermarks to your exports.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    4. Service Availability &amp; Warranties
                  </h2>
                  <p>
                    Our tools are provided on an &ldquo;as-is&rdquo; and &ldquo;as-available&rdquo; basis without express or implied warranties. Because processing relies on your browser&apos;s available memory and JavaScript engine, extremely large or password-encrypted PDFs may behave differently across devices.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    5. Limitation of Liability
                  </h2>
                  <p>
                    Always retain backup copies of important original records before compressing, editing, splitting, or scrubbing metadata. Under no circumstances shall mypdfconverto.com be liable for indirect or consequential data loss resulting from local file modifications.
                  </p>
                </section>
              </>
            )}

            {slug === 'disclaimer' && (
              <>
                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    1. General Utility Disclaimer
                  </h2>
                  <p>
                    All PDF conversion, editing, compression, and metadata tools on <strong>mypdfconverto.com</strong> are intended as general-purpose productivity utilities. While we strive for accurate layout rendering and standards-compliant PDF output, complex PDFs containing proprietary fonts, interactive JavaScript forms, or digital certificates may render differently after modification.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    2. Digital Signatures vs. Cryptographic Certificates
                  </h2>
                  <p>
                    The handwritten signature pad on mypdfconverto.com embeds a visual signature image onto your PDF sheet for everyday approvals and agreements. It is not a cryptographic PKI / certificate-authority digital signature and does not constitute legal advice. Verify your jurisdiction&apos;s e-signature requirements for notarized or regulated filings.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    3. Always Keep Original Backups
                  </h2>
                  <p>
                    Before permanently overwriting original files or scrubbing metadata from legal, tax, medical, or academic records, keep an untouched backup copy on your device.
                  </p>
                </section>
              </>
            )}

            {slug === 'cookie-policy' && (
              <>
                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    1. Zero Invasive Tracking Cookies
                  </h2>
                  <p>
                    <strong>mypdfconverto.com</strong> respects your browsing privacy. We do not place cross-site advertising cookies, behavioral profiling trackers, or third-party ad-network beacons on our PDF tools.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    2. Functional Browser Storage We Use
                  </h2>
                  <div className="overflow-x-auto border border-stone-200 dark:border-slate-800 rounded-xl mt-3">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Storage Key</th>
                          <th className="py-2.5 px-4 font-semibold">Type</th>
                          <th className="py-2.5 px-4 font-semibold">Purpose</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 dark:divide-slate-800">
                        <tr>
                          <td className="py-2.5 px-4 font-mono">mypdfconverto-theme</td>
                          <td className="py-2.5 px-4">localStorage</td>
                          <td className="py-2.5 px-4">Remembers your Light or Dark appearance preference across visits.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    3. Managing or Clearing Storage
                  </h2>
                  <p>
                    You can inspect or clear <code className="font-mono text-xs">localStorage</code> at any time via your browser&apos;s site settings or privacy controls. Clearing storage will simply reset the interface to the default Light theme without affecting any PDF features.
                  </p>
                </section>
              </>
            )}

            {slug === 'about-us' && (
              <>
                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    Why We Built mypdfconverto.com
                  </h2>
                  <p>
                    Most online PDF websites force you to upload confidential files to unknown cloud servers, wait in slow queues, hit arbitrary daily conversion limits, or pay just to merge a few pages cleanly. <strong>mypdfconverto.com</strong> was built to solve that problem permanently by moving every PDF engine directly into your web browser.
                  </p>
                </section>

                <section>
                  <h2 className="font-display font-bold text-lg text-slate-950 dark:text-white mb-2">
                    Our Seven Core Browser-Side Engines
                  </h2>
                  <ul className="list-disc pl-5 space-y-1.5">
                    <li>
                      <strong>Edit &amp; Organize PDF:</strong> Visually rotate, reorder, duplicate, or delete sheets, add running headers, automatic page numbers, text annotations, logos, signatures, watermarks, split Odd/Even ranges, and compress PDF size.
                    </li>
                    <li>
                      <strong>Multi-File Batch Merger:</strong> Merge multiple PDFs with custom per-file page ranges and optional continuous page numbering.
                    </li>
                    <li>
                      <strong>Images to PDF:</strong> Combine JPG, PNG, and WebP images into A4 Portrait, A4 Landscape, US Letter, or exact-fit PDFs.
                    </li>
                    <li>
                      <strong>PDF to PNG / JPG / WebP:</strong> Render sharp page images at up to 3x print resolution and export individually or in one ZIP archive.
                    </li>
                    <li>
                      <strong>PDF to TXT / Markdown / JSON:</strong> Extract searchable text with live word count, reading time, keyword search, and structured export.
                    </li>
                    <li>
                      <strong>Text &amp; Markdown to PDF:</strong> Turn structured notes or imported `.txt`/`.md` files into clean paginated PDFs.
                    </li>
                    <li>
                      <strong>Metadata &amp; Privacy Scrubber:</strong> Inspect hidden document fields, update SEO tags, or strip all author/software metadata in one click.
                    </li>
                  </ul>
                </section>

                <div className="pt-2">
                  <button
                    onClick={() => onBackHome('edit-pdf')}
                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Start Using mypdfconverto.com Tools
                  </button>
                </div>
              </>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}
