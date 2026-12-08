import { describe, it, expect } from 'vitest';
import { parseSearch, parseLyricPage, songFromLyric, decode } from '../src/server/webLyrics';

// Contenido sintético (no es letra real).
const PAGE = `<html><h2>Sitio</h2><h1>Canción de Prueba</h1><a href="/grupo-ejemplo/" class="x"><h2>Grupo Ejemplo</h2></a>
<div class="lyric-original"><p>Línea uno<br/>Línea &amp; dos</p><p>Coro A<br/>Coro B</p><p>Otra estrofa<br>fin</p><p>Coro A<br/>Coro B</p></div><div>resto</div></html>`;

describe('letras en internet', () => {
  it('lee el buscador (JSONP) y deja solo canciones válidas', () => {
    const body = 'LetrasSug({"response":{"docs":[{"t":"2","art":"Grupo","txt":"Título ","dns":"grupo","url":"123","g":"Gospel/Religioso"},{"t":"1","art":"Grupo","dns":"grupo","url":"x"},{"t":"2","txt":"Mala","dns":"../etc","url":"1"}]}})';
    expect(parseSearch(body)).toEqual([{ artist: 'Grupo', title: 'Título', dns: 'grupo', url: '123', genre: 'Gospel/Religioso' }]);
  });
  it('saca título, artista y estrofas de la página', () => {
    const l = parseLyricPage(PAGE)!;
    expect(l.title).toBe('Canción de Prueba');
    expect(l.artist).toBe('Grupo Ejemplo');
    expect(l.stanzas).toEqual([['Línea uno', 'Línea & dos'], ['Coro A', 'Coro B'], ['Otra estrofa', 'fin'], ['Coro A', 'Coro B']]);
    expect(parseLyricPage('<html>nada</html>')).toBeNull();
  });
  it('la estrofa repetida queda como coro y se repite en el orden', () => {
    const s = songFromLyric(parseLyricPage(PAGE)!);
    expect(s.author).toBe('Grupo Ejemplo');
    expect(s.sections.map(x => x.kind)).toEqual(['verse', 'chorus', 'verse']);
    expect(s.order).toEqual(['v1', 'c1', 'v2', 'c1']);
  });
  it('decodifica entidades', () => { expect(decode('&#233;&#x41;&quot;')).toBe('éA"'); });
});
