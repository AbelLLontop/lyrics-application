# Contribuir

Gracias por querer mejorar **Letras sincronizadas**. Este es el paso a paso; las convenciones
completas del código están en [`CLAUDE.md`](CLAUDE.md).

## Antes de empezar

- Para algo más que un arreglo pequeño, abre primero un [issue](../../issues/new/choose) contando
  qué quieres cambiar y por qué.
- La app es deliberadamente sencilla: una sola pantalla, sin backend, sin cuentas, y los archivos
  nunca salen del navegador. Las propuestas que añadan pasos obligatorios o envíen archivos a un
  servidor probablemente no encajen.

## Puesta en marcha

Node.js 20.9 o superior (la CI usa la versión de [`.nvmrc`](.nvmrc)).

```bash
npm install
npm run dev        # http://localhost:3000
```

## Flujo de trabajo

Nada se sube directo a `main`: cada cambio va en una rama y entra por pull request.

```bash
git switch main && git pull
git switch -c fix/descripcion-corta
# ... cambios ...
npm run lint && npm run typecheck && npm test && npm run build
git commit -m "fix: conserva las marcas al corregir un verso"
git push -u origin HEAD
gh pr create
```

Prefijos de rama: `feat/`, `fix/`, `docs/`, `refactor/`, `perf/`, `test/`, `ci/`, `chore/`.

El PR se fusiona con **squash**: su título se convierte en el mensaje del commit en `main`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/es/): `tipo: descripción`, con ámbito
opcional (`tipo(ámbito): descripción`). La CI lo comprueba con commitlint en cada commit del PR y en
su título.

- **Tipos**: `feat`, `fix`, `perf`, `refactor`, `style`, `docs`, `test`, `build`, `ci`, `chore`,
  `revert`.
- El prefijo va en inglés (es parte del estándar); la descripción, **en español**, en imperativo,
  en minúscula y sin punto final. Máximo 72 caracteres en el asunto.
- Un commit = un cambio lógico. Si la descripción necesita «y» para unir dos cosas sin relación,
  son dos commits.
- El cuerpo explica **por qué**, no qué (eso ya lo dice el diff). Es obligatorio cuando la causa de
  un bug no se ve en el diff o cuando se eligió una solución entre varias razonables.

```
feat: permite estirar la duración de una sílaba en la onda
fix(karaoke): muestra completas las tildes en el relleno por sílaba
docs: actualiza las capturas del README
```

Ámbitos habituales (opcionales): `editor`, `karaoke`, `lrc`, `export`, `onda`, `ui`, `deps`.

## Verificación

```bash
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm test           # Vitest: la lógica pura de src/lib
npm run build      # build de producción
```

Es lo mismo que corre la CI en cada PR. Si el cambio toca la interfaz, pruébalo en el navegador en
escritorio y en móvil (375 px); si algo no pudiste comprobar, dilo en el PR.

## Lo esencial de las convenciones

- **Idioma**: textos visibles en español; nombres de código en inglés.
- **Lógica pura en `src/lib`**, sin React ni DOM, con tests `*.test.ts` al lado. Si cambias el
  marcado, las sílabas, el parseo o la exportación, añade o ajusta sus tests.
- **Tiempos siempre en segundos** (`number`) dentro de la app.
- **Componentes** en `kebab-case.tsx`, exports con nombre, `"use client"` solo donde haga falta.
- **Estilos** con utilidades de Tailwind y los tokens del tema; nada de CSS suelto fuera de
  `globals.css`. No edites `src/components/ui` a mano (se genera con `npx shadcn add`).
- **Accesibilidad**: todo control con `aria-label` y usable con teclado; animaciones con
  `motion-reduce:`.

## Capturas del README

Están en `docs/screenshots/` y se hacen con audio y letra de demostración generados para ello: nunca
con canciones ni letras con derechos de autor.
