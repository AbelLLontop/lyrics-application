# Contribuir

Gracias por querer mejorar **Letras sincronizadas**. Unas pautas para que todo encaje:

## Antes de empezar

- Para algo más que un arreglo pequeño, abre primero un *issue* contando qué quieres cambiar y por qué.
- La app es deliberadamente sencilla: una sola pantalla, sin backend, sin cuentas. Las propuestas que
  añadan pasos obligatorios o envíen archivos a un servidor probablemente no encajen.

## Puesta en marcha

```bash
npm install
npm run dev
```

## Antes de abrir un pull request

Todo esto debe pasar (es lo mismo que comprueba la CI):

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

## Convenciones

Las convenciones completas están en [`CLAUDE.md`](CLAUDE.md). Lo esencial:

- **Idioma**: textos visibles en español; nombres de código en inglés.
- **Lógica pura en `src/lib`**, sin React ni DOM, con tests `*.test.ts` al lado. Si cambias el
  marcado, las sílabas, el parseo o la exportación, añade o ajusta sus tests.
- **Tiempos siempre en segundos** (`number`) dentro de la app.
- **Componentes** en `kebab-case.tsx`, exports con nombre, `"use client"` solo donde haga falta.
- **Estilos** con utilidades de Tailwind y los tokens del tema; nada de CSS suelto fuera de
  `globals.css`. No edites `src/components/ui` a mano (se genera con `npx shadcn add`).
- **Accesibilidad**: todo control con `aria-label` y usable con teclado.

## Mensajes de commit

En español, en imperativo y describiendo el cambio («Permitir estirar la duración de una sílaba»).
