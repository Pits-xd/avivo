// Letras del banco que no son canciones (Pix, avisos, la bienvenida de otro programa) o están rotas/repetidas.
// Aprobadas por Camilo el 2026-12-08. El botón "Unificar" del modo administrador las quita junto con el formato.
export const BANK_REMOVE: { id: string; title: string; why: string }[] = [
  { id: 'hl1719358365016', title: 'pix curitiba', why: 'Pix' },
  { id: 'hl1650001859474', title: 'pix distrital', why: 'Pix' },
  { id: 'hl1705965465368', title: 'Pix Igreja Virtual', why: 'Pix' },
  { id: 'hl1641166532164', title: 'pix mogi', why: 'Pix' },
  { id: 'hl1644785247604', title: 'Pix SJC', why: 'Pix' },
  { id: 'hl1633214454029', title: 'PIX Vila Ramos', why: 'Pix' },
  { id: 'hl1556072580145', title: 'Holyrics', why: 'bienvenida de otro programa' },
  { id: 'hl1607279555309', title: 'convite', why: 'aviso' },
  { id: 'hl1607279555310', title: 'Culto de Ensinamento', why: 'aviso' },
  { id: 'hl1716932285130', title: 'Escola de Discipulado', why: 'aviso' },
  { id: 'hl1620775319108', title: 'A sabedoria', why: 'aviso de culto' },
  { id: 'smx550brym1g84', title: 'Parecia o fim', why: 'cortada' },
  { id: 'smx550bri07tvx', title: 'Está é a Igreja do Senhor', why: 'repetida (queda "Essa é a Igreja do Senhor")' },
];
