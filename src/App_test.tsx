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

import {App} from './App';

describe('App root component', () => {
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

  it('renders the application header, workflow step sections, and license disclaimer', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('L-Banner Ads Editor');
    expect(markup).toContain('Workflow Guide / 仕様');
    expect(markup).toContain('Template &amp; Typography Layout');
    expect(markup).toContain('Creative Variations &amp; AI Copywriting');
    expect(markup).toContain('Export PNG Overlays &amp; Composite MP4 Videos');
    expect(markup).toContain('Licensed under Apache License 2.0');
  });

  it('opens the bilingual workflow guide modal with ARIA attributes and dismisses it on Escape', () => {
    act(() => {
      root.render(<App />);
    });

    const guideButton = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent?.includes('Workflow Guide / 仕様'),
    );
    expect(guideButton).toBeDefined();

    act(() => {
      guideButton!.click();
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.querySelector('[aria-label="Close"]')).not.toBeNull();
    const langButtons = Array.from(
      dialog!.querySelectorAll('.docs-lang-btn'),
    ).map((btn) => ({
      text: btn.textContent,
      pressed: btn.getAttribute('aria-pressed'),
    }));
    expect(langButtons).toEqual([
      {text: '日本語', pressed: 'true'},
      {text: 'EN', pressed: 'false'},
    ]);
    expect(dialog?.textContent).toContain('上＋左 逆L字 (Top & Left)');
    expect(dialog?.textContent).toContain('1500×880 px (X=420, Y=200)');

    const enButton =
      dialog!.querySelectorAll<HTMLButtonElement>('.docs-lang-btn')[1];
    act(() => {
      enButton.click();
    });

    expect(dialog?.textContent).toContain('Top & Left L-Shape (逆L字)');
    expect(dialog?.textContent).toContain('1500×880 px (X=420, Y=200)');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
    });

    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});
