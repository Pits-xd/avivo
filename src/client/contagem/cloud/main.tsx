// Página de la contagem que sirve avivo.igrejadonomedejesus.com/contagem (sin el PC de la iglesia): solo esta pantalla.
import { createRoot } from 'react-dom/client';
import '../../theme.css';
import { Contagem } from '../Contagem';

createRoot(document.getElementById('root')!).render(<Contagem />);
