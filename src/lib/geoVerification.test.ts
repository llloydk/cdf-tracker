import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineDistanceKm,
  parseExifGpsFromJpegBuffer,
  verifyPhotoAgainstProjectGps,
} from './geoVerification';
import { Project } from '../types';

function buildMinimalExifJpeg(latDeg: number, latRef: 'N' | 'S', lngDeg: number, lngRef: 'E' | 'W'): ArrayBuffer {
  const buf = new ArrayBuffer(220);
  const view = new DataView(buf);
  view.setUint16(0, 0xffd8, false); // SOI
  view.setUint16(2, 0xffe1, false); // APP1
  view.setUint16(4, 200, false);    // segment len
  view.setUint8(6, 0x45); view.setUint8(7, 0x78); view.setUint8(8, 0x69); view.setUint8(9, 0x66); // Exif
  view.setUint16(10, 0, false);

  const tiff = 12;
  view.setUint16(tiff, 0x4d4d, false); // Big-endian MM
  view.setUint16(tiff + 2, 42, false);
  view.setUint32(tiff + 4, 8, false); // IFD0 at +8

  const ifd0 = tiff + 8;
  view.setUint16(ifd0, 1, false); // 1 entry
  view.setUint16(ifd0 + 2, 0x8825, false); // GPSInfoIFDPointer
  view.setUint16(ifd0 + 4, 4, false);
  view.setUint32(ifd0 + 6, 1, false);
  view.setUint32(ifd0 + 10, 26, false); // GPS IFD at tiff + 26

  const gpsIfd = tiff + 26;
  view.setUint16(gpsIfd, 4, false); // 4 entries
  // Entry 0: LatRef
  view.setUint16(gpsIfd + 2, 1, false);
  view.setUint16(gpsIfd + 4, 2, false);
  view.setUint32(gpsIfd + 6, 2, false);
  view.setUint8(gpsIfd + 10, latRef.charCodeAt(0));
  // Entry 1: Lat rational[3] at tiff + 80
  view.setUint16(gpsIfd + 14, 2, false);
  view.setUint16(gpsIfd + 16, 5, false);
  view.setUint32(gpsIfd + 18, 3, false);
  view.setUint32(gpsIfd + 22, 80, false);
  // Entry 2: LngRef
  view.setUint16(gpsIfd + 26, 3, false);
  view.setUint16(gpsIfd + 28, 2, false);
  view.setUint32(gpsIfd + 30, 2, false);
  view.setUint8(gpsIfd + 34, lngRef.charCodeAt(0));
  // Entry 3: Lng rational[3] at tiff + 104
  view.setUint16(gpsIfd + 38, 4, false);
  view.setUint16(gpsIfd + 40, 5, false);
  view.setUint32(gpsIfd + 42, 3, false);
  view.setUint32(gpsIfd + 46, 104, false);

  const writeCoord = (relOffset: number, deg: number) => {
    const abs = Math.abs(deg);
    const d = Math.floor(abs);
    const m = Math.floor((abs - d) * 60);
    const s = Math.round(((abs - d) * 60 - m) * 60 * 100);
    view.setUint32(tiff + relOffset, d, false);
    view.setUint32(tiff + relOffset + 4, 1, false);
    view.setUint32(tiff + relOffset + 8, m, false);
    view.setUint32(tiff + relOffset + 12, 1, false);
    view.setUint32(tiff + relOffset + 16, s, false);
    view.setUint32(tiff + relOffset + 20, 100, false);
  };
  writeCoord(80, latDeg);
  writeCoord(104, lngDeg);
  return buf;
}

describe('geoVerification and EXIF GPS extraction', () => {
  it('verifies nearby vs distant site photos against project GPS and constituency centroids', () => {
    const project: Project = {
      id: 'P1',
      name: 'Lusaka Clinic',
      constituency: 'Kabwata',
      province: 'Lusaka',
      sector: 'Health',
      budget: 500000,
      spent: 100000,
      pct: 20,
      status: 'ongoing',
      mp: 'Hon. MP',
      lat: -15.441,
      lng: 28.295,
    };

    const near = verifyPhotoAgainstProjectGps(-15.442, 28.296, project);
    assert.equal(near.verified, true);
    assert.equal(near.status, 'verified');
    assert.ok((near.distanceKm ?? 99) < 1);

    const far = verifyPhotoAgainstProjectGps(-12.97, 28.63, project);
    assert.equal(far.verified, false);
    assert.equal(far.status, 'mismatch');
    assert.ok((far.distanceKm ?? 0) > 200);

    const missing = verifyPhotoAgainstProjectGps(undefined, undefined, project);
    assert.equal(missing.status, 'unverified');
    assert.equal(haversineDistanceKm(-15.44, 28.29, -15.44, 28.29), 0);
  });

  it('extracts Southern/Eastern Lusaka GPS coordinates from JPEG EXIF APP1 headers', () => {
    const buf = buildMinimalExifJpeg(15.4167, 'S', 28.2833, 'E');
    const coords = parseExifGpsFromJpegBuffer(buf);
    assert.ok(coords);
    assert.ok(Math.abs(coords.lat - -15.4167) < 0.002);
    assert.ok(Math.abs(coords.lng - 28.2833) < 0.002);
  });
});
