// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the Immage authors
//
// Runs Rembrandt's portrait models in the webview (MediaPipe Tasks Vision,
// bundled under public/portrait) and turns their maps into darktable paths.
// The model inputs and options are those of Rembrandt's src/ai/ai-worker.js
// and src/ai/ai.js at commit 4e6d6a5fc6cf995f87be797fdc09d0be21d8e6c4:
// Face Landmarker on a 2048 px bitmap (8 faces, confidence 0.4), the
// multiclass selfie segmenter and landmark maps at 1024 px.
import type { Frame } from "./session";
import { landmarkParts, skinMaps, traceMask, type LandmarkFace, type PortraitKey, type TracedPath } from "./portrait";

const ASSET = (path: string) => new URL(`portrait/${path}`, document.baseURI).href;
const ANALYSIS_LONG = 1024;

export type PortraitAnalysis = {
  faces: number;
  width: number;
  height: number;
  parts: Record<PortraitKey, TracedPath[]>;
};

type Vision = {
  FilesetResolver: { forVisionTasks: (path: string) => Promise<unknown> };
  FaceLandmarker: { createFromOptions: (fs: unknown, options: unknown) => Promise<FaceTask> };
  ImageSegmenter: { createFromOptions: (fs: unknown, options: unknown) => Promise<SegmentTask> };
};
type FaceTask = {
  detect: (image: CanvasImageSource) => { faceLandmarks?: { x: number; y: number }[][] };
};
type SegmentTask = {
  segment: (image: CanvasImageSource) => {
    confidenceMasks?: { width: number; height: number; getAsFloat32Array: () => Float32Array; close: () => void }[];
  };
};

let visionLoad: Promise<Vision> | null = null;

// MediaPipe reports usage statistics to Google through fetch. Like Rembrandt,
// answer those requests here so nothing leaves the device.
function blockTelemetry() {
  const w = window as unknown as { __immagePortraitFetch?: boolean };
  if (w.__immagePortraitFetch) return;
  w.__immagePortraitFetch = true;
  const baseFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (/^https:\/\/[^/]*odml\.pa\.googleapis\.com\//.test(String(url))) {
      return Promise.resolve(new Response("", { status: 200 }));
    }
    return baseFetch(input, init);
  };
}

function loadVision(): Promise<Vision> {
  return (visionLoad ??= new Promise<Vision>((resolve, reject) => {
    const existing = (window as unknown as { Vision?: Vision }).Vision;
    if (existing) { resolve(existing); return; }
    blockTelemetry();
    const script = document.createElement("script");
    const notes: string[] = [];
    const note = (event: Event) => {
      const target = event.target as HTMLScriptElement | null;
      const message = (event as ErrorEvent).message || "";
      notes.push(`${target?.src ?? script.src} ${message}`.trim());
    };
    window.addEventListener("error", note, true);
    script.src = ASSET("src/vendor/mediapipe/vision_bundle.js");
    script.onload = () => {
      window.removeEventListener("error", note, true);
      const vision = (window as unknown as { Vision?: Vision }).Vision;
      if (vision) resolve(vision);
      else reject(new Error(`The portrait model bundle did not load (${notes.join("; ") || script.src})`));
    };
    script.onerror = () => {
      window.removeEventListener("error", note, true);
      reject(new Error(`Could not load the portrait model bundle (${notes.join("; ") || script.src})`));
    };
    document.head.append(script);
  })).catch((error) => { visionLoad = null; throw error; });
}

let tasksLoad: Promise<{ face: FaceTask; people: SegmentTask }> | null = null;

function glCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 1;
  if (!c.getContext("webgl2")) throw new Error("Portrait tools need WebGL 2, which this browser or graphics driver does not provide");
  return c;
}

async function tasks() {
  if (!tasksLoad) {
    tasksLoad = (async () => {
      const Vision = await loadVision();
      const fs = await Vision.FilesetResolver.forVisionTasks(ASSET("src/vendor/mediapipe"));
      const model = async (name: string) => {
        const r = await fetch(ASSET(`models/${name}`));
        if (!r.ok) throw new Error(`The portrait model ${name} is not available`);
        return new Uint8Array(await r.arrayBuffer());
      };
      const [faceBuf, peopleBuf] = await Promise.all([model("face.task"), model("people.tflite")]);
      const face = await Vision.FaceLandmarker.createFromOptions(fs, {
        canvas: glCanvas(),
        baseOptions: { modelAssetBuffer: faceBuf, delegate: "CPU" },
        runningMode: "IMAGE",
        numFaces: 8,
        minFaceDetectionConfidence: 0.4,
      });
      const people = await Vision.ImageSegmenter.createFromOptions(fs, {
        canvas: glCanvas(),
        baseOptions: { modelAssetBuffer: peopleBuf, delegate: "CPU" },
        outputConfidenceMasks: true,
        outputCategoryMask: false,
        runningMode: "IMAGE",
      });
      return { face, people };
    })().catch((error) => { tasksLoad = null; throw error; });
  }
  return tasksLoad;
}

function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// frame is the shown image (cropped and turned) as RGBA, from Session.preview
export async function analysePortrait(frame: Pick<Frame, "pixels" | "width" | "height">): Promise<PortraitAnalysis> {
  const { face: faceTask, people: peopleTask } = await tasks();
  const { width: W, height: H } = frame;
  // the face pass uses the 2048 px bitmap, as Rembrandt's detectFaces does
  const faceCanvas = canvasOf(W, H);
  faceCanvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(frame.pixels), W, H), 0, 0);
  // the people pass and landmark maps use the 1024 px analysis bitmap
  const k = Math.min(1, ANALYSIS_LONG / Math.max(W, H));
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  const analysisCanvas = canvasOf(w, h);
  const ax = analysisCanvas.getContext("2d", { willReadFrequently: true })!;
  ax.imageSmoothingEnabled = true;
  ax.imageSmoothingQuality = "high";
  ax.drawImage(faceCanvas, 0, 0, W, H, 0, 0, w, h);
  const rgba = ax.getImageData(0, 0, w, h).data;

  const landmarks = faceTask.detect(faceCanvas).faceLandmarks ?? [];
  const faces: LandmarkFace[] = landmarks.map((f) => f.slice(0, 478).map((p) => [p.x, p.y] as [number, number]));

  const segment = peopleTask.segment(analysisCanvas);
  const masks = segment.confidenceMasks ?? [];
  try {
    if (masks.length < 5) throw new Error("The people model returned too few masks");
    const mw = masks[0].width, mh = masks[0].height;
    const planes = [1, 2, 3, 4].map((i) => Float32Array.from(masks[i].getAsFloat32Array()));
    const landmark = landmarkParts(faces, w, h, rgba);
    const skin = skinMaps(planes, mw, mh, rgba, w, h);
    return {
      faces: faces.length,
      width: w,
      height: h,
      parts: {
        skin: traceMask(skin.skin, w, h),
        face: traceMask(skin.faceSkin, w, h),
        eyes: traceMask(landmark.eyes, w, h),
        iris: traceMask(landmark.iris, w, h),
        teeth: traceMask(landmark.teeth, w, h),
      },
    };
  } finally {
    for (const m of masks) m.close();
  }
}
