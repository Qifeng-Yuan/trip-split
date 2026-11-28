"use client";

import { parseOcrText, type OcrSuggestion } from "@/lib/ocr-parse";

/**
 * OCR several images in the browser with one Tesseract worker (chi_sim + eng).
 * Calls `onProgress(done, total)` after each image. Failed images yield null.
 */
export async function recognizeImages(
  files: File[],
  onProgress: (done: number, total: number) => void,
): Promise<(OcrSuggestion | null)[]> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(["chi_sim", "eng"], 1);
  const results: (OcrSuggestion | null)[] = [];
  try {
    for (let i = 0; i < files.length; i++) {
      onProgress(i, files.length);
      try {
        const { data } = await worker.recognize(files[i]);
        results.push(parseOcrText(data.text));
      } catch (err) {
        console.error(err);
        results.push(null);
      }
    }
    onProgress(files.length, files.length);
  } finally {
    await worker.terminate();
  }
  return results;
}
