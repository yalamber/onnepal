import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'OnNepal — Nepal, in numbers',
    short_name: 'OnNepal',
    description: "Nepal's open data and map portal: live rates, prices, air, earthquakes and an open map.",
    start_url: '/',
    display: 'standalone',
    background_color: '#fbfaf7',
    theme_color: '#0a0a0a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
