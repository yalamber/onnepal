import { describe, test, expect } from 'vitest';
import {
  allowedLicence, cleanAuthor, cleanCaption, photoCredit, usablePhoto, distanceToLineMeters, photoUrl, commonsPage,
  type CommonsMeta,
} from '@/lib/photos/credit';

const meta = (over: Partial<CommonsMeta> = {}): CommonsMeta => ({
  title: 'File:Annapurna South from Poon Hill.jpg', mime: 'image/jpeg', width: 4000, height: 2667,
  licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0', artistHtml: '<a href="//commons.wikimedia.org/wiki/User:Asha">Asha Rai</a>',
  objectName: 'Annapurna South from Poon Hill', restrictions: '', ...over,
});

describe('allowedLicence', () => {
  test('licences that let anyone reuse the photo with credit', () => {
    for (const l of ['CC BY-SA 4.0', 'CC BY 2.0', 'CC BY-SA 3.0 de', 'CC0', 'Public domain', 'CC BY-SA 2.5', 'PDM']) expect(allowedLicence(l), l).toBe(true);
  });
  test('anything else is left alone', () => {
    for (const l of ['GFDL', 'CC BY-NC 2.0', 'CC BY-NC-SA 4.0', 'CC BY-ND 2.0', 'Copyrighted free use', 'FAL', '', 'Attribution']) expect(allowedLicence(l), l).toBe(false);
  });
});

describe('cleanAuthor', () => {
  test('the name without markup', () => {
    expect(cleanAuthor('<a href="//commons.wikimedia.org/wiki/User:Asha" title="User:Asha">Asha&nbsp;Rai</a>')).toBe('Asha Rai');
    expect(cleanAuthor('Photo by <b>Sergey Ashmarin</b> &amp; friends')).toBe('Photo by Sergey Ashmarin & friends');
    expect(cleanAuthor('  Faj2323\n')).toBe('Faj2323');
  });
  test('no usable name', () => {
    expect(cleanAuthor('')).toBe('');
    expect(cleanAuthor('<span>Unknown author</span>')).toBe('');
    expect(cleanAuthor('unknown')).toBe('');
    expect(cleanAuthor(undefined)).toBe('');
  });
  test('kept to a line', () => {
    expect(cleanAuthor(`A${'b'.repeat(200)}`).length).toBeLessThanOrEqual(80);
  });
});

describe('usablePhoto', () => {
  test('a large landscape JPEG under a free licence, with its photographer named', () => {
    expect(usablePhoto(meta())).toBe(true);
    expect(usablePhoto(meta({ licence: 'CC0', artistHtml: '' }))).toBe(true); // nothing to credit is required
  });
  test('refused', () => {
    expect(usablePhoto(meta({ licence: 'GFDL' }))).toBe(false);
    expect(usablePhoto(meta({ artistHtml: '' }))).toBe(false); // credit is required and there is no name
    expect(usablePhoto(meta({ width: 1200, height: 800 }))).toBe(false); // too small
    expect(usablePhoto(meta({ width: 2000, height: 3000 }))).toBe(false); // portrait
    expect(usablePhoto(meta({ width: 9000, height: 2000 }))).toBe(false); // a strip panorama
    expect(usablePhoto(meta({ mime: 'image/svg+xml' }))).toBe(false);
    expect(usablePhoto(meta({ mime: 'image/tiff' }))).toBe(false);
    expect(usablePhoto(meta({ restrictions: 'personality' }))).toBe(false);
    expect(usablePhoto(meta({ title: 'File:Pokhara montage.jpg' }))).toBe(false); // many photographers, one file
    expect(usablePhoto(meta({ title: 'File:Kathmandu Collage 2.jpg' }))).toBe(false);
    expect(usablePhoto(meta({ title: 'File:Map of the Annapurna Circuit.jpg' }))).toBe(false);
  });
});

describe('cleanCaption', () => {
  test('the photo’s own title when it says something', () => {
    expect(cleanCaption('Annapurna South from Poon Hill', 'On the Poon Hill trek')).toBe('Annapurna South from Poon Hill');
    expect(cleanCaption('Thorong_La_pass,_Nepal_(2014).jpg', 'x')).toBe('Thorong La pass, Nepal (2014)');
  });
  test('a camera’s file name says nothing', () => {
    for (const t of ['DSC 0123', 'IMG_20190412_101010', 'P1040567', '20141021 083015', 'Nepal', '']) expect(cleanCaption(t, 'On the Poon Hill trek'), t).toBe('On the Poon Hill trek');
  });
});

describe('photoCredit', () => {
  const photo = { author: 'Asha Rai', licence: 'CC BY-SA 4.0' };
  test('photographer, licence and where it came from', () => {
    expect(photoCredit(photo)).toBe('Photo: Asha Rai, CC BY-SA 4.0, via Wikimedia Commons');
    expect(photoCredit({ author: '', licence: 'Public domain' })).toBe('Photo: public domain, via Wikimedia Commons');
    expect(photoCredit({ author: 'NASA', licence: 'Public domain' })).toBe('Photo: NASA, public domain, via Wikimedia Commons');
    expect(photoCredit({ author: '', licence: 'CC0' })).toBe('Photo: CC0, via Wikimedia Commons');
  });
});

describe('addresses', () => {
  test('our copy and the original', () => {
    expect(photoUrl('photos/treks/poon-hill-a1b2c3', 800)).toBe('https://images.onnepal.com/photos/treks/poon-hill-a1b2c3-800.jpg');
    expect(photoUrl('photos/treks/poon-hill-a1b2c3', 1600)).toBe('https://images.onnepal.com/photos/treks/poon-hill-a1b2c3-1600.jpg');
    expect(commonsPage('File:Annapurna South (2014) & co.jpg')).toBe('https://commons.wikimedia.org/wiki/File:Annapurna_South_(2014)_%26_co.jpg');
  });
});

describe('distanceToLineMeters', () => {
  // A line running east along 28.4°N
  const line: Array<[number, number]> = [[83.80, 28.40], [83.90, 28.40], [84.00, 28.40]];
  test('zero on the line, the offset beside it, the gap past its end', () => {
    expect(distanceToLineMeters([83.85, 28.40], line)).toBeLessThan(1);
    const beside = distanceToLineMeters([83.85, 28.41], line); // 0.01° of latitude ≈ 1,112 m
    expect(beside).toBeGreaterThan(1090);
    expect(beside).toBeLessThan(1130);
    const past = distanceToLineMeters([84.01, 28.40], line); // 0.01° of longitude at 28.4°N ≈ 978 m
    expect(past).toBeGreaterThan(960);
    expect(past).toBeLessThan(1000);
  });
  test('no line, no distance', () => {
    expect(distanceToLineMeters([83.85, 28.40], [])).toBe(Infinity);
  });
});
