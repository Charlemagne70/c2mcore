/**
 * Lecture des réponses get_kingdom_map de Jeabslist.
 *
 * Jeabslist coupe le texte d'une réponse à 150 000 caractères (« [Truncated … ] ») :
 * le JSON est alors incomplet. On récupère quand même toutes les entités
 * complètes qui précèdent la coupure.
 */

export interface JlMapEntity {
  type: string;
  x: number;
  y: number;
  footprint?: number;
  seen_at?: string;
  alliance_id?: number;
  alliance?: string;
  uid?: number;
  name?: string;
  town_hall_level?: number;
}

export interface JlMapReply {
  kid?: number;
  bound?: number;
  observed_at?: string;
  stale?: boolean;
  count?: number;
  truncated?: boolean;
  entities: JlMapEntity[];
  /** Texte coupé par Jeabslist : il manque des entités. */
  cut: boolean;
}

const ENTITY = /\{"type":"[a-z_]+"(?:[^{}"]|"(?:[^"\\]|\\.)*")*\}/g;

export function parseMapReply(input: unknown): JlMapReply {
  let raw = input;
  // Texte libre (JSON tronqué) : parseToolReply renvoie le « result » MCP brut.
  const content = (raw as { content?: { type: string; text?: string }[] } | null)?.content;
  if (Array.isArray(content)) raw = content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
  if (raw && typeof raw === "object") {
    const o = raw as Partial<JlMapReply>;
    return { ...o, entities: Array.isArray(o.entities) ? o.entities.filter(validEntity) : [], cut: false };
  }
  const text = String(raw ?? "");
  if (/^HTTP \d{3}:/.test(text)) throw new Error(`Carte Jeabslist : ${text.slice(0, 200)}`);
  try {
    const o = JSON.parse(text) as Partial<JlMapReply>;
    return { ...o, entities: (o.entities ?? []).filter(validEntity), cut: false };
  } catch {
    /* texte tronqué : on récupère ce qui est lisible */
  }
  const head = text.slice(0, 1000);
  const num = (k: string) => Number(head.match(new RegExp(`"${k}":(\\d+)`))?.[1]) || undefined;
  const str = (k: string) => head.match(new RegExp(`"${k}":"([^"]*)"`))?.[1];
  const entities: JlMapEntity[] = [];
  for (const m of text.matchAll(ENTITY)) {
    try {
      const e = JSON.parse(m[0]);
      if (validEntity(e)) entities.push(e);
    } catch {
      /* entité coupée */
    }
  }
  return { kid: num("kid"), bound: num("bound"), observed_at: str("observed_at"), stale: /"stale":true/.test(head), truncated: true, entities, cut: true };
}

function validEntity(e: unknown): e is JlMapEntity {
  const o = e as JlMapEntity;
  return !!o && typeof o.type === "string" && Number.isFinite(o.x) && Number.isFinite(o.y);
}
