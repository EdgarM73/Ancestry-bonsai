import { Server as McpServer } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema, type Tool } from '@modelcontextprotocol/sdk/types.js'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { filterPeople, sortPeople } from '../shared/person-search'
import type { Person, Relationship } from '../shared/types'
import { describePartnership, describePerson, summarize } from './ai-changes'
import { ProposalError, proposalSchema } from './ai-proposal'

export const maxResults = 25
export const maxAiRequestBytes = 5 * 1024 * 1024

const idSchema = { type: 'string', description: 'Die „id“ aus personen_suchen' }

/** Ändern nichts; dieselben für Desktop-App und Server. */
export const readTools: Tool[] = [
  {
    name: 'personen_suchen',
    description: 'Sucht vorhandene Personen nach Namen, Geburtsort und Geburtsdatum. Jedes Suchwort muss vorkommen; '
      + `Wortteile genügen. Liefert höchstens ${maxResults} Personen. Private Personen fehlen.`,
    inputSchema: {
      type: 'object' as const,
      properties: { suche: { type: 'string', description: 'z. B. „Müller Ulm“' } },
      required: ['suche'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'person_lesen',
    description: 'Liefert alle Angaben zu einer Person mit Eltern, Kindern und Partnern.',
    inputSchema: { type: 'object' as const, properties: { id: idSchema }, required: ['id'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }
]

export const proposeTool: Tool = {
  name: 'import_vorschlagen',
  description: 'Schlägt neue Personen und Beziehungen vor. Gespeichert wird erst, wenn der Benutzer den Vorschlag in der '
    + 'App prüft und bestätigt. Bitte ein Dokument in einem einzigen Aufruf senden.',
  inputSchema: proposalSchema,
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
}

/** „people“ enthält nie private Personen. Beziehungen zu fehlenden Personen führen nur zum Hinweis auf Verborgenes. */
export function answerReadTool(
  name: string, input: Record<string, unknown>, people: Person[], relationships: Relationship[]
): unknown {
  switch (name) {
    case 'personen_suchen': {
      const query = typeof input['suche'] === 'string' ? input['suche'].trim() : ''
      if (!query) throw new ProposalError('„suche“ fehlt.')
      const found = sortPeople(filterPeople(people, query), 'lastName')
      return { treffer: found.length, personen: found.slice(0, maxResults).map(summarize) }
    }
    case 'person_lesen': return readPerson(input['id'], people, relationships)
    default: throw new ProposalError('Dieses Werkzeug gibt es nicht.')
  }
}

function readPerson(id: unknown, people: Person[], relationships: Relationship[]): unknown {
  const byId = new Map(people.map((person) => [person.id, person]))
  const person = typeof id === 'string' ? byId.get(id) : undefined
  if (!person) throw new ProposalError('Diese Person gibt es nicht. Bitte zuerst mit personen_suchen suchen.')
  let hidden = 0
  const related = <T,>(matches: Relationship[], otherId: (link: Relationship) => string, more: (link: Relationship) => T) =>
    matches.flatMap((link) => {
      const other = byId.get(otherId(link))
      if (!other) hidden++
      return other ? [{ ...summarize(other), beziehung: link.id, ...more(link) }] : []
    })
  const kind = ({ type }: Relationship) => ({
    art: type === 'adoptive_parent_child' ? 'adoptiv' : type === 'foster_parent_child' ? 'pflege' : 'leiblich'
  })
  const parentLinks = relationships.filter(({ type }) => type !== 'partner')
  const result = {
    ...describePerson(person),
    eltern: related(parentLinks.filter((link) => link.toPersonId === person.id), (link) => link.fromPersonId, kind),
    kinder: related(parentLinks.filter((link) => link.fromPersonId === person.id), (link) => link.toPersonId, kind),
    partner: related(
      relationships.filter((link) => link.type === 'partner' && [link.fromPersonId, link.toPersonId].includes(person.id)),
      (link) => link.fromPersonId === person.id ? link.toPersonId : link.fromPersonId,
      describePartnership)
  }
  return { ...result, ...(hidden > 0 ? { hinweis: 'Weitere Angehörige sind als privat gekennzeichnet und fehlen hier.' } : {}) }
}

export interface McpOffer {
  version: string
  instructions: string
  tools: Tool[]
  call: (name: string, input: Record<string, unknown>) => unknown
  /** Alles außer „ProposalError“; das Programm erfährt davon keine Einzelheiten. */
  onFailure: (error: unknown) => void
}

/** Ohne Sitzung: Jede Anfrage steht für sich, ein Neustart stört das KI-Programm nicht. */
export async function answerMcp(
  request: IncomingMessage, response: ServerResponse, body: unknown, offer: McpOffer
): Promise<void> {
  const server = new McpServer(
    { name: 'ancestry-bonsai', title: 'Ancestry Bonsai', version: offer.version },
    { capabilities: { tools: {} }, instructions: offer.instructions })
  server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: offer.tools }))
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const result = await offer.call(params.name, params.arguments ?? {})
      return { content: [{ type: 'text', text: JSON.stringify(result) }] }
    } catch (error) {
      const isMistake = error instanceof ProposalError
      if (!isMistake) offer.onFailure(error)
      return {
        isError: true, content: [{ type: 'text', text: isMistake ? error.message : 'In der App ist ein Fehler aufgetreten.' }]
      }
    }
  })
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  response.on('close', () => void server.close().catch(() => undefined))
  await server.connect(transport)
  await transport.handleRequest(request, response, body)
}
