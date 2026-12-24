const missionSeparator = /\s*(?:[，,；;]|\band\b|\by\b)\s*/iu;

export function splitMissionPhrases(value: string) {
  const source = value.trim();
  if (!source) {
    return [];
  }

  const phrases = source
    .split(missionSeparator)
    .map((item) => item.trim())
    .filter(Boolean)
    .map(startWithCapital);

  return phrases.length >= 2 ? phrases : [source];
}

/**
 * Each phrase stands alone as a pill, so a phrase that was the middle of a
 * sentence ("send workers") starts with a capital like the first one. Scripts
 * without case are left as they are.
 */
function startWithCapital(phrase: string) {
  return phrase.charAt(0).toLocaleUpperCase() + phrase.slice(1);
}
