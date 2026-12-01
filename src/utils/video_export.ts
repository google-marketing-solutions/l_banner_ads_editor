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
 * Renders a video file to an H.264/AAC MP4 in the browser, one frame at a
 * time. The caller chooses the output size and draws each frame, so the same
 * engine can produce any layout.
 */

import {ArrayBufferTarget, Muxer} from 'mp4-muxer';

/** Frames per second of every exported video. */
const FRAME_RATE = 30;

/** Target video bitrate, in bits per second. */
const VIDEO_BITRATE = 8_000_000;

/** Audio bitrate, in bits per second. */
const AUDIO_BITRATE = 128_000;

/** H.264 High profile, level 4.0: enough for 1920x1080 at 30 fps. */
const VIDEO_CODEC = 'avc1.640028';

/** AAC-LC, the audio format MP4 players expect. */
const AUDIO_CODEC = 'mp4a.40.2';

/** A keyframe is forced every this many frames (2 seconds). */
const KEYFRAME_INTERVAL = 60;

/** Frames that may wait in the encoder before the render loop pauses. */
const MAX_QUEUED_FRAMES = 8;

/** Longest wait for the source video to show a requested frame. */
const SEEK_TIMEOUT_MS = 10_000;

/** What to render, and how. */
export interface VideoExportOptions {
  /** Object URL of the source video file. */
  readonly sourceUrl: string;
  /** Output width in pixels. Must be even. */
  readonly width: number;
  /** Output height in pixels. Must be even. */
  readonly height: number;
  /** Whether to copy the source's sound into the output. */
  readonly includeAudio: boolean;
  /**
   * Draws one output frame. `video` already shows the picture for this frame,
   * and `ctx` belongs to a canvas of the output size.
   */
  readonly drawFrame: (
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
  ) => void;
  /** Called after each frame with the fraction done, from 0 to 1. */
  readonly onProgress?: (fraction: number) => void;
  /** Lets the caller cancel the export. */
  readonly signal?: AbortSignal;
}

/** A finished export. */
export interface VideoExportResult {
  /** The MP4 file. */
  readonly blob: Blob;
  /**
   * Whether the file has sound. False when sound was not requested, the source
   * has none, or this browser cannot encode AAC.
   */
  readonly hasAudio: boolean;
}

/** The first error an encoder reports, kept so that it can be thrown. */
interface EncoderFailure {
  error: Error | null;
}

/**
 * Renders the source video to an MP4 of the requested size.
 *
 * Throws when the browser cannot encode that size, the source cannot be read,
 * an encoder fails, or `signal` is aborted.
 */
export async function exportVideo(
  options: VideoExportOptions,
): Promise<VideoExportResult> {
  if (
    typeof VideoEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined'
  ) {
    throw new Error('Video export needs Google Chrome or Microsoft Edge.');
  }
  if (options.width % 2 !== 0 || options.height % 2 !== 0) {
    throw new Error('The output width and height must be even numbers.');
  }
  const videoConfig: VideoEncoderConfig = {
    codec: VIDEO_CODEC,
    width: options.width,
    height: options.height,
    bitrate: VIDEO_BITRATE,
    framerate: FRAME_RATE,
  };
  const support = await VideoEncoder.isConfigSupported(videoConfig);
  if (support.supported !== true) {
    throw new Error(
      `This browser cannot encode ${options.width}x${options.height} video.`,
    );
  }

  const video = await loadVideo(options.sourceUrl);
  try {
    const audio = options.includeAudio
      ? await loadEncodableAudio(options.sourceUrl)
      : null;
    options.signal?.throwIfAborted();

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: {codec: 'avc', width: options.width, height: options.height},
      audio:
        audio != null
          ? {
              codec: 'aac',
              sampleRate: audio.sampleRate,
              numberOfChannels: channelCount(audio),
            }
          : undefined,
      fastStart: 'in-memory',
    });
    if (audio != null) {
      await encodeAudio(audio, muxer);
    }
    await encodeFrames(video, videoConfig, options, muxer);
    muxer.finalize();

    return {
      blob: new Blob([muxer.target.buffer], {type: 'video/mp4'}),
      hasAudio: audio != null,
    };
  } finally {
    // Frees the decoder held by the <video> element.
    video.removeAttribute('src');
    video.load();
  }
}

/** Opens the source in a <video> element and waits until its size is known. */
function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise<HTMLVideoElement>((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onloadedmetadata = () => {
      const isUsable =
        Number.isFinite(video.duration) &&
        video.duration > 0 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0;
      if (isUsable) {
        resolve(video);
      } else {
        reject(new Error('This file has no readable video.'));
      }
    };
    video.onerror = () => {
      reject(new Error('The browser cannot read this video file.'));
    };
    video.src = url;
  });
}

/**
 * Moves the video to `timeSec` and resolves once the browser reports that the
 * picture at that time is ready to draw.
 *
 * The render loop must wait for this event. Setting `currentTime` only asks
 * for the move; drawing before the `seeked` event repeats the previous
 * picture.
 */
function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let timer = 0;
    const onSeeked = (): void => {
      window.clearTimeout(timer);
      resolve();
    };
    video.addEventListener('seeked', onSeeked, {once: true});
    timer = window.setTimeout(() => {
      video.removeEventListener('seeked', onSeeked);
      reject(
        new Error(`The video stopped responding at ${timeSec.toFixed(2)} s.`),
      );
    }, SEEK_TIMEOUT_MS);
    video.currentTime = timeSec;
  });
}

/** Draws, encodes and stores every output frame. */
async function encodeFrames(
  video: HTMLVideoElement,
  videoConfig: VideoEncoderConfig,
  options: VideoExportOptions,
  muxer: Muxer<ArrayBufferTarget>,
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (ctx == null) {
    throw new Error('The browser could not create a drawing surface.');
  }

  const failure: EncoderFailure = {error: null};
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      failure.error = err;
    },
  });
  encoder.configure(videoConfig);

  const frameCount = Math.max(1, Math.ceil(video.duration * FRAME_RATE));
  const frameDurationUs = 1_000_000 / FRAME_RATE;
  try {
    for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
      options.signal?.throwIfAborted();
      if (failure.error != null) {
        throw failure.error;
      }

      // Aim at the middle of this frame's time slot. A request for the exact
      // start of a slot can land on the previous picture, because the browser
      // rounds picture times and requested times differently.
      const timeSec = Math.min(
        (frameIndex + 0.5) / FRAME_RATE,
        video.duration - 0.001,
      );
      await seekVideoTo(video, timeSec);
      options.drawFrame(ctx, video);

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(frameIndex * frameDurationUs),
        duration: Math.round(frameDurationUs),
      });
      encoder.encode(frame, {keyFrame: frameIndex % KEYFRAME_INTERVAL === 0});
      frame.close();

      // Lets the encoder catch up, so frames do not pile up in memory.
      while (
        encoder.encodeQueueSize > MAX_QUEUED_FRAMES &&
        failure.error == null
      ) {
        await sleep(5);
      }
      options.onProgress?.((frameIndex + 1) / frameCount);
    }
    await encoder.flush();
    if (failure.error != null) {
      throw failure.error;
    }
  } finally {
    if (encoder.state !== 'closed') {
      encoder.close();
    }
  }
}

/**
 * Decodes the source's sound. Returns null when the source has no sound, or
 * when this browser cannot encode AAC (Chrome on Linux, for example), so that
 * the output is written without an audio track rather than with an empty one.
 */
async function loadEncodableAudio(url: string): Promise<AudioBuffer | null> {
  if (
    typeof AudioContext === 'undefined' ||
    typeof AudioEncoder === 'undefined'
  ) {
    return null;
  }
  const context = new AudioContext();
  let buffer: AudioBuffer;
  try {
    const response = await fetch(url);
    buffer = await context.decodeAudioData(await response.arrayBuffer());
  } catch {
    // The source has no sound track, or one the browser cannot decode.
    return null;
  } finally {
    await context.close();
  }
  if (buffer.length === 0) {
    return null;
  }
  const support = await AudioEncoder.isConfigSupported(audioConfig(buffer));
  return support.supported === true ? buffer : null;
}

/** Encodes the whole sound track and stores it in the MP4. */
async function encodeAudio(
  buffer: AudioBuffer,
  muxer: Muxer<ArrayBufferTarget>,
): Promise<void> {
  const failure: EncoderFailure = {error: null};
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      muxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      failure.error = err;
    },
  });
  encoder.configure(audioConfig(buffer));

  // AudioData takes the channels one after another ("planar").
  const channels = channelCount(buffer);
  const samples = new Float32Array(buffer.length * channels);
  for (let channel = 0; channel < channels; channel++) {
    samples.set(buffer.getChannelData(channel), channel * buffer.length);
  }
  const data = new AudioData({
    format: 'f32-planar',
    sampleRate: buffer.sampleRate,
    numberOfFrames: buffer.length,
    numberOfChannels: channels,
    timestamp: 0,
    data: samples,
  });
  try {
    encoder.encode(data);
    await encoder.flush();
    if (failure.error != null) {
      throw failure.error;
    }
  } finally {
    data.close();
    if (encoder.state !== 'closed') {
      encoder.close();
    }
  }
}

/** Returns the encoder settings for the given sound. */
function audioConfig(buffer: AudioBuffer): AudioEncoderConfig {
  return {
    codec: AUDIO_CODEC,
    sampleRate: buffer.sampleRate,
    numberOfChannels: channelCount(buffer),
    bitrate: AUDIO_BITRATE,
  };
}

/**
 * Returns how many channels to keep: mono stays mono, anything larger becomes
 * stereo.
 */
function channelCount(buffer: AudioBuffer): number {
  return Math.min(2, buffer.numberOfChannels);
}

/** Resolves after `ms` milliseconds. */
function sleep(ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
