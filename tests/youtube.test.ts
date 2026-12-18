import { describe, expect, it } from 'vitest';
import { parseYouTube, ytIdOf, ytThumb, ytUrl } from '../src/shared/youtube';

const ID = 'dQw4w9WgXcQ';

describe('parseYouTube', () => {
  it('youtu.be con tiempo', () => {
    expect(parseYouTube(`https://youtu.be/${ID}?t=90`)).toEqual({ video: ID, startS: 90 });
  });
  it('watch con lista y 1m5s', () => {
    expect(parseYouTube(`https://www.youtube.com/watch?v=${ID}&list=PLx1&t=1m5s`)).toEqual({ video: ID, list: 'PLx1', startS: 65 });
  });
  it('shorts, embed, móvil, music y nocookie', () => {
    for (const u of [`https://youtube.com/shorts/${ID}`, `https://www.youtube.com/embed/${ID}`, `https://m.youtube.com/watch?v=${ID}`,
      `https://music.youtube.com/watch?v=${ID}`, `https://www.youtube-nocookie.com/embed/${ID}`, `youtube.com/watch?v=${ID}`])
      expect(parseYouTube(u)?.video).toBe(ID);
  });
  it('playlist sola', () => {
    expect(parseYouTube('https://www.youtube.com/playlist?list=PLabc')).toEqual({ list: 'PLabc' });
  });
  it('espacios alrededor y 1h2m3s', () => {
    expect(parseYouTube(`  https://youtu.be/${ID}?t=1h2m3s  `)).toEqual({ video: ID, startS: 3723 });
  });
  it('lo que no es YouTube da null', () => {
    for (const u of ['https://vimeo.com/1', 'hola', '', 'https://youtu.be/corto', `https://evil.com/watch?v=${ID}`])
      expect(parseYouTube(u)).toBeNull();
  });
});

describe('ytIdOf / ytUrl / ytThumb', () => {
  it('ida y vuelta', () => {
    expect(ytIdOf(ytUrl(ID))).toBe(ID);
    expect(ytIdOf('/media/a.mp4')).toBeNull();
    expect(ytThumb(ID)).toBe(`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
  });
});
