import { describe, expect, it } from 'vitest';
import { emptyQueue, qAdd, qFindUrl, qLoad, qMove, qRemove, qSave, qStep, type QState } from '../src/client/operador/musicQueue';

const three = (): QState => {
  let s = emptyQueue();
  for (const t of ['a', 'b', 'c']) s = qAdd(s, { kind: 'file', title: t, url: `/m/${t}.mp3`, mode: 'audio' });
  return s;
};

describe('qStep', () => {
  it('lista vacía', () => { expect(qStep(emptyQueue(), 1)).toBe(-1); });
  it('al final sin repetir se acaba; con repetir vuelve', () => {
    const s = { ...three(), cur: 2 };
    expect(qStep(s, 1)).toBe(-1);
    expect(qStep({ ...s, repeat: true }, 1)).toBe(0);
  });
  it('anterior desde el primero se queda', () => { expect(qStep({ ...three(), cur: 0 }, -1)).toBe(0); });
  it('salta las pistas con error', () => {
    const s = three(); s.items[1] = { ...s.items[1], error: true };
    expect(qStep({ ...s, cur: 0 }, 1)).toBe(2);
  });
  it('aleatorio nunca repite la actual', () => {
    const s = { ...three(), cur: 1, shuffle: true };
    for (const r of [0, 0.4, 0.5, 0.99]) expect(qStep(s, 1, () => r)).not.toBe(1);
  });
});

describe('qRemove / qMove', () => {
  it('borrar la actual deja la que sigue', () => {
    const s = { ...three(), cur: 1 };
    const r = qRemove(s, s.items[1].id);
    expect(r.items.map(i => i.title)).toEqual(['a', 'c']);
    expect(r.cur).toBe(1);
  });
  it('borrar la última siendo actual deja la nueva última', () => {
    const s = { ...three(), cur: 2 };
    expect(qRemove(s, s.items[2].id).cur).toBe(1);
  });
  it('borrar una anterior corre el índice', () => {
    const s = { ...three(), cur: 2 };
    expect(qRemove(s, s.items[0].id).cur).toBe(1);
  });
  it('mover sigue a la pista actual', () => {
    const r = qMove({ ...three(), cur: 0 }, 0, 2);
    expect(r.items.map(i => i.title)).toEqual(['b', 'c', 'a']);
    expect(r.cur).toBe(2);
  });
});

describe('qLoad / qSave', () => {
  it('basura → lista vacía', () => { expect(qLoad('basura')).toEqual(emptyQueue()); expect(qLoad(null)).toEqual(emptyQueue()); });
  it('ida y vuelta sin el error', () => {
    const s = three(); s.items[0] = { ...s.items[0], error: true };
    const back = qLoad(qSave(s));
    expect(back.items[0].error).toBeUndefined();
    expect(back.items.map(i => i.title)).toEqual(['a', 'b', 'c']);
    expect(back.volume).toBe(s.volume);
  });
});

describe('qFindUrl', () => {
  it('encuentra el audio ya agregado', () => {
    expect(qFindUrl(three(), '/m/b.mp3')).toBe(1);
    expect(qFindUrl(three(), '/m/z.mp3')).toBe(-1);
  });
});
