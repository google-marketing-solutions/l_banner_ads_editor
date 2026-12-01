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

import {drawBandedFrame, fitInside, OUTPUT_FORMATS} from './aspect';

const LANDSCAPE = {width: 1920, height: 1080};
const VERTICAL = {width: 1080, height: 1920};
const SQUARE = {width: 1080, height: 1080};

describe('aspect ratio utilities', () => {
  it('gives every output size its own id', () => {
    const ids = OUTPUT_FORMATS.map((format) => format.id);

    expect(new Set(ids).size).toBe(OUTPUT_FORMATS.length);
  });

  for (const format of OUTPUT_FORMATS) {
    it(`offers ${format.id} with even pixel dimensions`, () => {
      expect(format.width % 2).toBe(0);
      expect(format.height % 2).toBe(0);
    });
  }

  it('adds bands above and below a landscape video in a square frame', () => {
    expect(fitInside(LANDSCAPE, SQUARE)).toEqual({
      x: 0,
      y: 236,
      width: 1080,
      height: 608,
    });
  });

  it('adds bands above and below a landscape video in a vertical frame', () => {
    expect(fitInside(LANDSCAPE, VERTICAL)).toEqual({
      x: 0,
      y: 656,
      width: 1080,
      height: 608,
    });
  });

  it('adds bands left and right of a vertical video in a landscape frame', () => {
    expect(fitInside(VERTICAL, LANDSCAPE)).toEqual({
      x: 656,
      y: 0,
      width: 608,
      height: 1080,
    });
  });

  it('fills the frame when the video and the frame have the same shape', () => {
    expect(fitInside({width: 1280, height: 720}, LANDSCAPE)).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
    });
  });

  it('keeps the video on even pixels so that its edges stay clean', () => {
    // Exactly centered, a 16:9 video in the 4:5 frame would start on row 371.
    expect(fitInside(LANDSCAPE, {width: 1080, height: 1350})).toEqual({
      x: 0,
      y: 370,
      width: 1080,
      height: 608,
    });
  });

  it('returns an empty rectangle for a source without a size', () => {
    expect(fitInside({width: 0, height: 0}, SQUARE)).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
  });

  it('paints the band color first, then the fitted video on top', () => {
    const ctx = jasmine.createSpyObj<CanvasRenderingContext2D>('ctx', [
      'fillRect',
      'drawImage',
    ]);
    // drawImage is overloaded, and its typed spy only accepts the
    // nine-argument form.
    const drawImage: jasmine.Spy = ctx.drawImage;
    const video = jasmine.createSpyObj<HTMLVideoElement>('video', [], {
      videoWidth: 1920,
      videoHeight: 1080,
    });
    const square = {id: '1x1', label: 'Square', width: 1080, height: 1080};

    drawBandedFrame(ctx, video, square, '#112233');

    expect(ctx.fillStyle).toBe('#112233');
    expect(ctx.fillRect).toHaveBeenCalledOnceWith(0, 0, 1080, 1080);
    expect(drawImage).toHaveBeenCalledOnceWith(video, 0, 236, 1080, 608);
    expect(ctx.fillRect).toHaveBeenCalledBefore(drawImage);
  });
});
