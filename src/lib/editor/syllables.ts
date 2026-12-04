/**
 * Separación en sílabas para español (aproximada para otros idiomas). TypeScript puro.
 *
 * Reglas: las vocales seguidas forman un núcleo (diptongo) salvo dos fuertes juntas (hiato); entre
 * núcleos, una consonante va con la sílaba siguiente; dos se separan salvo los grupos inseparables
 * (bl, br, cl, cr, dr, fl, fr, gl, gr, kl, kr, pl, pr, tr, ch); con tres o más, el grupo final va
 * con la siguiente. Las letras repetidas ("veranooo", "perro") cuentan como una sola, así una vocal
 * alargada queda entera en su sílaba: "quiereeeennee" → "quie", "reeee", "nnee".
 */

const STRONG_VOWELS = new Set([..."aeoáéíóú"]);
const WEAK_VOWELS = new Set([..."iuüy"]);
const CLUSTER_FIRST = new Set([..."pbcfgkdt"]);

interface Unit {
  /** Texto original (puede ser una letra repetida: "eeee", "rr"). */
  text: string;
  letter: string;
  vowel: boolean;
}

function isLetter(char: string): boolean {
  return /\p{L}/u.test(char);
}

function isVowelLetter(letter: string): boolean {
  return STRONG_VOWELS.has(letter) || WEAK_VOWELS.has(letter);
}

/** Agrupa letras repetidas y decide qué es vocal (con los casos de "qu", "gue/gui" e "y"). */
function toUnits(core: string): Unit[] {
  const units: Unit[] = [];
  for (const char of core) {
    const letter = char.toLowerCase();
    const last = units[units.length - 1];
    if (last && last.letter === letter && isLetter(char)) last.text += char;
    else units.push({ text: char, letter, vowel: false });
  }
  // "qu" y "gue/gui": la u no suena; se une a la consonante como un solo sonido.
  for (let i = units.length - 1; i > 0; i--) {
    const prev = units[i - 1].letter;
    const next = units[i + 1]?.letter ?? "";
    if (units[i].text.toLowerCase() === "u" && (prev === "q" || (prev === "g" && "eiéí".includes(next) && next !== ""))) {
      units[i - 1].text += units[i].text;
      units.splice(i, 1);
    }
  }
  units.forEach((unit, i) => {
    const next = units[i + 1];
    if (!isLetter(unit.letter) || !isVowelLetter(unit.letter)) return;
    if (unit.letter === "y") {
      // La "y" es vocal al final o entre consonantes ("hoy", "muy", "y"); ante vocal es consonante.
      unit.vowel = !next || !isVowelLetter(next.letter);
      return;
    }
    unit.vowel = true;
  });
  return units;
}

const isStrong = (unit: Unit) => STRONG_VOWELS.has(unit.letter);

/** ¿Van juntas en la misma sílaba estas dos consonantes ("bl", "tr", "ch"…)? */
function isCluster(a: Unit, b: Unit): boolean {
  if (a.text.length > 1 || b.text.length > 1) return false;
  if (a.letter === "c" && b.letter === "h") return true;
  if (!CLUSTER_FIRST.has(a.letter)) return false;
  if (b.letter === "r") return true;
  return b.letter === "l" && a.letter !== "d" && a.letter !== "t";
}

/**
 * Sílabas de una palabra. Conserva el texto exacto: `splitSyllables(w).join("") === w`, incluidos
 * los signos ("(contra" → "(con", "tra") y el espacio final, que queda en la última sílaba.
 */
export function splitSyllables(word: string): string[] {
  const core = word.trimEnd();
  const trailing = word.slice(core.length);
  const units = toUnits(core);

  // Núcleos vocálicos: índices [inicio, fin] de vocales seguidas, cortando en los hiatos.
  const nuclei: Array<[number, number]> = [];
  units.forEach((unit, i) => {
    if (!unit.vowel) return;
    const last = nuclei[nuclei.length - 1];
    const joins = last && last[1] === i - 1 && !(isStrong(units[i - 1]) && isStrong(unit));
    if (joins) last[1] = i;
    else nuclei.push([i, i]);
  });
  if (nuclei.length < 2) return [word];

  // Dónde empieza cada sílaba a partir de la segunda.
  const starts: number[] = [];
  for (let n = 1; n < nuclei.length; n++) {
    const from = nuclei[n - 1][1] + 1;
    const to = nuclei[n][0];
    const consonants = units.slice(from, to).filter((u) => isLetter(u.letter));
    const count = consonants.length;
    let start: number;
    if (count === 0) start = to;
    else if (count === 1) start = to - 1;
    else if (count === 2) start = isCluster(consonants[0], consonants[1]) ? to - 2 : to - 1;
    else start = isCluster(consonants[count - 2], consonants[count - 1]) ? to - 2 : to - 1;
    // Signos entre medias (apóstrofos, guiones) se quedan con la sílaba anterior.
    while (start < to && !isLetter(units[start].letter)) start++;
    starts.push(start);
  }

  const syllables: string[] = [];
  let begin = 0;
  for (const start of [...starts, units.length]) {
    syllables.push(
      units
        .slice(begin, start)
        .map((u) => u.text)
        .join(""),
    );
    begin = start;
  }
  syllables[syllables.length - 1] += trailing;
  return syllables.filter(Boolean);
}
