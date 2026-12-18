import { Project } from '../types';
import { isValidCoordinatePair, resolveProjectCoordinates } from './zambiaGeo';

export interface GpsVerificationResult {
  distanceKm: number | null;
  verified: boolean;
  status: 'verified' | 'mismatch' | 'unverified';
  referenceSource: 'gps' | 'constituency' | 'province';
  thresholdKm: number;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function verifyPhotoAgainstProjectGps(
  photoLat: number | undefined,
  photoLng: number | undefined,
  project: Project
): GpsVerificationResult {
  const ref = resolveProjectCoordinates(project);
  const thresholdKm = ref.source === 'gps' ? 5 : 35;

  if (!isValidCoordinatePair(photoLat, photoLng)) {
    return {
      distanceKm: null,
      verified: false,
      status: 'unverified',
      referenceSource: ref.source,
      thresholdKm,
    };
  }

  const distanceKm = haversineDistanceKm(photoLat, photoLng, ref.lat, ref.lng);
  const verified = distanceKm <= thresholdKm;
  return {
    distanceKm,
    verified,
    status: verified ? 'verified' : 'mismatch',
    referenceSource: ref.source,
    thresholdKm,
  };
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    if (offset + i >= view.byteLength) break;
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

function readRational(view: DataView, offset: number, littleEndian: boolean): number | null {
  if (offset < 0 || offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return null;
  return num / den;
}

function dmsToDecimal(
  view: DataView,
  valueOffset: number,
  littleEndian: boolean,
  ref: string
): number | null {
  const d = readRational(view, valueOffset, littleEndian);
  const m = readRational(view, valueOffset + 8, littleEndian);
  const s = readRational(view, valueOffset + 16, littleEndian);
  if (d == null || m == null || s == null) return null;
  let dec = d + m / 60 + s / 3600;
  if (ref === 'S' || ref === 'W') dec = -Math.abs(dec);
  if (!Number.isFinite(dec)) return null;
  return Number(dec.toFixed(6));
}

/**
 * Extracts EXIF GPS coordinates from a JPEG ArrayBuffer before canvas compression strips EXIF tags.
 * Returns null cleanly for PNG/WEBP or JPEGs without GPS IFD metadata.
 */
export function parseExifGpsFromJpegBuffer(
  buffer: ArrayBuffer
): { lat: number; lng: number } | null {
  try {
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return null;
    }

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffda || marker === 0xffd9) break;
      if ((marker & 0xff00) !== 0xff00) break;
      const segLength = view.getUint16(offset, false);
      if (segLength < 2 || offset + segLength > view.byteLength) break;

      if (marker === 0xffe1 && readAscii(view, offset + 2, 4) === 'Exif') {
        const tiffStart = offset + 8;
        if (tiffStart + 8 > view.byteLength) return null;
        const endianMark = view.getUint16(tiffStart, false);
        const littleEndian = endianMark === 0x4949;
        if (!littleEndian && endianMark !== 0x4d4d) return null;

        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const ifd0 = tiffStart + firstIfdOffset;
        if (ifd0 + 2 > view.byteLength) return null;
        const entryCount = view.getUint16(ifd0, littleEndian);

        let gpsIfdRelOffset: number | null = null;
        for (let i = 0; i < entryCount; i++) {
          const entryPos = ifd0 + 2 + i * 12;
          if (entryPos + 12 > view.byteLength) break;
          const tag = view.getUint16(entryPos, littleEndian);
          if (tag === 0x8825) {
            gpsIfdRelOffset = view.getUint32(entryPos + 8, littleEndian);
            break;
          }
        }
        if (gpsIfdRelOffset == null) return null;

        const gpsIfd = tiffStart + gpsIfdRelOffset;
        if (gpsIfd + 2 > view.byteLength) return null;
        const gpsCount = view.getUint16(gpsIfd, littleEndian);

        let latRef = 'N';
        let lngRef = 'E';
        let latOffset: number | null = null;
        let lngOffset: number | null = null;

        for (let i = 0; i < gpsCount; i++) {
          const entryPos = gpsIfd + 2 + i * 12;
          if (entryPos + 12 > view.byteLength) break;
          const tag = view.getUint16(entryPos, littleEndian);
          const count = view.getUint32(entryPos + 4, littleEndian);
          if (tag === 1) {
            latRef = String.fromCharCode(view.getUint8(entryPos + 8)).toUpperCase();
          } else if (tag === 2 && count >= 3) {
            latOffset = tiffStart + view.getUint32(entryPos + 8, littleEndian);
          } else if (tag === 3) {
            lngRef = String.fromCharCode(view.getUint8(entryPos + 8)).toUpperCase();
          } else if (tag === 4 && count >= 3) {
            lngOffset = tiffStart + view.getUint32(entryPos + 8, littleEndian);
          }
        }

        if (latOffset == null || lngOffset == null) return null;
        const lat = dmsToDecimal(view, latOffset, littleEndian, latRef);
        const lng = dmsToDecimal(view, lngOffset, littleEndian, lngRef);
        if (!isValidCoordinatePair(lat, lng)) return null;
        return { lat, lng };
      }

      offset += segLength;
    }
  } catch {
    return null;
  }
  return null;
}

export async function extractJpegExifGps(
  file: File
): Promise<{ lat: number; lng: number } | null> {
  try {
    const slice = file.slice(0, 256 * 1024);
    const buffer = await slice.arrayBuffer();
    return parseExifGpsFromJpegBuffer(buffer);
  } catch {
    return null;
  }
}

export interface DeviceGpsCaptureResult {
  lat: number;
  lng: number;
  accuracyMeters: number;
}

export async function captureDeviceGpsCoordinates(
  timeoutMs = 8000
): Promise<DeviceGpsCaptureResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Device GPS is not supported in this browser.');
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject(new Error('Location permission denied. Allow GPS access or enter coordinates manually.'));
        } else if (err.code === 3) {
          reject(new Error('GPS signal timed out. Step outdoors or retry tagging.'));
        } else {
          reject(new Error('Could not read device GPS coordinates.'));
        }
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 }
    );
  });
}

export function summarizeProjectGeoProofs(project: Project): {
  totalPhotos: number;
  verifiedCount: number;
  mismatchCount: number;
  unverifiedCount: number;
  verifiedPct: number;
} {
  const photos = project.milestonePhotos || [];
  let verifiedCount = 0;
  let mismatchCount = 0;
  let unverifiedCount = 0;
  for (const ph of photos) {
    const status = ph.gpsStatus || verifyPhotoAgainstProjectGps(ph.lat, ph.lng, project).status;
    if (status === 'verified') verifiedCount += 1;
    else if (status === 'mismatch') mismatchCount += 1;
    else unverifiedCount += 1;
  }
  return {
    totalPhotos: photos.length,
    verifiedCount,
    mismatchCount,
    unverifiedCount,
    verifiedPct: photos.length > 0 ? Math.round((verifiedCount / photos.length) * 100) : 0,
  };
}
