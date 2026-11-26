"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { parseOcrText, type OcrSuggestion } from "@/lib/ocr-parse";

/**
 * Runs Tesseract.js in the browser (Simplified Chinese + English) on a photo or screenshot
 * and offers the detected values. Nothing is uploaded to our server.
 */
export function ReceiptScanner({
  onAmount,
  onDetected,
}: {
  onAmount: (amount: string) => void;
  onDetected: (s: OcrSuggestion) => void;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<OcrSuggestion | null>(null);
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setError(null);
    setProgress(0);
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker(["chi_sim", "eng"], 1, {
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "recognizing text") setProgress(Math.round(m.progress * 100));
        },
      });
      const { data } = await worker.recognize(file);
      await worker.terminate();
      const suggestion = parseOcrText(data.text);
      setRaw(data.text);
      setResult(suggestion);
      onDetected(suggestion);
      if (suggestion.amounts[0]) onAmount(suggestion.amounts[0]);
    } catch (err) {
      console.error(err);
      setError(t("error"));
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="rounded-xl border border-dashed border-brand-500/50 bg-brand-50/50 p-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className="btn-secondary w-full"
        disabled={progress !== null}
        onClick={() => inputRef.current?.click()}
      >
        📷 {progress !== null ? t("scanning", { p: progress }) : t("scanReceipt")}
      </button>
      <p className="mt-1.5 text-xs text-stone-500">{t("scanHint")}</p>

      {(preview || result) && (
        <div className="mt-3 flex gap-3">
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-24 w-20 shrink-0 rounded-lg object-cover" />
          )}
          {result && (
            <div className="min-w-0 flex-1 text-sm">
              {result.amounts.length === 0 ? (
                <p className="text-amber-600">{t("scanNoAmount")}</p>
              ) : (
                <>
                  <p className="mb-1 text-xs text-stone-500">{t("scanResult")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.amounts.map((a) => (
                      <button
                        key={a}
                        type="button"
                        className="rounded-full border border-brand-500 bg-white px-2.5 py-0.5 text-sm tabular-nums text-brand-700 hover:bg-brand-50"
                        onClick={() => onAmount(a)}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {(result.date || result.merchant) && (
                <p className="mt-1 truncate text-xs text-stone-500">
                  {[result.date, result.merchant].filter(Boolean).join(" · ")}
                </p>
              )}
              <details className="mt-1 text-xs text-stone-400">
                <summary className="cursor-pointer">{t("rawText")}</summary>
                <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap">{raw}</pre>
              </details>
            </div>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
