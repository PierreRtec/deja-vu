// Harness recall@k pur : aucune dépendance DB ni LLM. Le retriever est injecté,
// ce qui permet de mesurer le même protocole sur le full-text nu (baseline) ou
// sur l'agent, et de tester cette fonction sans réseau.

export interface EvalCase {
  id: number | string;
  queryText: string;
  targetUrl: string;
}

/** Rend les URL candidates ORDONNÉES (meilleure d'abord) pour une requête. */
export type Retriever = (query: string, k: number) => Promise<string[]>;

export interface CaseResult {
  id: number | string;
  queryText: string;
  targetUrl: string;
  rank: number | null; // position 1-indexée de la cible, null si absente du top-maxK
}

export interface RecallReport {
  k: number;
  hits: number;
  total: number;
  recall: number; // hits / total, dans [0, 1]
}

export interface EvalOutcome {
  results: CaseResult[];
  reports: RecallReport[];
}

export async function evalRecall(
  cases: EvalCase[],
  retrieve: Retriever,
  ks: number[] = [1, 3, 5, 10],
  concurrency = 1,
): Promise<EvalOutcome> {
  const maxK = Math.max(...ks);
  const results: CaseResult[] = new Array(cases.length);
  let next = 0;
  async function worker() {
    while (next < cases.length) {
      const i = next++;
      const c = cases[i]!;
      const idx = (await retrieve(c.queryText, maxK)).indexOf(c.targetUrl);
      results[i] = {
        id: c.id,
        queryText: c.queryText,
        targetUrl: c.targetUrl,
        rank: idx === -1 ? null : idx + 1,
      };
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  const reports = ks.map((k) => {
    const hits = results.filter((r) => r.rank !== null && r.rank <= k).length;
    return { k, hits, total: cases.length, recall: cases.length ? hits / cases.length : 0 };
  });
  return { results, reports };
}
