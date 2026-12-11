import React from 'react';
import { Hash, RotateCcw, AlignLeft, AlignCenter, AlignRight } from 'lucide-react';

export type PageNumberPosition =
  | 'none'
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type PageNumberFormat =
  | 'page-x-of-y'
  | 'x-slash-y'
  | 'page-x'
  | 'x-only'
  | 'dash-x-dash'
  | 'roman';

export type RunningAlign = 'left' | 'center' | 'right';
export type RunningFontKey = 'helvetica' | 'times' | 'courier';

export interface HeaderFooterConfig {
  numberPosition: PageNumberPosition;
  numberFormat: PageNumberFormat;
  startNumber: number;
  headerText: string;
  headerAlign: RunningAlign;
  footerText: string;
  footerAlign: RunningAlign;
  fontKey: RunningFontKey;
  fontSize: number;
  color: string;
  marginPt: number;
  skipFirstPage: boolean;
  showDividerRule: boolean;
}

export const DEFAULT_HEADER_FOOTER_CONFIG: HeaderFooterConfig = {
  numberPosition: 'none',
  numberFormat: 'page-x-of-y',
  startNumber: 1,
  headerText: '',
  headerAlign: 'left',
  footerText: '',
  footerAlign: 'left',
  fontKey: 'helvetica',
  fontSize: 9.5,
  color: '#475569',
  marginPt: 26,
  skipFirstPage: false,
  showDividerRule: false
};

export interface ResolvedRunningZones {
  hasHeader: boolean;
  hasFooter: boolean;
  top: { left: string; center: string; right: string };
  bottom: { left: string; center: string; right: string };
}

function toRomanLower(num: number): string {
  const n = Math.max(1, Math.min(3999, Math.floor(num)));
  const map: [number, string][] = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i']
  ];
  let rem = n;
  let out = '';
  for (const [val, sym] of map) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function formatPageNumberLabel(
  pageNumber: number,
  totalNumber: number,
  format: PageNumberFormat
): string {
  switch (format) {
    case 'x-slash-y':
      return `${pageNumber} / ${totalNumber}`;
    case 'page-x':
      return `Page ${pageNumber}`;
    case 'x-only':
      return `${pageNumber}`;
    case 'dash-x-dash':
      return `- ${pageNumber} -`;
    case 'roman':
      return toRomanLower(pageNumber);
    case 'page-x-of-y':
    default:
      return `Page ${pageNumber} of ${totalNumber}`;
  }
}

function interpolateTokens(template: string, pageNum: number, totalNum: number): string {
  const today = new Date().toISOString().slice(0, 10);
  return template
    .replace(/\{page\}/gi, String(pageNum))
    .replace(/\{total\}/gi, String(totalNum))
    .replace(/\{date\}/gi, today);
}

/**
 * Resolves exact left / center / right text slots for the top header and bottom footer
 * of a specific page (0-based visibleIndex out of totalVisiblePages), preventing collisions
 * when a page number and a header/footer occupy the same alignment slot.
 */
export function resolvePageRunningZones(
  config: HeaderFooterConfig,
  visibleIndex: number,
  totalVisiblePages: number
): ResolvedRunningZones {
  const empty: ResolvedRunningZones = {
    hasHeader: false,
    hasFooter: false,
    top: { left: '', center: '', right: '' },
    bottom: { left: '', center: '', right: '' }
  };

  if (config.skipFirstPage && visibleIndex === 0) {
    return empty;
  }

  const startAt = Math.max(1, Math.floor(config.startNumber || 1));
  const effectiveOffset = config.skipFirstPage ? visibleIndex - 1 : visibleIndex;
  const effectiveTotal = Math.max(1, config.skipFirstPage ? totalVisiblePages - 1 : totalVisiblePages);
  const currentNum = startAt + Math.max(0, effectiveOffset);
  const displayTotal = startAt + effectiveTotal - 1;

  const top = { left: '', center: '', right: '' };
  const bottom = { left: '', center: '', right: '' };

  const headerTrimmed = config.headerText.trim();
  if (headerTrimmed) {
    top[config.headerAlign] = interpolateTokens(headerTrimmed, currentNum, displayTotal);
  }

  const footerTrimmed = config.footerText.trim();
  if (footerTrimmed) {
    bottom[config.footerAlign] = interpolateTokens(footerTrimmed, currentNum, displayTotal);
  }

  if (config.numberPosition !== 'none') {
    const numLabel = formatPageNumberLabel(currentNum, displayTotal, config.numberFormat);
    const [band, align] = config.numberPosition.split('-') as ['top' | 'bottom', RunningAlign];
    const target = band === 'top' ? top : bottom;
    target[align] = target[align] ? `${target[align]}  |  ${numLabel}` : numLabel;
  }

  const hasHeader = Boolean(top.left || top.center || top.right);
  const hasFooter = Boolean(bottom.left || bottom.center || bottom.right);

  return { hasHeader, hasFooter, top, bottom };
}

export function hasAnyHeaderFooterStamp(config: HeaderFooterConfig): boolean {
  return (
    config.numberPosition !== 'none' ||
    config.headerText.trim() !== '' ||
    config.footerText.trim() !== ''
  );
}

interface HeaderFooterControlsProps {
  config: HeaderFooterConfig;
  totalPages: number;
  onChange: (next: HeaderFooterConfig) => void;
}

const COLOR_SWATCHES = [
  { label: 'Slate', hex: '#475569' },
  { label: 'Obsidian', hex: '#0f172a' },
  { label: 'Crimson', hex: '#dc2626' },
  { label: 'Navy', hex: '#1d4ed8' }
];

export default function HeaderFooterControls({
  config,
  totalPages,
  onChange
}: HeaderFooterControlsProps) {
  const update = <K extends keyof HeaderFooterConfig>(key: K, value: HeaderFooterConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  const applyPreset = (preset: 'report' | 'legal' | 'minimal') => {
    if (preset === 'report') {
      onChange({
        ...config,
        numberPosition: 'bottom-right',
        numberFormat: 'page-x-of-y',
        headerText: 'Quarterly Report',
        headerAlign: 'left',
        footerText: 'mypdfconverto.com · {date}',
        footerAlign: 'left',
        showDividerRule: true,
        skipFirstPage: false
      });
    } else if (preset === 'legal') {
      onChange({
        ...config,
        numberPosition: 'bottom-center',
        numberFormat: 'dash-x-dash',
        headerText: 'CONFIDENTIAL DOCUMENT',
        headerAlign: 'right',
        footerText: '',
        footerAlign: 'left',
        fontKey: 'times',
        showDividerRule: true,
        skipFirstPage: true
      });
    } else {
      onChange({
        ...DEFAULT_HEADER_FOOTER_CONFIG,
        numberPosition: 'bottom-center',
        numberFormat: 'x-slash-y',
        startNumber: 1
      });
    }
  };

  const isActive = hasAnyHeaderFooterStamp(config);
  const activePageCount = isActive
    ? Math.max(0, config.skipFirstPage ? totalPages - 1 : totalPages)
    : 0;

  return (
    <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Hash className="w-3.5 h-3.5 text-red-600" /> Page Numbers, Headers &amp; Footers
        </h4>
        {isActive && (
          <button
            type="button"
            onClick={() => onChange(DEFAULT_HEADER_FOOTER_CONFIG)}
            className="text-[11px] font-semibold text-slate-500 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        )}
      </div>

      {/* Quick Editorial Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => applyPreset('report')}
          className="px-2 py-1 rounded-md text-[11px] font-semibold bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          Report Layout
        </button>
        <button
          type="button"
          onClick={() => applyPreset('legal')}
          className="px-2 py-1 rounded-md text-[11px] font-semibold bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          Legal Brief
        </button>
        <button
          type="button"
          onClick={() => applyPreset('minimal')}
          className="px-2 py-1 rounded-md text-[11px] font-semibold bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          Clean Numbers
        </button>
      </div>

      {/* Page Numbering Position + Format + Start At */}
      <div className="space-y-2.5 pt-1 border-t border-stone-100 dark:border-slate-800">
        <div>
          <label
            htmlFor="hf-number-position"
            className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1"
          >
            Automatic Page Number Position
          </label>
          <select
            id="hf-number-position"
            value={config.numberPosition}
            onChange={(e) => update('numberPosition', e.target.value as PageNumberPosition)}
            className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="none">Disabled</option>
            <option value="bottom-right">Footer — Bottom Right</option>
            <option value="bottom-center">Footer — Bottom Center</option>
            <option value="bottom-left">Footer — Bottom Left</option>
            <option value="top-right">Header — Top Right</option>
            <option value="top-center">Header — Top Center</option>
            <option value="top-left">Header — Top Left</option>
          </select>
        </div>

        {config.numberPosition !== 'none' && (
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label
                htmlFor="hf-number-format"
                className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1"
              >
                Number Format
              </label>
              <select
                id="hf-number-format"
                value={config.numberFormat}
                onChange={(e) => update('numberFormat', e.target.value as PageNumberFormat)}
                className="w-full text-xs px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="page-x-of-y">Page 1 of N</option>
                <option value="x-slash-y">1 / N</option>
                <option value="page-x">Page 1</option>
                <option value="x-only">1, 2, 3</option>
                <option value="dash-x-dash">- 1 -</option>
                <option value="roman">i, ii, iii (Roman)</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="hf-start-number"
                className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1"
              >
                Start At
              </label>
              <input
                id="hf-start-number"
                type="number"
                min={1}
                max={9999}
                value={config.startNumber}
                onChange={(e) => update('startNumber', Math.max(1, Number(e.target.value) || 1))}
                className="w-full text-xs px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
          </div>
        )}
      </div>

      {/* Running Header */}
      <div className="space-y-1.5 pt-1 border-t border-stone-100 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <label
            htmlFor="hf-header-text"
            className="text-[11px] text-slate-500 dark:text-slate-400"
          >
            Running Header Text
          </label>
          <div className="inline-flex items-center gap-0.5 bg-stone-100 dark:bg-slate-800 p-0.5 rounded-md">
            {(
              [
                { id: 'left', icon: <AlignLeft className="w-3 h-3" />, label: 'Align header left' },
                { id: 'center', icon: <AlignCenter className="w-3 h-3" />, label: 'Align header center' },
                { id: 'right', icon: <AlignRight className="w-3 h-3" />, label: 'Align header right' }
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                aria-label={btn.label}
                onClick={() => update('headerAlign', btn.id)}
                className={`p-1 rounded transition-colors cursor-pointer ${
                  config.headerAlign === btn.id
                    ? 'bg-white dark:bg-slate-900 text-red-600 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {btn.icon}
              </button>
            ))}
          </div>
        </div>
        <input
          id="hf-header-text"
          type="text"
          value={config.headerText}
          onChange={(e) => update('headerText', e.target.value)}
          placeholder="e.g. Q4 Report — {date}"
          className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        />
      </div>

      {/* Running Footer */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="hf-footer-text"
            className="text-[11px] text-slate-500 dark:text-slate-400"
          >
            Running Footer Text
          </label>
          <div className="inline-flex items-center gap-0.5 bg-stone-100 dark:bg-slate-800 p-0.5 rounded-md">
            {(
              [
                { id: 'left', icon: <AlignLeft className="w-3 h-3" />, label: 'Align footer left' },
                { id: 'center', icon: <AlignCenter className="w-3 h-3" />, label: 'Align footer center' },
                { id: 'right', icon: <AlignRight className="w-3 h-3" />, label: 'Align footer right' }
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                aria-label={btn.label}
                onClick={() => update('footerAlign', btn.id)}
                className={`p-1 rounded transition-colors cursor-pointer ${
                  config.footerAlign === btn.id
                    ? 'bg-white dark:bg-slate-900 text-red-600 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {btn.icon}
              </button>
            ))}
          </div>
        </div>
        <input
          id="hf-footer-text"
          type="text"
          value={config.footerText}
          onChange={(e) => update('footerText', e.target.value)}
          placeholder="e.g. Confidential · mypdfconverto.com"
          className="w-full text-xs px-3 py-2 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        />
        <p className="text-[10px] text-slate-400 dark:text-slate-500">
          Tokens supported: <code className="font-mono">{'{page}'}</code>,{' '}
          <code className="font-mono">{'{total}'}</code>, <code className="font-mono">{'{date}'}</code>
        </p>
      </div>

      {/* Typography, Color, Margin & Options */}
      {isActive && (
        <div className="space-y-3 pt-2.5 border-t border-stone-100 dark:border-slate-800">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="hf-font-family"
                className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1"
              >
                Typeface
              </label>
              <select
                id="hf-font-family"
                value={config.fontKey}
                onChange={(e) => update('fontKey', e.target.value as RunningFontKey)}
                className="w-full text-xs px-2.5 py-1.5 border border-stone-200 dark:border-slate-700 rounded-lg bg-stone-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="helvetica">Helvetica</option>
                <option value="times">Times Roman</option>
                <option value="courier">Courier Mono</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="hf-font-size"
                className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1 tabular-nums"
              >
                Size ({config.fontSize}pt)
              </label>
              <input
                id="hf-font-size"
                type="range"
                min={7.5}
                max={15}
                step={0.5}
                value={config.fontSize}
                onChange={(e) => update('fontSize', Number(e.target.value))}
                className="w-full accent-red-600 mt-1.5 cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 items-center">
            <div>
              <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                Ink Color
              </label>
              <div className="flex items-center gap-1.5">
                {COLOR_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.label}
                    aria-label={`Select ${sw.label} ink`}
                    onClick={() => update('color', sw.hex)}
                    className={`w-6 h-6 rounded-md border cursor-pointer ${
                      config.color.toLowerCase() === sw.hex
                        ? 'ring-2 ring-red-600 ring-offset-1 dark:ring-offset-slate-900 border-white'
                        : 'border-stone-300 dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom running text color"
                  value={config.color}
                  onChange={(e) => update('color', e.target.value)}
                  className="w-6 h-6 p-0.5 rounded-md border border-stone-200 dark:border-slate-700 bg-white cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="hf-margin-slider"
                className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1 tabular-nums"
              >
                Edge Margin ({config.marginPt}pt)
              </label>
              <input
                id="hf-margin-slider"
                type="range"
                min={16}
                max={48}
                step={2}
                value={config.marginPt}
                onChange={(e) => update('marginPt', Number(e.target.value))}
                className="w-full accent-red-600 mt-1 cursor-pointer"
              />
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.skipFirstPage}
                onChange={(e) => update('skipFirstPage', e.target.checked)}
                className="rounded accent-red-600 w-3.5 h-3.5"
              />
              <span>Skip cover page (start stamping on Page 2)</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.showDividerRule}
                onChange={(e) => update('showDividerRule', e.target.checked)}
                className="rounded accent-red-600 w-3.5 h-3.5"
              />
              <span>Add hairline divider rule under header / above footer</span>
            </label>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums pt-1 border-t border-stone-100 dark:border-slate-800">
            Live preview enabled · Stamping {activePageCount} of {totalPages}{' '}
            {totalPages === 1 ? 'page' : 'pages'} on export
          </p>
        </div>
      )}
    </div>
  );
}
