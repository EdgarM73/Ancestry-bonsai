/**
 * Die Adresse, wenn sie sich gefahrlos anklicken lässt, sonst undefined. Sie kann aus einer fremden Datei stammen;
 * deshalb gehen nur „http“ und „https“, und ein vorangestellter Benutzername, der einen anderen Rechner vortäuscht, nicht.
 */
export function webLink(text: string | undefined): string | undefined {
  const address = text?.trim() ?? ''
  if (!/^https?:\/\/[^\s/]\S*$/i.test(address)) return undefined
  try {
    const { protocol, username, password, href } = new URL(address)
    return ['http:', 'https:'].includes(protocol) && !username && !password ? href : undefined
  } catch {
    // „URL.canParse“ fehlt älteren Browsern und Handys.
    return undefined
  }
}
