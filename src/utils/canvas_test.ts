/**
 * @license
 * Copyright 2024 Google LLC.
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

import {
  DEFAULT_TEMPLATES,
  drawAdFrame,
  drawElementBounds,
  getOrCreateLogoImage,
} from './canvas';

describe('canvas rendering utilities', () => {
  it('provides top-left, bottom-left, and bottom-right default L-Banner templates', () => {
    expect(DEFAULT_TEMPLATES.map((tpl) => tpl.type)).toEqual([
      'top-left',
      'bottom-left',
      'bottom-right',
    ]);
  });

  it('returns null on first uncached logo lookup in getOrCreateLogoImage', () => {
    expect(
      getOrCreateLogoImage('data:image/gif;base64,R0lGODlhAQABAAAAACw='),
    ).toBeNull();
  });

  it('strokes the element bounding box in drawElementBounds', () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const strokeRectSpy = spyOn(ctx, 'strokeRect').and.callThrough();
    const bounds = {
      x: 40,
      y: 60,
      width: 340,
      height: 200,
      label: 'Headline',
      isHovered: false,
      isDragged: false,
    };

    drawElementBounds(ctx, bounds);

    expect(strokeRectSpy).toHaveBeenCalledWith(
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
    );
  });

  it('renders live coordinate and size summary in badge when hovered or dragged and clamps to canvas bounds', () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const fillTextSpy = spyOn(ctx, 'fillText').and.callThrough();

    drawElementBounds(ctx, {
      x: 1850,
      y: 4,
      width: 240,
      height: 120,
      label: 'Headline',
      isHovered: true,
      isDragged: false,
    });

    expect(fillTextSpy).toHaveBeenCalled();
    const [renderedText, drawX, drawY] = fillTextSpy.calls.mostRecent()
      .args as [string, number, number];
    expect(renderedText).toBe('Headline (1850, 4 · 240×120)');
    expect(drawX).toBeLessThan(1920);
    expect(drawY).toBe(10 + 12);
  });

  it('fills the background canvas frame in drawAdFrame', () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const fillRectSpy = spyOn(ctx, 'fillRect').and.callThrough();

    drawAdFrame(canvas, DEFAULT_TEMPLATES[0], {
      id: 'var-1',
      name: 'Pattern_1',
      texts: {'box-left': 'テスト'},
      fontSizes: {'box-left': 64},
    });

    expect(fillRectSpy).toHaveBeenCalledWith(0, 0, 1920, 1080);
  });

  it('hides idle bounding boxes when showGuides is false', () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const strokeRectSpy = spyOn(ctx, 'strokeRect').and.callThrough();
    const box = DEFAULT_TEMPLATES[0].textBoxes[0];

    drawAdFrame(
      canvas,
      DEFAULT_TEMPLATES[0],
      {
        id: 'var-1',
        name: 'Pattern_1',
        texts: {[box.id]: 'テスト'},
        fontSizes: {[box.id]: 48},
      },
      {isPreview: true, showGuides: false},
    );

    expect(strokeRectSpy).not.toHaveBeenCalledWith(
      box.x,
      box.y,
      box.width,
      box.height,
    );
  });

  it('draws hovered bounding box even when showGuides is false', () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const strokeRectSpy = spyOn(ctx, 'strokeRect').and.callThrough();
    const box = DEFAULT_TEMPLATES[0].textBoxes[0];

    drawAdFrame(
      canvas,
      DEFAULT_TEMPLATES[0],
      {
        id: 'var-1',
        name: 'Pattern_1',
        texts: {[box.id]: 'テスト'},
        fontSizes: {[box.id]: 48},
      },
      {isPreview: true, showGuides: false, hoveredBoxId: box.id},
    );

    expect(strokeRectSpy).toHaveBeenCalledWith(
      box.x,
      box.y,
      box.width,
      box.height,
    );
  });

  it('draws box chrome, gradient, and accent hairline when configured', () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const gradientSpy = spyOn(ctx, 'createLinearGradient').and.callThrough();
    const fillSpy = spyOn(ctx, 'fill').and.callThrough();
    const strokeSpy = spyOn(ctx, 'stroke').and.callThrough();
    const fillRectSpy = spyOn(ctx, 'fillRect').and.callThrough();
    const base =
      DEFAULT_TEMPLATES.find((tpl) => tpl.type === 'bottom-left') ??
      DEFAULT_TEMPLATES[0];

    drawAdFrame(
      canvas,
      {
        ...base,
        backgroundGradient: ['#111111', '#222222'],
        accentColor: '#F5C451',
        topStripeColor: '#13294B',
        textBoxes: [
          {
            ...base.textBoxes[0],
            backgroundColor: '#FFFFFF',
            borderColor: '#13294B',
            borderWidth: 3,
            borderRadius: 24,
            paddingX: 16,
            paddingY: 8,
            fontWeight: '900',
          },
        ],
      },
      {
        id: 'var-1',
        name: 'Pattern_1',
        texts: {[base.textBoxes[0].id]: 'CTA'},
        fontSizes: {[base.textBoxes[0].id]: 32},
      },
    );

    expect(gradientSpy).toHaveBeenCalledWith(0, 0, 1920, 1080);
    expect(fillSpy).toHaveBeenCalled();
    expect(strokeSpy).toHaveBeenCalled();
    expect(fillRectSpy).toHaveBeenCalledWith(0, 0, 1920, 6);
    expect(fillRectSpy).toHaveBeenCalledWith(
      base.lWidth - 4,
      0,
      4,
      1080 - base.lHeight + 4,
    );
  });

  it('uses solid backgroundColor instead of backgroundGradient when customized', () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const gradientSpy = spyOn(ctx, 'createLinearGradient').and.callThrough();
    const base =
      DEFAULT_TEMPLATES.find((tpl) => tpl.type === 'bottom-left') ??
      DEFAULT_TEMPLATES[0];

    drawAdFrame(
      canvas,
      {
        ...base,
        backgroundColor: '#ABCDEF',
        backgroundGradient: ['#111111', '#222222'],
      },
      {
        id: 'var-1',
        name: 'Pattern_1',
        texts: {},
        fontSizes: {},
      },
    );

    expect(gradientSpy).not.toHaveBeenCalled();
  });

  it('positions video cutout and accent border for top-left templates', () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const clearRectSpy = spyOn(ctx, 'clearRect').and.callThrough();
    const fillRectSpy = spyOn(ctx, 'fillRect').and.callThrough();

    drawAdFrame(
      canvas,
      {
        ...DEFAULT_TEMPLATES[0],
        id: 'test-top-left',
        type: 'top-left',
        lWidth: 420,
        lHeight: 200,
        accentColor: '#C99B3B',
        textBoxes: [],
        logo: undefined,
      },
      {id: 'var-1', name: 'Pattern_1', texts: {}, fontSizes: {}},
    );

    expect(clearRectSpy).toHaveBeenCalledWith(420, 200, 1500, 880);
    expect(fillRectSpy).toHaveBeenCalledWith(416, 196, 1504, 4);
    expect(fillRectSpy).toHaveBeenCalledWith(416, 200, 4, 880);
  });
});
