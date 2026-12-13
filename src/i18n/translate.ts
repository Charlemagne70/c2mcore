/** Dictionnaire d'une langue : texte français -> traduction. */
export type Dict = Readonly<Record<string, string>>;
export type Vars = Record<string, string | number>;
export type T = (text: string, vars?: Vars) => string;

const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s);

/** Traducteur : renvoie la traduction du texte français, sinon le texte lui-même ; « {n} » est remplacé par vars.n. */
export function makeT(dict: Dict): T {
  return (text, vars) => fill(dict[text] ?? text, vars);
}

/**
 * Marque un texte à traduire rangé dans des données (menus, listes) : ne fait
 * rien à l'exécution, mais l'extraction le relève. Traduire au rendu avec t().
 */
export const msg = <S extends string>(text: S): S => text;
