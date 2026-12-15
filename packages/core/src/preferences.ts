// Only direct statements from the task author can create a preference.
export function statedPreference(prompt: string): string | undefined {
  const [statement] = prompt.trim().split(/(?<=[.!?])\s+|\r?\n/u, 1);
  if (/[?¿]/.test(statement)) return;
  const reminder =
    /^(?:remember that|please remember that|recuerda que|recuerda siempre que|acu[eé]rdate (?:de )?que)\s+(.+)$/iu.exec(
      statement,
    );
  if (reminder) return reminder[1].trim();

  const personalPreference =
    /^(?:i prefer|i like (?:it when you|when you|you to)|i would like you to always|my preference is|me gusta (?:que|cuando)|prefiero|mi preferencia es)\s+\S/iu;
  const standingRequest =
    /^(?:from now on|de ahora en adelante|a partir de ahora)[,:]?\s+\S/iu;
  if (personalPreference.test(statement) || standingRequest.test(statement))
    return statement;
}
