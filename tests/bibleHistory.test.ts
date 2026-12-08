import { describe, expect, it } from 'vitest';
import { recordHistory, refOfLive } from '../src/client/bibleHistory';
import type { LiveItem } from '../src/shared/types';

const item = (refId: string, title = 'João 3', labels = ['3:16', '3:17', '3:18']): LiveItem =>
  ({ kind: 'bible', title, refId, slides: labels.map(label => ({ label, text: 'x' })) } as unknown as LiveItem);

describe('historial de la Biblia', () => {
  it('saca libro, capítulo y versículo de lo que está al aire', () => {
    expect(refOfLive(item('acf::43:3'), 0)).toEqual({ book: 43, chapter: 3, from: 16 });
    // Ítem del culto: refId "versión:título".
    expect(refOfLive(item('acf:João 3:16', 'João 3:16-18'), 2)).toEqual({ book: 43, chapter: 3, from: 18 });
    expect(refOfLive({ kind: 'song', title: 'x', slides: [] } as unknown as LiveItem, 0)).toBeNull();
  });
  it('leer seguido no llena la lista y una cita nueva va primero', () => {
    let l = recordHistory({ book: 43, chapter: 3, from: 16 }, []);
    l = recordHistory({ book: 43, chapter: 3, from: 17 }, l);
    l = recordHistory({ book: 43, chapter: 3, from: 18 }, l);
    expect(l).toEqual([{ book: 43, chapter: 3, from: 16, to: 18 }]);
    l = recordHistory({ book: 19, chapter: 23, from: 1 }, l);
    expect(l[0]).toEqual({ book: 19, chapter: 23, from: 1 });
    expect(l).toHaveLength(2);
    l = recordHistory({ book: 43, chapter: 3, from: 16 }, l);
    expect(l[0]).toEqual({ book: 43, chapter: 3, from: 16 });
  });
});
