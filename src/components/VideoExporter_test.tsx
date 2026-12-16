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

import type {AdVariation, TemplateConfig} from '../types';
import {DEFAULT_TEMPLATES} from '../utils/canvas';
import {VideoExporter} from './VideoExporter';

const TEST_TEMPLATE: TemplateConfig = {
  ...DEFAULT_TEMPLATES[0],
  logo: undefined,
  extraLogos: [],
};

const SAMPLE_VARIATIONS: readonly AdVariation[] = [
  {
    id: 'var-1',
    name: 'Summer_Promo_1',
    texts: {
      'box-left': '期間限定特典',
      'box-bottom-main': 'ポイント最大10倍',
      'box-bottom-cta': '詳細を見る',
    },
    fontSizes: {
      'box-left': 64,
      'box-bottom-main': 56,
      'box-bottom-cta': 44,
    },
    fontFamilies: {
      'box-left': 'sans-serif',
      'box-bottom-main': 'sans-serif',
      'box-bottom-cta': 'sans-serif',
    },
  },
];

function uploadSampleVideoAndDisableAudio(container: HTMLElement) {
  const fileInput = container.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  const transfer = new DataTransfer();
  transfer.items.add(new File(['mp4-data'], 'promo.mp4', {type: 'video/mp4'}));
  fileInput.files = transfer.files;

  act(() => {
    fileInput.dispatchEvent(new Event('change', {bubbles: true}));
  });

  const audioToggle = container.querySelector(
    'input[type="checkbox"]',
  ) as HTMLInputElement;
  act(() => {
    audioToggle.click();
  });
}

describe('VideoExporter component', () => {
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

  it('renders the PNG overlay ZIP export and WebCodecs MP4 synthesis controls', () => {
    const markup = renderToStaticMarkup(
      <VideoExporter
        template={TEST_TEMPLATE}
        variations={SAMPLE_VARIATIONS}
        selectedVariation={SAMPLE_VARIATIONS[0]}
        onExportPngZip={jasmine
          .createSpy<() => Promise<void>>('onExportPngZip')
          .and.resolveTo(undefined)}
        isExportingPng={false}
      />,
    );

    expect(markup).toContain('Option A: Transparent Cutout PNGs (ZIP)');
    expect(markup).toContain(
      'Option B: Composite MP4 Video Export (WebCodecs)',
    );
    expect(markup).toContain('Composite Video Preview (Summer_Promo_1)');
  });

  it('cleans up the offscreen video element when video.play() fails before encoder setup', async () => {
    spyOn(HTMLMediaElement.prototype, 'play').and.rejectWith(
      new Error('Decode initialization failed'),
    );
    const pauseSpy = spyOn(HTMLMediaElement.prototype, 'pause');
    const loadSpy = spyOn(HTMLMediaElement.prototype, 'load');
    const removeAttrSpy = spyOn(
      HTMLElement.prototype,
      'removeAttribute',
    ).and.callThrough();

    act(() => {
      root.render(
        <VideoExporter
          template={TEST_TEMPLATE}
          variations={SAMPLE_VARIATIONS}
          selectedVariation={SAMPLE_VARIATIONS[0]}
          onExportPngZip={jasmine
            .createSpy<() => Promise<void>>('onExportPngZip')
            .and.resolveTo(undefined)}
          isExportingPng={false}
        />,
      );
    });

    uploadSampleVideoAndDisableAudio(container);
    pauseSpy.calls.reset();
    loadSpy.calls.reset();
    removeAttrSpy.calls.reset();

    const exportButton = Array.from(container.querySelectorAll('button')).find(
      (btn) =>
        btn.textContent?.includes(
          'Render Selected Variation MP4 (Summer_Promo_1)',
        ),
    );
    expect(exportButton).toBeDefined();

    await act(async () => {
      exportButton!.click();
    });

    expect(pauseSpy).toHaveBeenCalled();
    expect(removeAttrSpy).toHaveBeenCalledWith('src');
    expect(loadSpy).toHaveBeenCalled();
    expect(container.textContent).toContain(
      'Error: Decode initialization failed',
    );
  });

  it('closes VideoEncoder and offscreen video when VideoEncoder.configure throws', async () => {
    spyOn(HTMLMediaElement.prototype, 'play').and.resolveTo();
    const pauseSpy = spyOn(HTMLMediaElement.prototype, 'pause');
    const loadSpy = spyOn(HTMLMediaElement.prototype, 'load');
    const removeAttrSpy = spyOn(
      HTMLElement.prototype,
      'removeAttribute',
    ).and.callThrough();
    spyOn(VideoEncoder.prototype, 'configure').and.throwError(
      'Unsupported codec profile',
    );
    const encoderCloseSpy = spyOn(
      VideoEncoder.prototype,
      'close',
    ).and.callThrough();

    act(() => {
      root.render(
        <VideoExporter
          template={TEST_TEMPLATE}
          variations={SAMPLE_VARIATIONS}
          selectedVariation={SAMPLE_VARIATIONS[0]}
          onExportPngZip={jasmine
            .createSpy<() => Promise<void>>('onExportPngZip')
            .and.resolveTo(undefined)}
          isExportingPng={false}
        />,
      );
    });

    uploadSampleVideoAndDisableAudio(container);
    pauseSpy.calls.reset();
    loadSpy.calls.reset();
    removeAttrSpy.calls.reset();

    const exportButton = Array.from(container.querySelectorAll('button')).find(
      (btn) =>
        btn.textContent?.includes(
          'Render Selected Variation MP4 (Summer_Promo_1)',
        ),
    );
    expect(exportButton).toBeDefined();

    await act(async () => {
      exportButton!.click();
    });

    expect(encoderCloseSpy).toHaveBeenCalled();
    expect(pauseSpy).toHaveBeenCalled();
    expect(removeAttrSpy).toHaveBeenCalledWith('src');
    expect(loadSpy).toHaveBeenCalled();
    expect(container.textContent).toContain('Error: Unsupported codec profile');
  });

  it('closes VideoEncoder, VideoFrame, and offscreen video when VideoEncoder.encode throws', async () => {
    spyOn(HTMLMediaElement.prototype, 'play').and.resolveTo();
    const originalAddEventListener = EventTarget.prototype.addEventListener;
    spyOn(EventTarget.prototype, 'addEventListener').and.callFake(function (
      this: EventTarget,
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ) {
      originalAddEventListener.call(this, type, listener, options);
      if (type === 'seeked' && this instanceof HTMLVideoElement) {
        queueMicrotask(() => {
          this.dispatchEvent(new Event('seeked'));
        });
      }
    });
    const pauseSpy = spyOn(HTMLMediaElement.prototype, 'pause');
    const loadSpy = spyOn(HTMLMediaElement.prototype, 'load');
    spyOn(VideoEncoder.prototype, 'configure');
    spyOn(VideoEncoder.prototype, 'encode').and.throwError(
      'Hardware encode failure',
    );
    const encoderCloseSpy = spyOn(
      VideoEncoder.prototype,
      'close',
    ).and.callThrough();
    const frameCloseSpy = spyOn(
      VideoFrame.prototype,
      'close',
    ).and.callThrough();

    act(() => {
      root.render(
        <VideoExporter
          template={TEST_TEMPLATE}
          variations={SAMPLE_VARIATIONS}
          selectedVariation={SAMPLE_VARIATIONS[0]}
          onExportPngZip={jasmine
            .createSpy<() => Promise<void>>('onExportPngZip')
            .and.resolveTo(undefined)}
          isExportingPng={false}
        />,
      );
    });

    uploadSampleVideoAndDisableAudio(container);
    pauseSpy.calls.reset();
    loadSpy.calls.reset();

    const exportButton = Array.from(container.querySelectorAll('button')).find(
      (btn) =>
        btn.textContent?.includes(
          'Render Selected Variation MP4 (Summer_Promo_1)',
        ),
    );
    expect(exportButton).toBeDefined();

    await act(async () => {
      exportButton!.click();
    });

    expect(frameCloseSpy).toHaveBeenCalled();
    expect(encoderCloseSpy).toHaveBeenCalled();
    expect(pauseSpy).toHaveBeenCalled();
    expect(loadSpy).toHaveBeenCalled();
    expect(container.textContent).toContain('Error: Hardware encode failure');
  });
});
