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

import {renderToStaticMarkup} from 'react-dom/server';

import {AspectConverter, AspectConverterPage} from './AspectConverter';

describe('AspectConverter component', () => {
  it('offers every output size and accepts several videos at once', () => {
    const markup = renderToStaticMarkup(<AspectConverter />);

    expect(markup).toContain('16:9 Landscape');
    expect(markup).toContain('1:1 Square');
    expect(markup).toContain('4:5 Portrait');
    expect(markup).toContain('9:16 Vertical');
    expect(markup).toMatch(/<input[^>]*id="converter-file-input"[^>]*multiple/);
  });

  it('keeps the convert button disabled until videos are chosen', () => {
    const markup = renderToStaticMarkup(<AspectConverter />);

    expect(markup).toMatch(/<button[^>]*id="converter-start"[^>]*disabled/);
  });

  it('links the full page back to the L-Banner editor', () => {
    const markup = renderToStaticMarkup(<AspectConverterPage />);

    expect(markup).toContain('Aspect Ratio Converter');
    expect(markup).toContain('href="#/"');
  });
});
