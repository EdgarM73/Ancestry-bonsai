import type { ChainStep, KinWay, Origin } from './kin-ways'
import { displayName } from './person-name'
import type { Person } from './types'

export interface KinNames {
  person: (id: string) => Person
  parentsByBirth: (id: string) => string[]
  originOf: (parentId: string, childId: string) => Origin
}

export interface KinDescription {
  /** Zum Beispiel „Onkel 2. Grades“. */
  title: string
  sentence: string
  explanation?: string
}

type Gender = 'male' | 'female' | 'neutral'

/** Ein Hauptwort mit allem, was sein Fall ändert. */
interface Noun {
  text: string
  /** Fehlt bei „Cousin oder Cousine“; dort steht kein Artikel. */
  article?: 'der' | 'die' | 'das'
  /** „der Vater“, aber „ein Großvater“. */
  definite?: boolean
  /** Ab dem dritten „Ur“: „3-facher Urgroßvater“. */
  fold?: number
  /** Folgt unverändert, zum Beispiel „ 2. Grades“. */
  suffix?: string
  /** Für „Onkel oder Tante“. */
  other?: Noun
}

const genderOf = ({ sex }: Person): Gender => sex === 'M' ? 'male' : sex === 'F' ? 'female' : 'neutral'

function pick(gender: Gender, male: string, female: string, neutral: Noun | null, more: Partial<Noun> = {}): Noun {
  const [man, woman]: Noun[] = [{ text: male, article: 'der', ...more }, { text: female, article: 'die', ...more }]
  if (gender === 'male') return man
  if (gender === 'female') return woman
  if (neutral) return { ...more, ...neutral }
  // Der Grad gilt für beide Wörter und steht nur einmal.
  return { ...man, article: undefined, suffix: undefined, other: { ...woman, article: undefined, suffix: undefined }, ...(more.suffix && { suffix: more.suffix }) }
}

const endings = { nominative: { der: 'r', die: '', das: 's' }, dative: { der: 'n', die: 'n', das: 'n' } } as const

function plain(noun: Noun, form: 'nominative' | 'dative' = 'nominative'): string {
  const one = ({ text, fold, article }: Noun, kind: 'der' | 'die' | 'das'): string => {
    const word = form === 'dative' ? text.replace(/effe$/, 'effen') : text
    return fold ? `${fold}-fache${endings[form][article ?? kind]} ${word}` : word
  }
  return `${one(noun, 'der')}${noun.other ? ` oder ${one(noun.other, 'die')}` : ''}${noun.suffix ?? ''}`
}

/** „der Vater“, „ein Onkel“, „Onkel oder Tante“. */
function withArticle(noun: Noun, form: 'nominative' | 'dative' = 'nominative'): string {
  const { article, definite } = noun
  if (!article) return plain(noun, form)
  const word = form === 'nominative'
    ? definite ? article : article === 'die' ? 'eine' : 'ein'
    : definite ? (article === 'die' ? 'der' : 'dem') : article === 'die' ? 'einer' : 'einem'
  return `${word} ${plain(noun, form)}`
}

/** Vorsilbe je Abstand in Generationen: nichts, „Groß“, „Urgroß“, „Ururgroß“, danach gezählt. */
function prefixed(distance: number, plainWord: string, great: (word: string) => string): { word: string; fold?: number } {
  if (distance === 1) return { word: plainWord }
  const ur = distance - 2
  const word = great(plainWord)
  const lower = word.charAt(0).toLowerCase() + word.slice(1)
  if (ur === 0) return { word }
  return ur <= 2 ? { word: ur === 1 ? `Ur${lower}` : `Urur${lower}` } : { word: `Ur${lower}`, fold: ur }
}

const greatWord = (word: string): string => `Groß${word.charAt(0).toLowerCase()}${word.slice(1)}`

function distant(gender: Gender, distance: number, words: [string, string], suffix?: string): Noun {
  const [male, female] = words.map((word) => prefixed(distance, word, greatWord))
  return pick(gender, male.word, female.word, null, { fold: male.fold, suffix })
}

/** Was jemand ist, der „second“ Generationen unter dem Vorfahren steht, für jemanden „first“ Generationen darunter. */
function bloodNoun(first: number, second: number, gender: Gender, half = false): Noun {
  if (second === 0) {
    if (first === 1) return pick(gender, 'Vater', 'Mutter', { text: 'Elternteil', article: 'der' }, { definite: gender !== 'neutral' })
    const [male, female, neutral] = ['Vater', 'Mutter', 'Elternteil'].map((word) => prefixed(first, word, greatWord))
    return pick(gender, male.word, female.word, { text: neutral.word, article: 'der' }, { fold: male.fold })
  }
  if (first === 0) {
    if (second === 1) return pick(gender, 'Sohn', 'Tochter', { text: 'Kind', article: 'das' })
    const [male, female, neutral] = ['Enkel', 'Enkelin', 'Enkelkind'].map((word) => prefixed(second, word, () => word))
    return pick(gender, male.word, female.word, { text: neutral.word, article: 'das' }, { fold: male.fold })
  }
  if (first === 1 && second === 1) {
    return half ? pick(gender, 'Halbbruder', 'Halbschwester', null) : pick(gender, 'Bruder', 'Schwester', null)
  }
  const degree = Math.min(first, second)
  if (first === second) return pick(gender, 'Cousin', 'Cousine', null, { suffix: degree > 2 ? ` ${degree - 1}. Grades` : undefined })
  return distant(gender, Math.abs(first - second), first > second ? ['Onkel', 'Tante'] : ['Neffe', 'Nichte'],
    degree > 1 ? ` ${degree}. Grades` : undefined)
}

const directPrefix: Record<Origin, string> = { birth: '', adoptive: 'Adoptiv', foster: 'Pflege' }
const via: Record<Origin, string> = { birth: '', adoptive: 'über Adoption', foster: 'über Pflegefamilie' }

const compound = (prefix: string, noun: Noun): Noun =>
  ({ ...noun, text: prefix + noun.text.charAt(0).toLowerCase() + noun.text.slice(1) })

/** Elternteil oder Kind, bei Adoption und Pflege mit der passenden Vorsilbe. */
function directNoun(kind: 'parent' | 'child', gender: Gender, origin: Origin): Noun {
  const noun = kind === 'parent' ? bloodNoun(1, 0, gender) : bloodNoun(0, 1, gender)
  return origin === 'birth' ? noun : compound(directPrefix[origin], noun)
}

function partnerNoun(gender: Gender, married: boolean): Noun {
  return married ? pick(gender, 'Ehemann', 'Ehefrau', { text: 'Ehepartner', article: 'der' }, { definite: true })
    : pick(gender, 'Partner', 'Partnerin', null, { definite: true })
}

/** Bezeichnungen für Angeheiratete; alles andere wird umschrieben. */
function inLawNoun(first: number, second: number, side: 'first' | 'second', gender: Gender): Noun | undefined {
  if (first === 1 && second === 1) return pick(gender, 'Schwager', 'Schwägerin', null)
  if (first + second !== 1) return undefined
  const noun = { ...bloodNoun(first, second, gender), definite: false }
  // Eltern des Partners und Partner der Kinder heißen „Schwieger…“, die umgekehrten „Stief…“.
  return compound((second === 0) === (side === 'first') ? 'Schwieger' : 'Stief', noun)
}

/** Nennt, was die zweite Person für die erste ist. */
export function describeWay(way: KinWay, firstId: string, secondId: string, names: KinNames): KinDescription {
  const { first, second, ancestors, origin, partner } = way
  const [up, down] = [first.length, second.length]
  const name = (id: string): string => displayName(names.person(id))
  const gender = (id: string): Gender => genderOf(names.person(id))
  const notes = (...texts: Array<string | false | undefined>): string => {
    const shown = texts.filter(Boolean)
    return shown.length > 0 ? ` (${shown.join(', ')})` : ''
  }

  if (partner) {
    const ended = partner.ended && 'frühere Partnerschaft'
    if (up + down === 0) {
      const noun = partnerNoun(gender(secondId), partner.married)
      return { title: plain(noun), sentence: `${name(secondId)} ist ${withArticle(noun)} von ${name(firstId)}${notes(ended)}.` }
    }
    const noun = inLawNoun(up, down, partner.side, gender(secondId))
    if (noun) {
      return {
        title: [plain(noun), via[origin]].filter(Boolean).join(' '),
        sentence: `${name(secondId)} ist ${withArticle(noun)} von ${name(firstId)}${notes(via[origin], ended)}.`
      }
    }
    // Wer zwischen den beiden steht: der Partner der angeheirateten Person.
    const middleId = partner.side === 'first' ? first[0] ?? ancestors[0] : second[0] ?? ancestors[0]
    const blood = bloodNoun(up, down, gender(partner.side === 'first' ? secondId : middleId))
    const married = partnerNoun(gender(partner.side === 'first' ? middleId : secondId), partner.married)
    const [near, far] = partner.side === 'first' ? [blood, married] : [married, blood]
    return {
      title: `${plain(near)} von ${name(middleId)}`,
      sentence: `${name(secondId)} ist ${withArticle(near)} von ${name(middleId)}, ${withArticle(far, 'dative')} von ${name(firstId)}`
        + `${notes(via[origin], ended)}.`
    }
  }

  const siblings = up === 1 && down === 1 && origin === 'birth'
  const [firstParents, secondParents] = siblings ? [names.parentsByBirth(firstId), names.parentsByBirth(secondId)] : [[], []]
  const complete = firstParents.length > 1 && secondParents.length > 1
  const single = siblings && ancestors.length === 1
  const direct = up + down === 1
  const noun = direct ? directNoun(up === 1 ? 'parent' : 'child', gender(secondId), origin)
    : bloodNoun(up, down, gender(secondId), single && complete)
  const note = direct ? '' : via[origin]

  let explanation: string | undefined
  if (single && !complete) {
    const parent = bloodNoun(1, 0, gender(ancestors[0]))
    explanation = `Gemeinsam erfasst ist nur ${withArticle(parent)}, ${name(ancestors[0])}. Ob es Halbgeschwister sind, ist offen.`
  } else if (Math.min(up, down) > 1 && Math.max(up, down) > 2) {
    const degree = Math.min(up, down)
    if (up === down) {
      explanation = `Die gemeinsamen Vorfahren stehen bei beiden ${up} Generationen höher.`
    } else if (up > down) {
      const middleId = first[up - down]
      const parent = up - down === 1 ? directNoun('parent', gender(middleId), names.originOf(middleId, firstId))
        : bloodNoun(up - down, 0, gender(middleId))
      explanation = `${name(secondId)} ist ${withArticle(bloodNoun(degree, degree, gender(secondId)))} von ${name(middleId)}, `
        + `${withArticle(parent, 'dative')} von ${name(firstId)}.`
    } else {
      const middleId = second[down - up]
      const child = down - up === 1 ? directNoun('child', gender(secondId), names.originOf(middleId, secondId))
        : bloodNoun(0, down - up, gender(secondId))
      explanation = `${name(secondId)} ist ${withArticle(child)} von ${name(middleId)}, `
        + `${withArticle(bloodNoun(degree, degree, gender(middleId)), 'dative')} von ${name(firstId)}.`
    }
  }
  return {
    title: [plain(noun), note].filter(Boolean).join(' '),
    sentence: `${name(secondId)} ist ${withArticle(noun)} von ${name(firstId)}${notes(note)}.`,
    explanation
  }
}

/** Zum Beispiel „Tochter von Uwe“. */
export function describeChainStep({ personId, relation }: ChainStep, previousId: string, names: KinNames): string {
  const gender = genderOf(names.person(personId))
  const noun = relation === 'partner' ? partnerNoun(gender, false)
    : relation === 'parent' ? directNoun('parent', gender, names.originOf(personId, previousId))
    : directNoun('child', gender, names.originOf(previousId, personId))
  return `${plain(noun)} von ${displayName(names.person(previousId))}`
}
