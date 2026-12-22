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
 * Root application shell for L-Banner Ads Editor coordinating Step 1
 * (Template Editor), Step 2 (Variation Matrix), and Step 3 (PNG/MP4 Export).
 */

import './App.css';

import JSZip from 'jszip';
import {BookOpen, Info, Layers, X} from 'lucide-react';
import * as React from 'react';
import {useEffect, useState} from 'react';

import {TemplateEditor} from './components/TemplateEditor';
import {VariationTable} from './components/VariationTable';
import {VideoExporter} from './components/VideoExporter';
import type {AdVariation, GlobalStyleState, TemplateConfig} from './types';
import {DEFAULT_TEMPLATES, drawAdFrame, preloadLogoImage} from './utils/canvas';
import {
  AVAILABLE_FONTS,
  type FontOption,
  loadGoogleFont,
  warmUpFontGlyphs,
} from './utils/fonts';

/** Converts an HTMLCanvasElement into a PNG Blob using native fetch decoding. */
async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const dataUrl = canvas.toDataURL('image/png');
  const response = await fetch(dataUrl);
  return await response.blob();
}

/** Collects non-empty font names referenced across a template and variation. */
function collectReferencedFonts(
  template: TemplateConfig,
  variation: AdVariation,
): string[] {
  const fonts = new Set<string>();
  for (const box of template.textBoxes) {
    const fontName =
      variation.fontFamilies?.[box.id] ??
      box.defaultFontFamily ??
      'Noto Sans JP';
    if (fontName !== '') {
      fonts.add(fontName);
    }
  }
  return Array.from(fonts);
}

/** Renders the main L-Banner Ads Editor single-page application. */
export function App(): React.ReactElement {
  const [templateMap, setTemplateMap] = useState<
    Record<string, TemplateConfig>
  >(() => {
    const map: Record<string, TemplateConfig> = {};
    for (const preset of DEFAULT_TEMPLATES) {
      map[preset.id] = {
        ...preset,
        textBoxes: preset.textBoxes.map((b) => ({...b})),
        logo: preset.logo != null ? {...preset.logo} : undefined,
        extraLogos: preset.extraLogos != null ? [...preset.extraLogos] : [],
      };
    }
    return map;
  });

  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    DEFAULT_TEMPLATES[0].id,
  );

  const [globalStyle, setGlobalStyle] = useState<GlobalStyleState>(() => ({
    backgroundColor: DEFAULT_TEMPLATES[0].backgroundColor,
    lWidth: DEFAULT_TEMPLATES[0].lWidth,
    lHeight: DEFAULT_TEMPLATES[0].lHeight,
    logoUrl: DEFAULT_TEMPLATES[0].logo?.url,
    extraLogos:
      DEFAULT_TEMPLATES[0].extraLogos != null
        ? DEFAULT_TEMPLATES[0].extraLogos.map((e) => ({...e}))
        : [],
  }));

  const currentBaseTemplate =
    templateMap[activeTemplateId] ?? DEFAULT_TEMPLATES[0];

  const template: TemplateConfig = {
    ...currentBaseTemplate,
    backgroundColor: globalStyle.backgroundColor,
    lWidth: globalStyle.lWidth,
    lHeight: globalStyle.lHeight,
    logo:
      currentBaseTemplate.logo != null
        ? {
            ...currentBaseTemplate.logo,
            url: globalStyle.logoUrl ?? currentBaseTemplate.logo.url,
          }
        : globalStyle.logoUrl != null && globalStyle.logoUrl !== ''
          ? {
              url: globalStyle.logoUrl,
              x: 40,
              y: 860,
              width: 340,
              height: 180,
            }
          : undefined,
    extraLogos: globalStyle.extraLogos,
  };

  const handleUpdateTemplate: React.Dispatch<
    React.SetStateAction<TemplateConfig>
  > = (updater) => {
    const nextTemplate =
      typeof updater === 'function' ? updater(template) : updater;

    if (nextTemplate.id !== activeTemplateId) {
      const targetTemplate = templateMap[nextTemplate.id] ?? nextTemplate;
      const customUploadedLogo =
        globalStyle.logoUrl != null && globalStyle.logoUrl.startsWith('blob:')
          ? globalStyle.logoUrl
          : undefined;
      setActiveTemplateId(nextTemplate.id);
      setGlobalStyle({
        backgroundColor: targetTemplate.backgroundColor,
        lWidth: targetTemplate.lWidth,
        lHeight: targetTemplate.lHeight,
        logoUrl: customUploadedLogo ?? targetTemplate.logo?.url,
        extraLogos:
          targetTemplate.extraLogos != null
            ? targetTemplate.extraLogos.map((e) => ({...e}))
            : [],
      });
      return;
    }

    setTemplateMap((prev) => ({
      ...prev,
      [activeTemplateId]: nextTemplate,
    }));

    setGlobalStyle({
      backgroundColor: nextTemplate.backgroundColor,
      lWidth: nextTemplate.lWidth,
      lHeight: nextTemplate.lHeight,
      logoUrl: nextTemplate.logo?.url,
      extraLogos: nextTemplate.extraLogos ?? [],
    });
  };

  const [customFonts, setCustomFonts] = useState<FontOption[]>([]);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [appNotice, setAppNotice] = useState<string | null>(null);
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);
  const [docsLang, setDocsLang] = useState<'ja' | 'en'>('ja');

  useEffect(() => {
    void Promise.all(
      AVAILABLE_FONTS.filter((f) => f.isGoogle).map((f) =>
        loadGoogleFont(f.value),
      ),
    );
  }, []);

  useEffect(() => {
    if (!isDocsOpen) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDocsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDocsOpen]);

  const [variations, setVariations] = useState<AdVariation[]>(() => [
    {
      id: 'var-1',
      name: 'Pattern_A_ポイント還元',
      texts: {
        'box-top-main': '毎日の決済が、もっとお得に。',
        'box-top-sub': '新規ご入会＆ご利用で 最大10,000ptプレゼント！',
        'box-top-cta': 'カザネカード で検索 ▶',
        'box-left-badge': '＼ Web限定キャンペーン ／',
        'box-left': '年会費永年無料\n最短五分で発行',
        'box-footnote': '※進呈条件あり・2026年12月31日まで',
        'box-bottom-main': '新規ご入会で 最大10,000pt還元！',
        'box-bottom-sub':
          '入会費・年会費ずっと無料 ｜ ※特典進呈には条件あり（〜12/31）',
        'box-bottom-cta': '今すぐ無料で申込 ▶',
        'box-right-badge': '初回限定・送料無料',
        'box-right': '今だけ特別価格\n毎日を豊かに',
        'box-bottom-left': '初回限定 50%OFF ＋ 特典ポイント進呈！',
      },
      fontSizes: {
        'box-top-main': 52,
        'box-top-sub': 30,
        'box-top-cta': 32,
        'box-left-badge': 24,
        'box-left': 42,
        'box-footnote': 16,
        'box-bottom-main': 48,
        'box-bottom-sub': 23,
        'box-bottom-cta': 32,
        'box-right-badge': 25,
        'box-right': 46,
        'box-bottom-left': 48,
      },
      fontFamilies: {
        'box-top-main': 'Noto Sans JP',
        'box-top-sub': 'Noto Sans JP',
        'box-top-cta': 'Noto Sans JP',
        'box-left-badge': 'Noto Sans JP',
        'box-left': 'Noto Serif JP',
        'box-footnote': 'BIZ UDPGothic',
        'box-bottom-main': 'Noto Sans JP',
        'box-bottom-sub': 'BIZ UDPGothic',
        'box-bottom-cta': 'Noto Sans JP',
        'box-right-badge': 'Noto Sans JP',
        'box-right': 'Noto Serif JP',
        'box-bottom-left': 'Noto Sans JP',
      },
    },
    {
      id: 'var-2',
      name: 'Pattern_B_即時発行・無料',
      texts: {
        'box-top-main': 'スマホで完結、最短5分で即時発行。',
        'box-top-sub': '年会費ずっと無料・対象店舗でポイント最大7%還元！',
        'box-top-cta': 'カザネカード 公式 ▶',
        'box-left-badge': '最短5分・即時発行',
        'box-left': 'スマホですぐ使え\nポイント高還元',
        'box-footnote': '※即時発行はWeb申込限定・審査あり',
        'box-bottom-main': '最短5分で即時発行・ポイント最大7%！',
        'box-bottom-sub':
          'スマホタッチ決済対応・年会費永年無料 ｜ ※対象店舗条件あり',
        'box-bottom-cta': 'Web申込はこちら ▶',
        'box-right-badge': 'Web申込限定特典',
        'box-right': '最短五分で完了\n今すぐお得体験',
        'box-bottom-left': 'Web申込限定 最大7%ポイント還元！',
      },
      fontSizes: {
        'box-top-main': 50,
        'box-top-sub': 30,
        'box-top-cta': 32,
        'box-left-badge': 24,
        'box-left': 42,
        'box-footnote': 16,
        'box-bottom-main': 46,
        'box-bottom-sub': 23,
        'box-bottom-cta': 32,
        'box-right-badge': 25,
        'box-right': 46,
        'box-bottom-left': 48,
      },
      fontFamilies: {
        'box-top-main': 'M PLUS Rounded 1c',
        'box-top-sub': 'Noto Sans JP',
        'box-top-cta': 'Noto Sans JP',
        'box-left-badge': 'Noto Sans JP',
        'box-left': 'M PLUS Rounded 1c',
        'box-footnote': 'BIZ UDPGothic',
        'box-bottom-main': 'M PLUS Rounded 1c',
        'box-bottom-sub': 'BIZ UDPGothic',
        'box-bottom-cta': 'Noto Sans JP',
        'box-right-badge': 'Noto Sans JP',
        'box-right': 'M PLUS Rounded 1c',
        'box-bottom-left': 'M PLUS Rounded 1c',
      },
    },
    {
      id: 'var-3',
      name: 'Pattern_C_期間限定特典',
      texts: {
        'box-top-main': '今だけの特別オファー、お見逃しなく。',
        'box-top-sub': '期間限定エントリーで ボーナス5,000pt追加進呈！',
        'box-top-cta': 'キャンペーン詳細 ▶',
        'box-left-badge': '12月31日まで限定',
        'box-left': '今だけの特典で\n賢く始めよう',
        'box-footnote': '※期間内エントリー必須・詳細は公式サイトへ',
        'box-bottom-main': '12/31まで！ボーナス5,000pt追加進呈',
        'box-bottom-sub':
          '今すぐエントリー＆初回利用で対象 ｜ ※期間限定キャンペーン',
        'box-bottom-cta': '詳細をチェック ▶',
        'box-right-badge': '12/31まで期間限定',
        'box-right': '今だけ限定特典\nお見逃しなく',
        'box-bottom-left': '期間限定 ボーナス5,000pt追加進呈！',
      },
      fontSizes: {
        'box-top-main': 50,
        'box-top-sub': 30,
        'box-top-cta': 32,
        'box-left-badge': 24,
        'box-left': 42,
        'box-footnote': 16,
        'box-bottom-main': 46,
        'box-bottom-sub': 23,
        'box-bottom-cta': 32,
        'box-right-badge': 24,
        'box-right': 46,
        'box-bottom-left': 48,
      },
      fontFamilies: {
        'box-top-main': 'Noto Serif JP',
        'box-top-sub': 'Noto Sans JP',
        'box-top-cta': 'Noto Sans JP',
        'box-left-badge': 'Noto Sans JP',
        'box-left': 'Noto Serif JP',
        'box-footnote': 'BIZ UDPGothic',
        'box-bottom-main': 'Noto Sans JP',
        'box-bottom-sub': 'BIZ UDPGothic',
        'box-bottom-cta': 'Noto Sans JP',
        'box-right-badge': 'Noto Sans JP',
        'box-right': 'Noto Serif JP',
        'box-bottom-left': 'Noto Sans JP',
      },
    },
  ]);

  const [selectedVariationId, setSelectedVariationId] =
    useState<string>('var-1');

  const selectedVariation =
    variations.find((v) => v.id === selectedVariationId) ?? variations[0];

  const handleUpdateSelectedVariation = (updated: AdVariation): void => {
    setVariations((prev) =>
      prev.map((v) => (v.id === updated.id ? updated : v)),
    );
  };

  const handleAddCustomFont = (newFont: FontOption): void => {
    setCustomFonts((prev) => [...prev, newFont]);
  };

  const handleExportAllPngZip = async (): Promise<void> => {
    if (isExportingPng) {
      return;
    }
    setIsExportingPng(true);
    setAppNotice(null);

    try {
      const zip = new JSZip();
      const offscreenCanvas = document.createElement('canvas');
      offscreenCanvas.width = 1920;
      offscreenCanvas.height = 1080;

      const logoUrls: string[] = [];
      if (template.logo?.url != null && template.logo.url !== '') {
        logoUrls.push(template.logo.url);
      }
      if (template.extraLogos != null) {
        for (const extra of template.extraLogos) {
          if (extra.url !== '') {
            logoUrls.push(extra.url);
          }
        }
      }
      await Promise.all(logoUrls.map((url) => preloadLogoImage(url)));

      for (let i = 0; i < variations.length; i++) {
        const v = variations[i];
        const fonts = collectReferencedFonts(template, v);
        const allChars = Object.values(v.texts).join('');
        await Promise.all(
          fonts.map(async (f) => {
            await loadGoogleFont(f, allChars);
            await warmUpFontGlyphs(f, allChars);
          }),
        );

        drawAdFrame(offscreenCanvas, template, v, {isPreview: false});
        const pngBlob = await canvasToPngBlob(offscreenCanvas);
        const safeName = v.name.replace(/[^a-zA-Z0-9_\u3000-\u9FFF-]/g, '_');
        zip.file(`${safeName || `variation_${i + 1}`}.png`, pngBlob);
      }

      const zipBlob = await zip.generateAsync({type: 'blob'});
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `l_banner_png_overlays_${variations.length}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setAppNotice(
        `Successfully exported ${variations.length} transparent PNG overlay(s) as ZIP.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to export PNG ZIP.';
      setAppNotice(`Export error: ${msg}`);
    } finally {
      setIsExportingPng(false);
    }
  };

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
              L-Banner Ads Editor
              <span className="version-badge">v1.0 • Stateless Client SPA</span>
            </h1>
            <p className="header-desc">
              1920×1080 L-Shape Video Overlay & Batch Creative Variation Studio
            </p>
          </div>
        </div>
        <div className="header-right">
          <a href="#/convert" className="header-link">
            Aspect Ratio Converter
          </a>
          <button
            type="button"
            onClick={() => {
              setIsDocsOpen(true);
            }}
            className="header-link docs-trigger-btn">
            <BookOpen size={14} />
            <span>Workflow Guide / 仕様</span>
          </button>
        </div>
      </header>

      {isDocsOpen && (
        <div
          className="docs-modal-backdrop"
          onClick={() => {
            setIsDocsOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="L-Banner Ads Editor Documentation">
          <div
            className="docs-modal-card premium-card"
            onClick={(e) => {
              e.stopPropagation();
            }}>
            <div className="docs-modal-header">
              <div className="flex items-center gap-2">
                <BookOpen size={18} className="text-rose-500" />
                <h2 className="docs-modal-title">
                  {docsLang === 'ja'
                    ? 'L-Banner Ads Editor クイックガイド & 仕様'
                    : 'L-Banner Ads Editor Quick Guide & Specs'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <div className="docs-lang-toggle">
                  <button
                    type="button"
                    aria-pressed={docsLang === 'ja'}
                    className={`docs-lang-btn ${docsLang === 'ja' ? 'active' : ''}`}
                    onClick={() => {
                      setDocsLang('ja');
                    }}>
                    日本語
                  </button>
                  <button
                    type="button"
                    aria-pressed={docsLang === 'en'}
                    className={`docs-lang-btn ${docsLang === 'en' ? 'active' : ''}`}
                    onClick={() => {
                      setDocsLang('en');
                    }}>
                    EN
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsDocsOpen(false);
                  }}
                  className="docs-close-btn"
                  title="Close"
                  aria-label="Close">
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="docs-modal-body">
              {docsLang === 'ja' ? (
                <>
                  <div className="docs-section">
                    <h3>1. 3ステップ制作ワークフロー</h3>
                    <ol className="docs-list">
                      <li>
                        <strong>Step 1 (テンプレート＆文字配置):</strong>{' '}
                        上＋左（逆L字・CTV推奨）、左＋下、または右＋下の3種類のL字レイアウト、帯サイズ、背景カラー（プリセット対応）、ブランドロゴ、テキスト枠（横書き・縦書き）を1920×1080キャンバス上でドラッグ＆リサイズ設定します。
                      </li>
                      <li>
                        <strong>Step 2 (バリエーション管理・AI生成):</strong>{' '}
                        スプレッドシート形式で複数パターンの訴求コピーや文字サイズを一括編集します。UTF-8
                        BOM付きCSVの入出力や、Gemini 3+
                        APIキー（ブラウザ内保存）によるコピー自動生成に対応しています。
                      </li>
                      <li>
                        <strong>
                          Step 3 (透過PNG / WebCodecs MP4書き出し):
                        </strong>{' '}
                        透過切り抜きPNGオーバーレイのZIP一括出力、またはマスター動画を合成したH.264/AAC
                        MP4動画のハードウェア高速書き出しを行います。
                      </li>
                    </ol>
                  </div>
                  <div className="docs-section">
                    <h3>2. 標準L字レイアウト座標仕様（1920×1080 FHD）</h3>
                    <div className="docs-grid">
                      <div className="docs-spec-box">
                        <strong>上＋左 逆L字 (Top &amp; Left)</strong>
                        <span>動画切り抜き枠: 1500×880 px (X=420, Y=200)</span>
                        <span>左帯幅: 420px / 上帯高さ: 200px</span>
                      </div>
                      <div className="docs-spec-box">
                        <strong>左＋下 L字 (Left &amp; Bottom)</strong>
                        <span>動画切り抜き枠: 1500×840 px (X=420, Y=0)</span>
                        <span>左帯幅: 420px / 下帯高さ: 240px</span>
                      </div>
                      <div className="docs-spec-box">
                        <strong>右＋下 L字 (Right &amp; Bottom)</strong>
                        <span>動画切り抜き枠: 1500×840 px (X=0, Y=0)</span>
                        <span>右帯幅: 420px / 下帯高さ: 240px</span>
                      </div>
                    </div>
                  </div>
                  <div className="docs-section">
                    <h3>3. 日本語縦書き組版＆CSV仕様</h3>
                    <ul className="docs-list">
                      <li>
                        <strong>縦書き自動補正:</strong> 長音符・括弧類（
                        <code>ー〜（）「」『』【】</code>
                        等）の90度回転、句読点・小書き仮名の位置補正、および最小14pxまでの自動フォント縮小（Auto-Fit）を備えています。
                      </li>
                      <li>
                        <strong>CSVカラム構成:</strong>{' '}
                        <code>Variation Name</code>（または{' '}
                        <code>バリエーション名</code>）および各テキスト枠の{' '}
                        <code>[Box Name]</code>,{' '}
                        <code>[Box Name] [Font Size]</code>,{' '}
                        <code>[Box Name] [Font]</code> 列に対応しています。
                      </li>
                    </ul>
                  </div>
                </>
              ) : (
                <>
                  <div className="docs-section">
                    <h3>1. 3-Step Production Workflow</h3>
                    <ol className="docs-list">
                      <li>
                        <strong>Step 1 (Template &amp; Layout):</strong> Choose
                        Top+Left (逆L字), Left+Bottom, or Right+Bottom L-shape,
                        customize bar dimensions, pick brand theme colors,
                        upload logos, and drag or resize text boxes on the
                        1920×1080 canvas.
                      </li>
                      <li>
                        <strong>Step 2 (Batch Variations &amp; AI):</strong>{' '}
                        Edit variations in a spreadsheet view, import/export
                        UTF-8 BOM CSV files for Excel/Sheets, or generate
                        Japanese ad copy with your own Gemini 3+ API key.
                      </li>
                      <li>
                        <strong>
                          Step 3 (PNG &amp; WebCodecs MP4 Export):
                        </strong>{' '}
                        Export transparent PNG overlays as a ZIP archive or
                        render hardware-accelerated 1920×1080 H.264/AAC MP4
                        composite videos in the browser.
                      </li>
                    </ol>
                  </div>
                  <div className="docs-section">
                    <h3>2. Default Layout Presets (1920×1080 FHD)</h3>
                    <div className="docs-grid">
                      <div className="docs-spec-box">
                        <strong>Top &amp; Left L-Shape (逆L字)</strong>
                        <span>Video Cutout: 1500×880 px (X=420, Y=200)</span>
                        <span>Left Bar: 420px / Top Bar: 200px</span>
                      </div>
                      <div className="docs-spec-box">
                        <strong>Left &amp; Bottom L-Shape</strong>
                        <span>Video Cutout: 1500×840 px (X=420, Y=0)</span>
                        <span>Left Bar: 420px / Bottom Bar: 240px</span>
                      </div>
                      <div className="docs-spec-box">
                        <strong>Right &amp; Bottom L-Shape</strong>
                        <span>Video Cutout: 1500×840 px (X=0, Y=0)</span>
                        <span>Right Bar: 420px / Bottom Bar: 240px</span>
                      </div>
                    </div>
                  </div>
                  <div className="docs-section">
                    <h3>3. Japanese Typography &amp; CSV Schema</h3>
                    <ul className="docs-list">
                      <li>
                        <strong>Vertical Typesetting (Tategaki):</strong>{' '}
                        Automatically rotates macrons and brackets (
                        <code>ー〜（）「」『』【】</code>), offsets punctuation
                        and small kana, and auto-shrinks font sizes down to
                        14px.
                      </li>
                      <li>
                        <strong>CSV Columns:</strong>{' '}
                        <code>Variation Name</code> followed by{' '}
                        <code>[Box Name]</code>,{' '}
                        <code>[Box Name] [Font Size]</code>, and{' '}
                        <code>[Box Name] [Font]</code> for each text box.
                      </li>
                    </ul>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="app-main">
        {appNotice != null && (
          <div className="premium-card px-4 py-2.5 rounded-lg text-xs text-gray-200 flex items-center justify-between">
            <span>{appNotice}</span>
            <button
              type="button"
              onClick={() => {
                setAppNotice(null);
              }}
              className="btn btn-outline px-2 py-0.5 text-[10px]">
              Dismiss
            </button>
          </div>
        )}

        {/* Step 1: L-Banner Template & Layout Editor */}
        <section className="section-container">
          <div className="section-header">
            <h2 className="section-title">
              <span className="step-badge">1</span>
              Template & Typography Layout (L字テンプレート・文字配置設定)
            </h2>
          </div>
          <TemplateEditor
            template={template}
            onUpdateTemplate={handleUpdateTemplate}
            onUpdateGlobalStyle={setGlobalStyle}
            selectedVariation={selectedVariation}
            onUpdateVariation={handleUpdateSelectedVariation}
            customFonts={customFonts}
            onAddCustomFont={handleAddCustomFont}
          />
        </section>

        {/* Step 2: Batch Variation Spreadsheet & Gemini 3+ Copy Generation */}
        <section className="section-container">
          <div className="section-header">
            <h2 className="section-title">
              <span className="step-badge">2</span>
              Creative Variations & AI Copywriting
              (バリエーション一括編集・AI生成)
            </h2>
          </div>
          <VariationTable
            template={template}
            variations={variations}
            onUpdateVariations={setVariations}
            selectedVariationId={selectedVariation.id}
            onSelectVariation={setSelectedVariationId}
            customFonts={customFonts}
          />
        </section>

        {/* Step 3: Transparent PNG & WebCodecs MP4 Video Export */}
        <section className="section-container">
          <div className="section-header">
            <h2 className="section-title">
              <span className="step-badge">3</span>
              Export PNG Overlays & Composite MP4 Videos (書き出し・動画合成)
            </h2>
          </div>
          <VideoExporter
            template={template}
            variations={variations}
            selectedVariation={selectedVariation}
            onExportPngZip={handleExportAllPngZip}
            isExportingPng={isExportingPng}
          />
        </section>

        {/* Workflow Guide */}
        <section id="workflow-guide" className="premium-card instruction-card">
          <Info size={20} className="instruction-icon" />
          <div className="instruction-content">
            <h3 className="instruction-title">
              Quick Workflow & Self-Hosting Guide (使い方ガイド)
            </h3>
            <ol className="instruction-list">
              <li>
                <strong>Step 1 (Design Layout)</strong>: Choose Top+Left
                (逆L字), Left+Bottom, or Right+Bottom L-shape, adjust bar
                dimensions, upload brand logos or badges, and drag or resize
                elements directly on the 1920×1080 canvas.
              </li>
              <li>
                <strong>Step 2 (Batch Variations)</strong>: Add rows manually,
                import/export UTF-8 CSV files, or optionally generate Japanese
                ad copy variations using your own Gemini 3+ API key.
              </li>
              <li>
                <strong>Step 3 (Export Assets)</strong>: Download transparent
                cutout PNG overlays as a ZIP archive, or upload a base video to
                render hardware-accelerated H.264/AAC MP4 composite videos.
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
}
