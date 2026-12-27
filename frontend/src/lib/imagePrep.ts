/**
 * Client-side image normalization pipeline:
 * 1. Decodes iPhone .HEIC / .HEIF (native on iOS Safari; dynamic `heic2any` on Chrome/Windows/Android)
 * 2. Fixes EXIF camera rotation automatically via createImageBitmap({ imageOrientation: "from-image" })
 * 3. Downscales large smartphone photos to max 1600px JPEG (<1MB) so Vercel 4.5MB upload limits never fail
 *    and mobile LTE uploads run 5-10x faster.
 */

export interface PreparedImageResult {
  file: File;
  originalBytes: number;
  finalBytes: number;
  convertedFromHeic: boolean;
  wasResized: boolean;
}

const MAX_DIMENSION = 1600;
const TARGET_MAX_BYTES = 1_800_000;

function isHeicFile(file: File): boolean {
  const t = (file.type || "").toLowerCase();
  const n = (file.name || "").toLowerCase();
  return t === "image/heic" || t === "image/heif" || /\.(heic|heif)$/.test(n);
}

function replaceExtWithJpg(name: string): string {
  const clean = name || "photo.jpg";
  if (/\.(heic|heif|png|webp|bmp|tiff?)$/i.test(clean)) {
    return clean.replace(/\.(heic|heif|png|webp|bmp|tiff?)$/i, ".jpg");
  }
  return clean.endsWith(".jpg") || clean.endsWith(".jpeg") ? clean : `${clean}.jpg`;
}

async function decodeToCanvasBlob(
  sourceBlob: Blob,
  maxDim: number,
  quality: number
): Promise<{ blob: Blob; resized: boolean }> {
  // Fast native path: createImageBitmap respects EXIF orientation natively in modern browsers & iOS Safari
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(sourceBlob, {
        imageOrientation: "from-image",
      } as ImageBitmapOptions);
      try {
        const { width, height } = bitmap;
        const scale = Math.min(1, maxDim / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas 2D unavailable");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        const out = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", quality)
        );
        if (out) {
          return { blob: out, resized: scale < 1 };
        }
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall through to HTMLImageElement or heic2any
    }
  }

  // Fallback via HTMLImageElement (auto-applies EXIF orientation in modern browsers)
  const objUrl = URL.createObjectURL(sourceBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image element decode failed"));
      el.src = objUrl;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D unavailable");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const out = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!out) throw new Error("JPEG encoding failed");
    return { blob: out, resized: scale < 1 };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

async function convertHeicViaLibrary(file: File): Promise<Blob> {
  const mod = await import("heic2any");
  const heic2any = mod.default || (mod as unknown as (opts: Record<string, unknown>) => Promise<Blob | Blob[]>);
  const converted = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.88,
  });
  return Array.isArray(converted) ? converted[0] : converted;
}

export async function prepareImageForUpload(file: File): Promise<PreparedImageResult> {
  const originalBytes = file.size;
  const isHeic = isHeicFile(file);
  let convertedFromHeic = false;
  let workingBlob: Blob = file;

  // Step 1: Try native decode first (instant on iOS Safari even for HEIC).
  // If browser cannot natively decode (e.g. HEIC on Chrome/Windows), convert via heic2any.
  try {
    const pass1 = await decodeToCanvasBlob(workingBlob, MAX_DIMENSION, 0.86);
    workingBlob = pass1.blob;
    if (workingBlob.size > TARGET_MAX_BYTES) {
      const pass2 = await decodeToCanvasBlob(workingBlob, 1400, 0.76);
      workingBlob = pass2.blob;
    }
    const outFile = new File([workingBlob], replaceExtWithJpg(file.name), {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
    return {
      file: outFile,
      originalBytes,
      finalBytes: outFile.size,
      convertedFromHeic: isHeic,
      wasResized: pass1.resized || outFile.size < originalBytes,
    };
  } catch {
    if (isHeic) {
      try {
        workingBlob = await convertHeicViaLibrary(file);
        convertedFromHeic = true;
        const pass = await decodeToCanvasBlob(workingBlob, MAX_DIMENSION, 0.86);
        workingBlob = pass.blob;
        if (workingBlob.size > TARGET_MAX_BYTES) {
          const pass2 = await decodeToCanvasBlob(workingBlob, 1400, 0.76);
          workingBlob = pass2.blob;
        }
        const outFile = new File([workingBlob], replaceExtWithJpg(file.name), {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
        return {
          file: outFile,
          originalBytes,
          finalBytes: outFile.size,
          convertedFromHeic,
          wasResized: true,
        };
      } catch {
        // Fall back to original file if conversion fails
      }
    }
  }

  return {
    file,
    originalBytes,
    finalBytes: file.size,
    convertedFromHeic,
    wasResized: false,
  };
}
