import { describe, test, expect } from 'vitest';
import {
  allowedLicence, cleanAuthor, cleanCaption, photoCredit, usablePhoto, distanceToLineMeters, photoUrl, commonsPage, creditName, copyrightWarning, roughPosition,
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
  test('numbered links and addresses are not part of a name', () => {
    expect(cleanAuthor('<a href="https://www.flickr.com/people/x">mckaysavage</a> [3]')).toBe('mckaysavage');
    expect(cleanAuthor('Александр Пушкин archived https://web.archive.org/web/2016/http://www.panoramio.com/user/1')).toBe('Александр Пушкин');
  });
  test('kept to a line', () => {
    expect(cleanAuthor(`A${'b'.repeat(200)}`).length).toBeLessThanOrEqual(80);
  });
});

describe('creditName', () => {
  test('the wording the photographer asks for, without what our credit line adds anyway', () => {
    expect(creditName({ artistHtml: 'Argenberg', attributionHtml: '© <a href="//commons.wikimedia.org/wiki/User:Argenberg">Vyacheslav Argenberg</a>', licence: 'CC BY 4.0' })).toBe('© Vyacheslav Argenberg');
    expect(creditName({ artistHtml: 'Black Sickle', attributionHtml: '© Sergey Pesterev / Wikimedia Commons', licence: 'CC BY-SA 4.0' })).toBe('© Sergey Pesterev');
    expect(creditName({ artistHtml: 'x', attributionHtml: 'Bijay Chaurasia Photography, Wikimedia Commons, CC BY-SA 4.0', licence: 'CC BY-SA 4.0' })).toBe('Bijay Chaurasia Photography');
  });
  test('otherwise the Artist field', () => {
    expect(creditName({ artistHtml: '<a>Asha Rai</a>', attributionHtml: '', licence: 'CC BY-SA 4.0' })).toBe('Asha Rai');
    expect(creditName({ artistHtml: '<a>Asha Rai</a>', licence: 'CC BY-SA 4.0' })).toBe('Asha Rai');
  });
});

describe('copyrightWarning', () => {
  test('no freedom of panorama, deletions', () => {
    expect(copyrightWarning(['Template:Cc-by-2.0', 'Template:NoFoP-Qatar', 'Template:NoFoP-Qatar/en'])).toBe('Template:NoFoP-Qatar');
    expect(copyrightWarning(['Template:Delete', 'Template:Cc-by-sa-4.0'])).toBe('Template:Delete');
    expect(copyrightWarning(['Template:Deletion request'])).toBe('Template:Deletion request');
  });
  test('ordinary files, and countries where photos of buildings are fine', () => {
    expect(copyrightWarning(['Template:Cc-by-sa-4.0', 'Template:FoP-Australia', 'Template:Information'])).toBeNull();
    expect(copyrightWarning(undefined)).toBeNull();
  });
});

describe('roughPosition', () => {
  test('a position typed to two decimals or fewer is too rough to tie a photo to a trail', () => {
    expect(roughPosition(28.63, 83)).toBe(true);
    expect(roughPosition(28.6, 83.12)).toBe(true);
    expect(roughPosition(28.377, 83.807)).toBe(false);
    expect(roughPosition(28.20406167, 83.94510167)).toBe(false);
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
    expect(usablePhoto(meta({ templates: ['Template:NoFoP-Bahrain'] }))).toBe(false);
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
  test('file-name clutter is dropped: photo numbers, upload sites, dates, contest tags', () => {
    const cases: Array<[string, string]> = [
      ['Doha skyline in the morning (12544910974)', 'Doha skyline in the morning'],
      ['Boston from the Harbour, Massachusetts (493360) (10772382303)', 'Boston from the Harbour, Massachusetts'],
      ['Histan Mandali 33200, Nepal - panoramio (1)', 'Histan Mandali, Nepal'],
      ['Maheshpur, Bhadrapur, Nepal - panoramio', 'Maheshpur, Bhadrapur, Nepal'],
      ['Mountains-Seen-From-Dhulikhel - Flickr - anantal', 'Mountains Seen From Dhulikhel'],
      ['Aerial View of Biratnagar-IMG 8813', 'Aerial View of Biratnagar'],
      ['Bandipur, Nepal-WLV-1911', 'Bandipur, Nepal'],
      ['Janaki Temple, Janakpur-September 22, 2016-IMG 7493', 'Janaki Temple, Janakpur'],
      ['Siddharthanagar, Nepal, 9 April 2019 1', 'Siddharthanagar, Nepal'],
      ['Landscape in Dang district, view from Ghorahi, Nepal 2015-10-30 A', 'Landscape in Dang district, view from Ghorahi, Nepal'],
      ['160316-031 Bridge near Tatopani', 'Bridge near Tatopani'],
      ['Kapilavastu Stupas-Original-00020', 'Kapilavastu Stupas'],
      ['Baglung Kalika Temple 2018 14', 'Baglung Kalika Temple'],
      ['Begnas Lake12', 'Begnas Lake'],
      ['Night in Shinjuku 3', 'Night in Shinjuku'],
      ['Hong Kong from Victoria Peak1', 'Hong Kong from Victoria Peak'],
      ['120405-018 Ama Dablam, Phortse-Pangboche', 'Ama Dablam, Phortse-Pangboche'],
      ['Lower Manhattan from Jersey City July 2014 002', 'Lower Manhattan from Jersey City'],
      ['Ghandruk 33700, Nepal - panoramio (12)', 'Ghandruk, Nepal'],
    ];
    for (const [title, want] of cases) expect(cleanCaption(title, 'x'), title).toBe(want);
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
