// Botão principal conforme o computador de quem visita (o Mac fica em primeiro no Mac).
(() => {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  if (!mac) return;
  const box = document.getElementById('hero-dl');
  const w = box.querySelector('[data-os=win]'), m = box.querySelector('[data-os=mac]');
  w.classList.replace('main', 'alt'); m.classList.replace('alt', 'main');
  box.prepend(m);
})();

// Capítulos do tutorial: clicar leva ao ponto do vídeo; o capítulo atual fica marcado.
(() => {
  const caps = [['0:00','Abertura'],['0:29','Instalar e configurar'],['1:10','A tela do operador'],['1:44','Músicas e banco de letras'],['2:25','Editor de músicas'],['2:53','Projetar'],['3:22','Bíblia'],['4:04','Voz'],['4:29','Temas'],['4:54','Estilos animados da letra'],['5:14','Estúdio de fundos'],['5:54','Mídias'],['6:13','O culto'],['6:39','Rótulos'],['6:53','Telão e palco'],['7:16','Links e conexões'],['7:36','NDI'],['7:57','OBS e Avivo Connect'],['8:37','Sala: o celular como controle'],['8:56','Cópia de segurança e atualizações'],['9:14','Encerramento']];
  const sec = t => t.split(':').reduce((a, b) => a * 60 + Number(b), 0);
  const ol = document.getElementById('chapters'), v = document.getElementById('video');
  const btns = caps.map(([t, name]) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.innerHTML = `<span>${name}</span><time>${t}</time>`;
    b.onclick = () => { v.currentTime = sec(t); v.play(); };
    li.append(b); ol.append(li); return b;
  });
  v.addEventListener('timeupdate', () => {
    let i = 0; caps.forEach(([t], k) => { if (v.currentTime >= sec(t)) i = k; });
    btns.forEach((b, k) => b.setAttribute('aria-current', k === i && v.currentTime > 0 ? 'true' : 'false'));
  });
})();

// O telão do topo: o operador digita, aperta Enter e o slide muda. Com movimento reduzido fica parado no versículo.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const typed = document.getElementById('typed'), enter = document.getElementById('enter'), hint = document.getElementById('hint');
  const label = document.querySelector('.op b');
  const steps = [
    { tab: 'Bíblia', text: 'jo 3 16', slide: 's-bible', hint: 'Livro, capítulo e versículo, do jeito que você fala.' },
    { tab: 'Letras', text: 'chuvas de graça', slide: 's-hymn', hint: 'Procure pelo título ou por um trecho da letra.' },
    { tab: 'Avisos', text: 'culto de oração', slide: 's-notice', hint: 'Os avisos passam sozinhos antes do culto.' },
  ];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const show = id => document.querySelectorAll('.slide').forEach(s => s.classList.toggle('on', s.id === id));
  (async () => {
    let i = 0;
    await wait(4200);
    for (;;) {
      const s = steps[++i % steps.length];
      for (let n = typed.textContent.length; n > 0; n--) { typed.textContent = typed.textContent.slice(0, -1); await wait(35); }
      label.textContent = s.tab; hint.textContent = s.hint;
      for (const ch of s.text) { typed.textContent += ch; await wait(85 + Math.random() * 70); }
      await wait(350); enter.classList.add('hit'); show(s.slide); await wait(220); enter.classList.remove('hit');
      await wait(5200);
    }
  })();
})();
