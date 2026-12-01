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
 * Output sizes for the aspect ratio converter, and the geometry for fitting a
 * source video inside them with bands (帯) filling the remaining space.
 */

/** An output size the user can choose. */
export interface OutputFormat {
  /** Short identifier, also used as the file name suffix (e.g. `9x16`). */
  readonly id: string;
  /** Label shown to the user. */
  readonly label: string;
  /** Output width in pixels. */
  readonly width: number;
  /** Output height in pixels. */
  readonly height: number;
}

/**
 * Output sizes offered to the user. To offer another aspect ratio, add a line
 * here: the rest of the converter adapts. Width and height must be even
 * numbers, which H.264 requires.
 */
export const OUTPUT_FORMATS: readonly OutputFormat[] = [
  {id: '16x9', label: '16:9 Landscape (横長)', width: 1920, height: 1080},
  {id: '1x1', label: '1:1 Square (正方形)', width: 1080, height: 1080},
  {id: '4x5', label: '4:5 Portrait (縦長)', width: 1080, height: 1350},
  {id: '9x16', label: '9:16 Vertical (縦型)', width: 1080, height: 1920},
];

/** Pixel dimensions of a source video or of an output frame. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The area of an output frame that the video covers, in pixels. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Returns the largest centered rectangle with the source's aspect ratio that
 * fits inside the frame. Whatever the rectangle leaves uncovered is the band:
 * above and below when the source is wider than the frame, left and right when
 * it is taller, and nothing when both have the same shape.
 *
 * The rectangle is snapped to even pixel positions and sizes. H.264 stores
 * color at half resolution, so an edge on an odd pixel would leave a thin
 * colored fringe between the video and the band.
 */
export function fitInside(source: Size, frame: Size): Rect {
  if (source.width <= 0 || source.height <= 0) {
    return {x: 0, y: 0, width: 0, height: 0};
  }
  const scale = Math.min(
    frame.width / source.width,
    frame.height / source.height,
  );
  const width = roundToEven(source.width * scale);
  const height = roundToEven(source.height * scale);
  return {
    x: floorToEven((frame.width - width) / 2),
    y: floorToEven((frame.height - height) / 2),
    width,
    height,
  };
}

/** Rounds to the nearest even whole number. */
function roundToEven(value: number): number {
  return 2 * Math.round(value / 2);
}

/** Rounds down to an even whole number. */
function floorToEven(value: number): number {
  return 2 * Math.floor(value / 2);
}

/**
 * Draws one output frame: the band color over the whole frame, then the
 * picture the video currently shows, fitted on top.
 */
export function drawBandedFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  format: OutputFormat,
  bandColor: string,
): void {
  ctx.fillStyle = bandColor;
  ctx.fillRect(0, 0, format.width, format.height);

  const rect = fitInside(
    {width: video.videoWidth, height: video.videoHeight},
    format,
  );
  // Most conversions shrink the picture; this keeps fine detail clean.
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, rect.x, rect.y, rect.width, rect.height);
}
