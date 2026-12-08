# Banco de letras: modo administrador

El banco central de letras es un archivo en Google Drive que cada Avivo baja solo. Con el **modo administrador**
puedes publicar, cambiar o quitar letras desde Avivo, sin subir archivos a mano. Todo se guarda en **el mismo archivo
de Drive** (el enlace no cambia) y es gratis: usa un Google Apps Script, sin servidor.

Solo lo necesita quien administra el banco. Las demás iglesias no hacen nada: siguen recibiendo el banco como siempre.

## 1. Crear el Apps Script (una sola vez)

1. Entra a <https://script.google.com> con la cuenta de Google **dueña del archivo del banco**.
2. Pulsa **Novo projeto** (Nuevo proyecto).
3. Borra lo que trae y pega todo el contenido de `scripts/banco-apps-script.gs`. Guarda (Ctrl+S) y ponle un nombre, por ejemplo "Banco Avivo".
4. A la izquierda, **Configurações do projeto** (el engranaje) y abajo **Propriedades do script** → **Adicionar propriedade do script**. Crea dos:
   - `FILE_ID`: el id del archivo del banco en Drive. Es lo que está entre `/d/` y `/view` en su enlace. Para el banco de la INJ: `1ciPvUoJLGwzFDzWCfETIMjcCbIqxViFA`.
   - `ADMIN_KEY`: una clave larga que inventas tú (por ejemplo 20 letras y números al azar). Solo la sabrán los administradores.
5. Arriba a la derecha, **Implantar** → **Nova implantação**.
6. En el engranaje de "Selecionar tipo" elige **App da Web** y configura:
   - **Executar como:** Eu (tu cuenta)
   - **Quem pode acessar:** Qualquer pessoa
7. Pulsa **Implantar**. Google pide **Autorizar acesso**: elige tu cuenta, **Avançado** → **Acessar ... (não seguro)** → **Permitir**. (Es tu propio script; el aviso sale porque no está verificado por Google.)
8. Copia la **URL do app da Web**. Termina en `/exec`.

> Si después cambias el código del script, hay que hacer **Implantar → Gerenciar implantações → editar → Nova versão** para que los cambios valgan. La URL se mantiene.

## 2. Ponerlo en Avivo

1. En Avivo: panel de herramientas → **Banco de letras** → abre **Administrador: publicar o banco**.
2. En **Administrador do banco** pega la **URL del Apps Script** y la **clave** (`ADMIN_KEY`).
3. Pulsa **Probar y guardar**. Debe decir "Conectado: Banco INJ v... · N canciones". Si dice clave incorrecta, revisa `ADMIN_KEY`; si dice que no devolvió datos, revisa que "Quién tiene acceso" sea "Cualquier persona".

La clave queda guardada solo en esa computadora. **No** va en las copias de seguridad `.avivo` ni se muestra de nuevo en pantalla
(el campo queda vacío y dice "Clave guardada"). Para dejar el modo administrador pulsa **Desactivar**.

## 3. Cómo se usa

Con el modo activo, en la lista de **Letras** cada canción muestra:

- **⇪ Publicar en el banco**: en tus letras propias. La letra se sube al banco y se borra tu copia local (así queda una sola, la del banco).
- **⊘ Remover del banco**: en las letras del banco. Se quita para **todas** las iglesias (pide confirmación).

Además:

- **Publicar todas mis letras en el banco**: sube todas tus letras propias de una vez (pide confirmación y muestra cuántas son).
- **Editar una letra del banco** y guardar: en vez de crear una copia solo tuya, la **publica** para todos. Si falla (sin internet, clave mala), se guarda como copia local y Avivo avisa.
  Cambiar solo favorito, fondo o tema no publica nada: eso es de cada iglesia.
- **Borrar una letra del banco**: Avivo pregunta si quieres quitarla del banco para todas las iglesias. Si dices que no, solo se oculta en esta computadora (como siempre).

Las demás iglesias reciben los cambios al abrir Avivo o dentro de las 6 horas siguientes (o con **Actualizar ahora**).

## Cómo funciona por dentro

- El script (`scripts/banco-apps-script.gs`) responde `GET` con datos del banco (sin canciones) y `POST` con `{key, ops}`.
  Las operaciones son `{op:'upsert', song}` y `{op:'delete', id}`. Compara la clave con `ADMIN_KEY`, bloquea el archivo (un administrador a la vez), aplica las operaciones, sube la versión, ordena por título y guarda.
- Un `POST` con `ops` vacío solo comprueba la clave (lo usa "Probar").
- La lógica de aplicar operaciones está en `applyBankOps` (`src/shared/bank.ts`, con pruebas) y copiada en el `.gs`. Si cambias una, cambia la otra.
- Apps Script contesta el `POST` con una redirección a `script.googleusercontent.com`; el servidor de Avivo la sigue solo.
- Rutas del servidor: `GET/POST /api/bank/admin`, `POST /api/bank/publish {ids}`, `POST /api/bank/unpublish {ids}`.

## Problemas comunes

| Mensaje | Causa |
|---|---|
| Chave de administrador incorreta | `ADMIN_KEY` del script distinta a la que pusiste en Avivo |
| O Apps Script não devolveu dados | La implementación no está como "Cualquier persona", o la URL no termina en `/exec` |
| falta FILE_ID | No creaste la propiedad `FILE_ID` en el script |
| Exception: ... DriveApp | No autorizaste el script, o la cuenta que lo implementó no es dueña del archivo |
| demorou demais (30 s) | Google tardó: intenta de nuevo |
