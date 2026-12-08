export type AdhanTrack = {
  id: string;
  title: string;
  artist: string;
  src: string;
  credit: string;
  license: string;
};

export const BUILT_IN_ADHAN: AdhanTrack[] = [
  {
    id: 'adhan-aqib-azeez',
    title: 'Call to Prayer',
    artist: 'Aaqib Azeez',
    src: '/audio/adhan/adhan-aqib-azeez.mp3',
    credit: 'Aaqib Azeez, Wikimedia Commons',
    license: 'CC0 1.0',
  },
  {
    id: 'adhan-aishatu98',
    title: 'Adhan announcement',
    artist: 'Aishatu98',
    src: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e7/Adhan.ogg/Adhan.ogg.mp3',
    credit: 'Aishatu98, Wikimedia Commons',
    license: 'CC0 1.0',
  },
  {
    id: 'adhan-adam-synagda',
    title: 'Beautiful Adhan',
    artist: 'Adam-synagda',
    src: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b0/Beautiful_adhan.ogg/Beautiful_adhan.ogg.mp3',
    credit: 'Adam-synagda, Wikimedia Commons',
    license: 'CC0 1.0',
  },
];

export function builtInAdhan(id: string) {
  return BUILT_IN_ADHAN.find((track) => track.id === id) ?? null;
}

export const defaultAdhanForPrayer = (prayer: string) =>
  prayer === 'Fajr' ? 'adhan-aishatu98' : 'adhan-aqib-azeez';
