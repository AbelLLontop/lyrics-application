// Conventional Commits, sin reglas propias: el ámbito es libre y opcional.
// Lo comprueba la CI sobre los commits de cada pull request y sobre su título
// (.github/workflows/ci.yml). No hay hook local a propósito: un hook lento se
// acaba saltando con --no-verify y la puerta real es el pull request.
const config = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    // El cuerpo y el pie a veces llevan rutas o salidas de comandos largas.
    "body-max-line-length": [0, "always"],
    "footer-max-line-length": [0, "always"],
  },
};

export default config;
