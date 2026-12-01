/**
 * @license
 * Copyright 2026 Google LLC.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Aspect ratio converter: fits any video into the chosen output sizes by
 * adding bands (帯) where the shapes differ, and saves the results as MP4.
 */

import {CheckCircle, Download, Info, Layers, Loader2} from 'lucide-react';
import * as React from 'react';
import {useEffect, useRef, useState} from 'react';

import type {OutputFormat} from '../utils/aspect';
import {drawBandedFrame, OUTPUT_FORMATS} from '../utils/aspect';
import {exportVideo} from '../utils/video_export';

/** Output sizes ticked when the page opens. */
const DEFAULT_FORMAT_IDS: readonly string[] = ['1x1', '9x16'];

/** Band color when the page opens. */
const DEFAULT_BAND_COLOR = '#000000';

/** One-click band colors shown next to the color picker. */
const BAND_COLOR_PRESETS: ReadonlyArray<{label: string; value: string}> = [
  {label: 'Black (黒)', value: '#000000'},
  {label: 'White (白)', value: '#ffffff'},
];

/** File names listed under the file picker before the rest is summarized. */
const MAX_LISTED_FILES = 5;

/** Progress of the conversion that is running. */
interface Progress {
  readonly label: string;
  readonly percent: number;
}

/** Replaces characters that are unsafe in a download file name. */
function toSafeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_\u3000-\u9FFF-]/g, '_');
}

/** Builds the download name, for example `summer_sale_9x16.mp4`. */
function outputFileName(file: File, format: OutputFormat): string {
  const baseName = toSafeFileName(file.name.replace(/\.[^.]+$/, ''));
  return `${baseName || 'video'}_${format.id}.mp4`;
}

/** Saves a blob to the browser's download folder under `fileName`. */
function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Sums up a finished batch in one message for the user. */
function describeResult(
  savedCount: number,
  outputCount: number,
  silentCount: number,
  failures: readonly string[],
): string {
  const parts = [`Saved ${savedCount} of ${outputCount} file(s).`];
  if (silentCount > 0) {
    parts.push(
      `${silentCount} without sound: the source has none, or this browser cannot encode it.`,
    );
  }
  if (failures.length > 0) {
    parts.push(`Failed: ${failures.join('; ')}`);
  }
  return parts.join(' ');
}

/** Renders the converter: video picker, output sizes, band color, preview. */
export const AspectConverter: React.FC = (): React.ReactElement => {
  const [files, setFiles] = useState<readonly File[]>([]);
  const [formatIds, setFormatIds] =
    useState<readonly string[]>(DEFAULT_FORMAT_IDS);
  const [bandColor, setBandColor] = useState(DEFAULT_BAND_COLOR);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isConverting = progress != null;
  const formats = OUTPUT_FORMATS.filter((format) =>
    formatIds.includes(format.id),
  );
  const outputCount = files.length * formats.length;

  // The preview shows the first chosen video.
  useEffect(() => {
    const url = files.length > 0 ? URL.createObjectURL(files[0]) : null;
    setPreviewUrl(url);
    return () => {
      if (url != null) {
        URL.revokeObjectURL(url);
      }
    };
  }, [files]);

  // Stops a running conversion when the page is left.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleFilesChosen = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const chosen = Array.from(e.target.files ?? []);
    const videos = chosen.filter((file) => file.type.startsWith('video/'));
    setFiles(videos);
    setSummary(
      videos.length < chosen.length
        ? `Skipped ${chosen.length - videos.length} file(s) that are not videos.`
        : null,
    );
  };

  const toggleFormat = (id: string): void => {
    setFormatIds((current) =>
      current.includes(id)
        ? current.filter((other) => other !== id)
        : [...current, id],
    );
  };

  const handleConvert = async (): Promise<void> => {
    if (isConverting || outputCount === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setSummary(null);
    setProgress({label: 'Starting…', percent: 0});

    // One job per output file: every chosen video in every ticked size.
    const jobs = files.flatMap((file) =>
      formats.map((format) => ({file, format})),
    );
    let savedCount = 0;
    let silentCount = 0;
    const failures: string[] = [];
    try {
      for (const [index, {file, format}] of jobs.entries()) {
        const label = `${index + 1}/${jobs.length}: ${file.name} → ${format.label}`;
        setProgress({label, percent: 0});

        const sourceUrl = URL.createObjectURL(file);
        try {
          const result = await exportVideo({
            sourceUrl,
            width: format.width,
            height: format.height,
            includeAudio,
            drawFrame: (ctx, video) => {
              drawBandedFrame(ctx, video, format, bandColor);
            },
            onProgress: (fraction) => {
              setProgress({label, percent: Math.round(fraction * 100)});
            },
            signal: controller.signal,
          });

          // Saved right away, so finished videos do not pile up in memory.
          downloadBlob(result.blob, outputFileName(file, format));
          savedCount++;
          if (includeAudio && !result.hasAudio) {
            silentCount++;
          }
        } catch (err) {
          // Cancelling stops the batch; any other error skips this output.
          if (controller.signal.aborted) throw err;
          if (!(err instanceof Error)) throw err;
          const reason = err.message;
          failures.push(`${file.name} → ${format.label} (${reason})`);
        } finally {
          URL.revokeObjectURL(sourceUrl);
        }
      }
      setSummary(
        describeResult(savedCount, jobs.length, silentCount, failures),
      );
    } catch (err) {
      // Only cancelling ends the batch here. Anything else is unexpected.
      if (!controller.signal.aborted) throw err;
      setSummary(`Cancelled. Saved ${savedCount} of ${jobs.length} file(s).`);
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
  };

  let previewHint: string | null = null;
  if (previewUrl == null) {
    previewHint = 'Choose a video to see how each output size will look.';
  } else if (isConverting) {
    previewHint = 'The preview is paused while videos are being converted.';
  } else if (formats.length === 0) {
    previewHint = 'Tick at least one output size.';
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 5 columns: what to convert, and how */}
      <div className="lg:col-span-5 premium-card rounded-xl converter-card">
        <fieldset className="converter-fields" disabled={isConverting}>
          <div className="converter-field">
            <label htmlFor="converter-file-input" className="converter-label">
              1. Videos (動画を選ぶ)
            </label>
            <input
              id="converter-file-input"
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              multiple
              onChange={handleFilesChosen}
              className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-rose-600 file:text-white hover:file:bg-rose-500 file:cursor-pointer"
            />
            {files.length > 0 && (
              <ul className="converter-file-list">
                {files.slice(0, MAX_LISTED_FILES).map((file, index) => (
                  <li key={`${index}-${file.name}`}>
                    <CheckCircle size={12} className="text-green-500" />
                    <span>{file.name}</span>
                  </li>
                ))}
                {files.length > MAX_LISTED_FILES && (
                  <li>… and {files.length - MAX_LISTED_FILES} more</li>
                )}
              </ul>
            )}
          </div>

          <div className="converter-field">
            <span className="converter-label">
              2. Output sizes (出力サイズ)
            </span>
            {OUTPUT_FORMATS.map((format) => (
              <label key={format.id} className="converter-option">
                <input
                  id={`converter-format-${format.id}`}
                  type="checkbox"
                  checked={formatIds.includes(format.id)}
                  onChange={() => {
                    toggleFormat(format.id);
                  }}
                  className="accent-rose-500 cursor-pointer"
                />
                <span>{format.label}</span>
                <span className="converter-option-size">
                  {format.width}×{format.height}
                </span>
              </label>
            ))}
          </div>

          <div className="converter-field">
            <label htmlFor="converter-band-color" className="converter-label">
              3. Band color (帯の色)
            </label>
            <div className="converter-color-row">
              <input
                id="converter-band-color"
                type="color"
                value={bandColor}
                onChange={(e) => {
                  setBandColor(e.target.value);
                }}
              />
              <span className="font-mono text-xs">
                {bandColor.toUpperCase()}
              </span>
              {BAND_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setBandColor(preset.value);
                  }}
                  className="btn btn-outline converter-preset">
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <label className="converter-option">
            <input
              id="converter-keep-sound"
              type="checkbox"
              checked={includeAudio}
              onChange={(e) => {
                setIncludeAudio(e.target.checked);
              }}
              className="accent-rose-500 cursor-pointer"
            />
            <span>Keep the original sound (音声を残す)</span>
          </label>
        </fieldset>

        <button
          id="converter-start"
          type="button"
          disabled={isConverting || outputCount === 0}
          onClick={() => {
            void handleConvert();
          }}
          className="btn btn-accent converter-button">
          {isConverting ? (
            <>
              <Loader2 size={15} className="animate-spin" /> Converting…
            </>
          ) : (
            <>
              <Download size={15} /> Convert and save {outputCount} file(s)
              (変換して保存)
            </>
          )}
        </button>

        {progress != null && (
          <div className="converter-progress">
            <div className="converter-progress-text">
              <span>{progress.label}</span>
              <span className="font-mono">{progress.percent}%</span>
            </div>
            <div className="converter-progress-track">
              <div
                className="converter-progress-bar"
                style={{width: `${progress.percent}%`}}
              />
            </div>
            <button
              id="converter-cancel"
              type="button"
              onClick={() => {
                abortRef.current?.abort();
              }}
              className="btn btn-outline converter-button">
              Cancel (中止)
            </button>
          </div>
        )}

        {summary != null && (
          <div id="converter-summary" className="converter-summary">
            {summary}
          </div>
        )}
      </div>

      {/* Right 7 columns: how each output size will look */}
      <div className="lg:col-span-7 premium-card rounded-xl converter-card">
        <h3 className="converter-heading">Preview (プレビュー)</h3>
        {previewHint != null ? (
          <p className="converter-hint">{previewHint}</p>
        ) : (
          <div className="converter-previews">
            {formats.map((format) => (
              <figure key={format.id} className="converter-preview">
                <div
                  className="converter-preview-frame"
                  style={{
                    aspectRatio: `${format.width} / ${format.height}`,
                    backgroundColor: bandColor,
                  }}>
                  <video
                    src={previewUrl ?? undefined}
                    muted
                    loop
                    autoPlay
                    playsInline
                  />
                </div>
                <figcaption>{format.label}</figcaption>
              </figure>
            ))}
          </div>
        )}
        <p className="converter-hint">
          The whole picture is kept and nothing is cropped. Bands are added only
          where the video and the output size have different shapes.
        </p>
      </div>
    </div>
  );
};

/** Renders the converter as a full page, shown at `#/convert`. */
export const AspectConverterPage: React.FC = (): React.ReactElement => {
  return (
    <div className="app-container">
      <div className="bg-grid-overlay" />

      <header className="app-header">
        <div className="header-left">
          <div className="header-logo-box">
            <Layers size={22} className="logo-icon" />
          </div>
          <div className="header-title-block">
            <h1 className="header-title">
              Aspect Ratio Converter
              <span className="version-badge">Stateless Client SPA</span>
            </h1>
            <p className="header-desc">
              Fit any video into another shape by adding bands
              (サイズ変換・帯追加)
            </p>
          </div>
        </div>
        <div className="header-right">
          <a href="#/" className="header-link">
            L-Banner Editor
          </a>
        </div>
      </header>

      <main className="app-main">
        <section className="section-container">
          <AspectConverter />
        </section>

        <section className="premium-card instruction-card">
          <Info size={20} className="instruction-icon" />
          <div className="instruction-content">
            <h3 className="instruction-title">How it works (使い方)</h3>
            <ol className="instruction-list">
              <li>
                <strong>Choose videos</strong>: one or many, of any shape. They
                stay on this computer and are never uploaded.
              </li>
              <li>
                <strong>Tick the output sizes</strong> and pick the band color.
                The preview shows the first video in each size.
              </li>
              <li>
                <strong>Convert</strong>: each MP4 is saved to the download
                folder as soon as it is finished. Keep this tab open until the
                last one is saved.
              </li>
            </ol>
          </div>
        </section>
      </main>

      <footer className="app-footer">
        <p>
          L-Banner Ads Editor • Licensed under Apache License 2.0 • 100%
          Client-Side Execution (Zero Backend Storage). Experimental software
          provided &quot;AS IS&quot; without warranties of any kind; please
          verify all generated creative outputs prior to campaign launch.
        </p>
      </footer>
    </div>
  );
};
