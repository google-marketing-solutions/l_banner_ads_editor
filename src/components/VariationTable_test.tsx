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

import 'jasmine';

import {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {renderToStaticMarkup} from 'react-dom/server';

import type {AdVariation, StateUpdater} from '../types';
import {DEFAULT_TEMPLATES} from '../utils/canvas';
import {
  GEMINI_MODELS,
  MAX_GEMINI_VARIATIONS,
  VariationTable,
} from './VariationTable';

const SAMPLE_VARIATIONS: readonly AdVariation[] = [
  {
    id: 'var-1',
    name: 'Spring_Campaign_A',
    texts: {
      'box-left': '春の新生活応援',
      'box-bottom-main': '年会費永年無料',
      'box-bottom-cta': '今すぐ申し込む',
    },
    fontSizes: {
      'box-left': 64,
      'box-bottom-main': 56,
      'box-bottom-cta': 44,
    },
  },
];

describe('Gemini model configurations', () => {
  it('defines the expected Gemini 3+ model options and batch limit', () => {
    expect(GEMINI_MODELS).toEqual([
      {id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (推奨・高速)'},
      {id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview'},
    ]);
    expect(MAX_GEMINI_VARIATIONS).toBe(20);
  });
});

describe('VariationTable component', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('renders the variation rows and CSV import/export buttons', () => {
    const markup = renderToStaticMarkup(
      <VariationTable
        template={DEFAULT_TEMPLATES[0]}
        variations={[...SAMPLE_VARIATIONS]}
        onUpdateVariations={jasmine.createSpy<StateUpdater<AdVariation[]>>(
          'onUpdateVariations',
        )}
        selectedVariationId="var-1"
        onSelectVariation={jasmine.createSpy<(id: string) => void>(
          'onSelectVariation',
        )}
        customFonts={[]}
      />,
    );

    expect(markup).toContain('Spring_Campaign_A');
    expect(markup).toContain('Export CSV');
  });

  it('renders the Gemini 3+ model options and batch variation limit when opening the AI Copywriter panel', () => {
    act(() => {
      root.render(
        <VariationTable
          template={DEFAULT_TEMPLATES[0]}
          variations={[...SAMPLE_VARIATIONS]}
          onUpdateVariations={jasmine.createSpy<StateUpdater<AdVariation[]>>(
            'onUpdateVariations',
          )}
          selectedVariationId="var-1"
          onSelectVariation={jasmine.createSpy<(id: string) => void>(
            'onSelectVariation',
          )}
          customFonts={[]}
        />,
      );
    });

    const toggleButton = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent?.includes('AI Copywriter (Gemini 3+)'),
    );
    expect(toggleButton).toBeDefined();

    act(() => {
      toggleButton!.click();
    });

    const optionLabels = Array.from(
      container.querySelectorAll<HTMLOptionElement>(
        '.premium-ai-panel select option',
      ),
    ).map((opt) => ({id: opt.value, label: opt.textContent}));
    expect(optionLabels).toEqual([
      {id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (推奨・高速)'},
      {id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview'},
    ]);
    expect(container.textContent).toContain('Number of Variations (1-20)');
    const countInput = container.querySelector<HTMLInputElement>(
      '.premium-ai-panel input[type="number"]',
    );
    expect(countInput?.max).toBe('20');
  });
});
