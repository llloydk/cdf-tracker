import { AnnouncementAttachment, ExpenditureAttachment } from '../types';
import { isImageFile } from './appHelpers';

export interface CompressOptions {
  maxDimension: number;
  targetMaxBytes: number;
  initialQuality: number;
}

function estimateDataUrlBytes(dataUrl: string): number {
  return new TextEncoder().encode(dataUrl).length;
}

function readBlobAsDataUrl(blob: Blob, label: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read "${label}".`));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}

type DecodedDrawable = {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
};

async function decodeImageSafely(file: File): Promise<DecodedDrawable> {
  // Copy file bytes into an in-memory Blob immediately so resetting the <input>
  // or mobile camera temp-file cleanup cannot invalidate the handle mid-read.
  const buffer = await file.arrayBuffer();
  const stableBlob = new Blob([buffer], { type: file.type || 'image/png' });

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(stableBlob);
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => {
            try {
              bitmap.close();
            } catch {
              // ignore close errors
            }
          },
        };
      }
      bitmap.close();
    } catch {
      // Fall back to HTMLImageElement decoding below
    }
  }

  return new Promise((resolve, reject) => {
    const hasObjectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
    const objectUrl = hasObjectUrl ? URL.createObjectURL(stableBlob) : '';
    const img = new Image();
    let settled = false;
    let fallbackTried = false;

    const cleanupUrl = () => {
      if (objectUrl) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore revoke errors
        }
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupUrl();
      reject(new Error(`Timed out reading "${file.name}". Please try a smaller photo.`));
    }, 8000);

    const finishSuccess = (targetImg: HTMLImageElement, cleanup: () => void) => {
      if (settled) {
        cleanup();
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve({
        source: targetImg,
        width: Math.max(1, targetImg.naturalWidth || targetImg.width || 1),
        height: Math.max(1, targetImg.naturalHeight || targetImg.height || 1),
        cleanup,
      });
    };

    const finishError = (msg: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupUrl();
      reject(new Error(msg));
    };

    img.onload = () => finishSuccess(img, cleanupUrl);
    img.onerror = async () => {
      if (settled) return;
      if (objectUrl && !fallbackTried) {
        fallbackTried = true;
        cleanupUrl();
        try {
          const dataUrl = await readBlobAsDataUrl(stableBlob, file.name);
          const fallbackImg = new Image();
          fallbackImg.onload = () => finishSuccess(fallbackImg, () => {});
          fallbackImg.onerror = () => finishError(`"${file.name}" is not a valid readable image.`);
          fallbackImg.src = dataUrl;
          return;
        } catch {
          finishError(`"${file.name}" is not a valid readable image.`);
          return;
        }
      }
      finishError(`"${file.name}" is not a valid readable image.`);
    };

    if (objectUrl) {
      img.src = objectUrl;
    } else {
      readBlobAsDataUrl(stableBlob, file.name)
        .then((url) => {
          img.src = url;
        })
        .catch((err) => finishError(err?.message || `Could not read "${file.name}".`));
    }
  });
}

/**
 * Downscales and iteratively compresses an image File to JPEG within a strict
 * byte budget, avoiding holding huge raw camera base64 strings in memory.
 */
export async function compressImageToBudget(
  file: File,
  options: CompressOptions
): Promise<{ dataUrl: string; byteSize: number }> {
  if (file.size > 15 * 1024 * 1024) {
    throw new Error(`"${file.name}" exceeds the 15MB upload limit.`);
  }

  try {
    const { source, width: srcW, height: srcH, cleanup } = await decodeImageSafely(file);
    try {
      let maxDim = options.maxDimension;
      let quality = options.initialQuality;
      let bestDataUrl = '';

      for (let attempt = 0; attempt < 6; attempt++) {
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(srcW * scale));
        canvas.height = Math.max(1, Math.round(srcH * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          throw new Error('Could not initialize image compression canvas.');
        }

        // White backdrop prevents black boxes when converting transparent PNGs to JPEG
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

        const candidate = canvas.toDataURL('image/jpeg', quality);
        bestDataUrl = candidate;

        if (estimateDataUrlBytes(candidate) <= options.targetMaxBytes) {
          return { dataUrl: candidate, byteSize: estimateDataUrlBytes(candidate) };
        }

        if (quality > 0.42) {
          quality = Number(Math.max(0.38, quality - 0.14).toFixed(2));
        } else {
          maxDim = Math.max(360, Math.round(maxDim * 0.72));
        }
      }

      return {
        dataUrl: bestDataUrl,
        byteSize: estimateDataUrlBytes(bestDataUrl),
      };
    } finally {
      cleanup();
    }
  } catch (err) {
    // Fallback for small SVG/BMP/oddly encoded images that fail canvas decode
    if (file.size <= 350 * 1024) {
      const dataUrl = await readBlobAsDataUrl(file, file.name);
      return { dataUrl, byteSize: estimateDataUrlBytes(dataUrl) };
    }
    throw err;
  }
}

/**
 * Uploads any file (images, videos, PDF, Excel, Word, ZIP, etc., up to 50MB)
 * to the backend upload store so Firestore announcement docs stay small and fast.
 */
export async function uploadFileAttachment(
  file: File,
  apiBaseUrl = ''
): Promise<AnnouncementAttachment> {
  if (file.size > 50 * 1024 * 1024) {
    throw new Error(`"${file.name}" exceeds the 50MB upload limit.`);
  }

  const base = (apiBaseUrl || '').replace(/\/$/, '');
  try {
    const buffer = await file.arrayBuffer();
    const res = await fetch(`${base}/api/uploads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name || 'attachment'),
        'X-File-Type': file.type || 'application/octet-stream',
      },
      body: buffer,
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok || !payload?.ok || !payload?.url) {
      throw new Error(payload?.error || `Upload failed with status ${res.status}`);
    }
    return {
      id: payload.id,
      name: payload.name || file.name,
      type: payload.type || file.type || 'application/octet-stream',
      size: typeof payload.size === 'number' ? payload.size : file.size,
      url: base ? `${base}${payload.url}` : payload.url,
      uploadedAt: payload.uploadedAt || new Date().toISOString(),
    };
  } catch (serverErr: any) {
    // Graceful inline fallback if the file is an image or small document
    if (isImageFile(file.name, file.type)) {
      const { dataUrl } = await compressImageToBudget(file, {
        maxDimension: 1100,
        targetMaxBytes: 200 * 1024,
        initialQuality: 0.78,
      });
      return {
        id: 'ATT-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
        name: file.name,
        type: 'image/jpeg',
        size: file.size,
        url: dataUrl,
        uploadedAt: new Date().toISOString(),
      };
    }
    if (file.size <= 350 * 1024) {
      const rawUrl = await readBlobAsDataUrl(file, file.name);
      return {
        id: 'ATT-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        url: rawUrl,
        uploadedAt: new Date().toISOString(),
      };
    }
    throw new Error(serverErr?.message || `Could not upload "${file.name}".`);
  }
}

/**
 * Reads an uploaded File (image or document) and returns an
 * ExpenditureAttachment suitable for Firestore document storage.
 */
export async function processAttachmentFile(
  file: File,
  apiBaseUrl = ''
): Promise<ExpenditureAttachment> {
  if (file.size > 50 * 1024 * 1024) {
    throw new Error(`"${file.name}" exceeds the 50MB upload limit.`);
  }

  if (isImageFile(file.name, file.type)) {
    const { dataUrl } = await compressImageToBudget(file, {
      maxDimension: 900,
      targetMaxBytes: 140 * 1024,
      initialQuality: 0.72,
    });
    return {
      id: 'ATT-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      name: file.name,
      type: 'image/jpeg',
      size: file.size,
      dataUrl,
      uploadedAt: new Date().toISOString(),
    };
  }

  if (file.size <= 220 * 1024) {
    const rawUrl = await readBlobAsDataUrl(file, file.name);
    return {
      id: 'ATT-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: file.size,
      dataUrl: rawUrl,
      uploadedAt: new Date().toISOString(),
    };
  }

  // Larger PDFs/spreadsheets/videos use the server upload endpoint
  const uploaded = await uploadFileAttachment(file, apiBaseUrl);
  return {
    id: uploaded.id,
    name: uploaded.name,
    type: uploaded.type,
    size: uploaded.size,
    dataUrl: uploaded.url,
    uploadedAt: uploaded.uploadedAt,
  };
}

/**
 * Compresses a citizen whistleblower evidence photo under ~220KB JPEG
 * cleanly without holding huge raw camera dataURLs in React state.
 */
export async function processEvidencePhoto(file: File): Promise<{ dataUrl: string; byteSize: number }> {
  if (!isImageFile(file.name, file.type)) {
    throw new Error('Please choose an image file (JPG, PNG, WEBP).');
  }
  return compressImageToBudget(file, {
    maxDimension: 1000,
    targetMaxBytes: 220 * 1024,
    initialQuality: 0.76,
  });
}

/**
 * Converts data: URLs into safe object: URLs for full-tab opening & PDF iframe viewing,
 * while passing normal /api/uploads/... or http(s): URLs through directly.
 */
export function resolvePreviewBlobUrl(sourceUrl: string, fallbackMime = 'application/octet-stream'): {
  url: string;
  revoke: () => void;
} {
  if (!sourceUrl || !sourceUrl.startsWith('data:')) {
    return { url: sourceUrl, revoke: () => {} };
  }
  try {
    const commaIdx = sourceUrl.indexOf(',');
    if (commaIdx === -1) return { url: sourceUrl, revoke: () => {} };
    const header = sourceUrl.slice(5, commaIdx);
    const body = sourceUrl.slice(commaIdx + 1);
    const isBase64 = header.endsWith(';base64');
    const mime = (isBase64 ? header.slice(0, -7) : header) || fallbackMime;

    let bytes: Uint8Array;
    if (isBase64) {
      const bin = atob(body);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
    } else {
      bytes = new TextEncoder().encode(decodeURIComponent(body));
    }

    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
    const objectUrl = URL.createObjectURL(blob);
    return {
      url: objectUrl,
      revoke: () => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
      },
    };
  } catch {
    return { url: sourceUrl, revoke: () => {} };
  }
}
