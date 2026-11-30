/**
 * L'interface affiche la réponse de l'agent en texte brut. Si le modèle glisse
 * malgré tout du markdown, on retire les marqueurs les plus courants plutôt que
 * de montrer des astérisques à l'utilisateur. Les URL restent intactes.
 */
export function plainText(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/gs, '$1') // gras
    .replace(/__(.+?)__/gs, '$1')
    .replace(/`([^`]+)`/g, '$1') // code en ligne
    .replace(/^#{1,6}\s+/gm, '') // titres
    .replace(/\*\*/g, ''); // marqueurs orphelins
}
