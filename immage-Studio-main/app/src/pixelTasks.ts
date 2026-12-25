// SPDX-License-Identifier: GPL-3.0-or-later
import { clippingPixels, computeHistogram, diagnosticPixels, type ClipMode, type Histogram, type ClipShow, type OverlayMode, type U2WorkingSpace } from "./histogram";

export type PixelTask = { kind: "histogram" | "clipping" | "diagnostic"; pixels: Uint8ClampedArray<ArrayBuffer>;
  width: number; height: number; show?: ClipShow; clipMode?: ClipMode; overlay?: OverlayMode; workingSpace?: U2WorkingSpace };
export type PixelResult = Histogram | Uint8ClampedArray<ArrayBuffer>;
export function runPixelTask(task: PixelTask): PixelResult {
  if (task.kind === "histogram") return computeHistogram(task.pixels, task.width, task.height);
  if (task.kind === "diagnostic") return diagnosticPixels(task.pixels, task.width, task.height, task.overlay ?? "off", task.workingSpace);
  return clippingPixels(task.pixels, task.show, task.clipMode);
}
