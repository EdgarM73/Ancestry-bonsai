import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  assertPictureList, copyRestoredPictures, pictureListName, restoredFolderName, restorePictures, storedName, storePictures, type FindFile, type PictureList
} from './media-backup'
import { openDatabase } from './database'
import { linkMedia, listStoredMedia, saveMedia } from './media-db'
import { findMediaFile } from './media-files'
import { saveSource } from './source-db'

const directories: string[] = []
const temporaryDirectory = (): string => {
  const directory = mkdtempSync(join(tmpdir(), 'ancestry-pictures-test-'))
  directories.push(directory)
  return directory
}
const write = (path: string, content: string): string => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
  return path
}
const find: FindFile = (medium) => findMediaFile(medium, {})

/** Zwei verschiedene Bilder gleichen Namens und ein drittes mit dem Inhalt des ersten. */
function sample(): { root: string; media: Array<{ id: string; title: string; file: string }> } {
  const root = temporaryDirectory()
  return {
    root,
    media: [
      { id: 'a', title: 'A', file: write(join(root, 'a', 'foto.jpg'), 'eins') },
      { id: 'b', title: 'B', file: write(join(root, 'b', 'foto.jpg'), 'zwei') },
      { id: 'c', title: 'C', file: write(join(root, 'c', 'FOTO.JPG'), 'eins') }
    ]
  }
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('Bilder sichern', () => {
  it('sichert auch ein Bild, das nur an einer Quelle hängt', async () => {
    const root = temporaryDirectory()
    const database = openDatabase(':memory:')
    const { id } = saveMedia(database, { id: '', title: 'Scan', file: write(join(root, 'a', 'scan.jpg'), 'eins') })
    linkMedia(database, { mediaId: id, sourceId: saveSource(database, { id: '', title: 'Kirchenbuch' }).id })
    const media = listStoredMedia(database)
    database.close()
    const { list } = await storePictures(media, find, join(root, 'ziel'))
    expect(list.pictures).toMatchObject([{ mediaId: id, name: 'scan.jpg' }])
    expect(readFileSync(join(root, 'ziel', 'scan.jpg'), 'utf8')).toBe('eins')
  })

  it('sichert gleichnamige Dateien mit verschiedenem Inhalt getrennt', async () => {
    const { root, media } = sample()
    const folder = join(root, 'ziel')
    const { list, missing, problem } = await storePictures(media, find, folder)
    expect(list.pictures.map(({ name }) => name)).toEqual(['foto.jpg', 'foto (2).jpg', 'foto.jpg'])
    expect(list.pictures[1]).toEqual({
      mediaId: 'b', file: media[1].file, name: 'foto (2).jpg', size: 4,
      sha256: expect.stringMatching(/^[0-9a-f]{64}$/)
    })
    expect(readFileSync(join(folder, 'foto.jpg'), 'utf8')).toBe('eins')
    expect(readFileSync(join(folder, 'foto (2).jpg'), 'utf8')).toBe('zwei')
    expect(readdirSync(folder)).toHaveLength(2)
    expect([missing, problem]).toEqual([[], undefined])
    expect(() => assertPictureList(list)).not.toThrow()
  })

  it('kopiert beim zweiten Mal nichts erneut', async () => {
    const { root, media } = sample()
    const folder = join(root, 'ziel')
    const first = await storePictures(media, find, folder)
    const times = (): number[] => readdirSync(folder).map((name) => statSync(join(folder, name)).mtimeMs)
    const before = times()
    expect(await storePictures(media, find, folder)).toEqual(first)
    expect(times()).toEqual(before)
  })

  it('ersetzt eine veränderte Datei im Ordner nicht, sondern legt eine weitere daneben', async () => {
    const { root, media } = sample()
    const folder = join(root, 'ziel')
    write(join(folder, 'foto.jpg'), 'fremd')
    const { list } = await storePictures(media.slice(0, 1), find, folder)
    expect(list.pictures[0].name).toBe('foto (2).jpg')
    expect(readFileSync(join(folder, 'foto.jpg'), 'utf8')).toBe('fremd')
  })

  it('nennt fehlende Dateien und solche im Netzwerk oder Internet', async () => {
    const folder = join(temporaryDirectory(), 'ziel')
    const { list, missing } = await storePictures([
      { id: '1', title: 'Netz', file: '//rechner/bild.jpg' },
      { id: '2', title: 'Web', file: 'https://example.org/bild.jpg' },
      { id: '3', title: 'Weg', file: 'fehlt.jpg' },
      { id: '4', title: '', file: 'ohne-titel.jpg' }
    ], find, folder)
    expect(missing).toEqual(['Netz', 'Web', 'Weg', 'ohne-titel.jpg'])
    expect(list).toEqual({ format: 1, pictures: [] })
  })

  it('macht Namen auf jedem System brauchbar', () => {
    expect(['a:b?.jpg', 'CON.png', 'ende. ', '', '..', 'Bilder.json', 'x.teil'].map(storedName))
      .toEqual(['a_b_.jpg', '_CON.png', 'ende', 'Datei', 'Datei', '_Bilder.json', 'x.teil_'])
    const long = storedName(`${'ä'.repeat(300)}.jpg`)
    expect(long).toMatch(/^ä+\.jpg$/)
    expect(Buffer.byteLength(long)).toBeLessThan(240)
  })

  it('kürzt lange Namen so, dass die Liste sie wieder annimmt', async () => {
    const root = temporaryDirectory()
    const name = `${'x'.repeat(54)}. Abschrift aus dem Kirchenbuch`
    expect(storedName(storedName(name))).toBe(storedName(name))
    const { list } = await storePictures([{ id: 'a', title: 'A', file: write(join(root, name), 'eins') }], find, join(root, 'ziel'))
    expect(list.pictures).toHaveLength(1)
    expect(() => assertPictureList(list)).not.toThrow()
  })

  it('führt nach einem Schreibfehler weiter auf, was schon im Ordner liegt', async () => {
    const { root, media } = sample()
    const folder = join(root, 'ziel')
    await storePictures(media, find, folder)
    const fresh = { id: 'neu', title: 'Neu', file: write(join(root, 'neu.jpg'), 'neu') }
    // An dieser Stelle lässt sich nicht schreiben, wie bei einem vollen Datenträger.
    mkdirSync(join(folder, 'neu.jpg.teil'))
    const { list, missing, problem } = await storePictures([fresh, ...media, { id: 'weg', title: 'Weg', file: join(root, 'weg.jpg') }], find, folder)
    expect(list.pictures.map(({ mediaId }) => mediaId)).toEqual(['a', 'b', 'c'])
    expect(missing).toEqual(['Weg'])
    expect(problem).toContain('nicht vollständig')
  })

  it('meldet einen Fehler beim Schreiben, ohne abzubrechen', async () => {
    const { root, media } = sample()
    const folder = write(join(root, 'ziel'), 'eine Datei')
    const { list, problem } = await storePictures(media, find, folder)
    expect(problem).toBe('Die Bilder konnten nicht vollständig gesichert werden. Ist genug Platz frei?')
    expect(list.pictures).toEqual([])
  })
})

describe('Liste der Bilder', () => {
  const entry = { mediaId: 'a', file: 'x.jpg', name: 'x.jpg', size: 1, sha256: 'a'.repeat(64) }
  const listOf = (change: object): unknown => ({ format: 1, pictures: [{ ...entry, ...change }] })

  it('nimmt gültige Einträge an', () => {
    expect(() => assertPictureList(listOf({}))).not.toThrow()
  })

  it.each([
    ...['../x.jpg', 'a/b.jpg', 'a\\b.jpg', 'C:x.jpg', '..', '', pictureListName, 7].map((name) => ({ name })),
    { sha256: 'a'.repeat(63) }, { sha256: 'g'.repeat(64) }, { size: -1 }, { mediaId: 1 }, { file: null }
  ])('lehnt %j ab', (change) => {
    expect(() => assertPictureList(listOf(change))).toThrow('Die Liste der Bilder in dieser Sicherung ist unbrauchbar.')
  })

  it.each([null, [], { format: 2, pictures: [] }, { format: 1 }, { format: 1, pictures: [null] }])(
    'lehnt %j als Liste ab', (list) => {
      expect(() => assertPictureList(list)).toThrow('unbrauchbar')
    })
})

describe('Wiederhergestellte Bilder', () => {
  const restoredWith = (pictures: Array<Partial<PictureList['pictures'][number]>>): string => {
    const folder = temporaryDirectory()
    write(join(folder, 'wieder.jpg'), 'wiederhergestellt')
    write(join(folder, pictureListName), JSON.stringify({
      format: 1, pictures: pictures.map((entry) => ({ name: 'wieder.jpg', size: 17, sha256: 'a'.repeat(64), ...entry }))
    }))
    return folder
  }

  it('gehen vor dem Medienordner, aber nicht vor dem eigenen vollständigen Pfad', async () => {
    const folder = temporaryDirectory()
    const own = write(join(folder, 'foto.jpg'), 'eigen')
    const restored = restoredWith([{ mediaId: 'a', file: 'foto.jpg' }, { mediaId: 'b', file: own }])
    const found = { path: join(restored, 'wieder.jpg'), size: 17 }
    expect(await findMediaFile({ id: 'a', file: 'foto.jpg' }, { folder, restored })).toEqual(found)
    expect(await findMediaFile({ id: 'b', file: own }, { folder, restored })).toEqual({ path: own, size: 5 })
    // Auf dem Server zählt der eigene Pfad nie.
    expect(await findMediaFile({ id: 'b', file: own }, { folder, restored, onlyFolder: true })).toEqual(found)
  })

  it('zählen nicht mehr, sobald das Medium auf eine andere Datei zeigt', async () => {
    const restored = restoredWith([{ mediaId: 'a', file: 'foto.jpg' }])
    expect(await findMediaFile({ id: 'a', file: 'neu.jpg' }, { restored })).toEqual({ problem: 'Die Datei wurde nicht gefunden.' })
    expect(await findMediaFile({ id: 'b', file: 'foto.jpg' }, { restored })).toHaveProperty('problem')
  })

  it('führen nie aus dem Ordner hinaus', async () => {
    const restored = restoredWith([{ mediaId: 'a', file: 'foto.jpg', name: '../geheim.txt' }])
    write(join(dirname(restored), 'geheim.txt'), 'geheim')
    try {
      expect(await findMediaFile({ id: 'a', file: 'foto.jpg' }, { restored })).toHaveProperty('problem')
    } finally {
      rmSync(join(dirname(restored), 'geheim.txt'))
    }
  })
})

describe('Bilder zurückholen', () => {
  /** Gesicherte Bilder, deren Originale es nicht mehr gibt. */
  async function backedUp(): Promise<{ list: PictureList; source: string; target: string; find: FindFile; media: ReturnType<typeof sample>['media'] }> {
    const { root, media } = sample()
    const source = join(root, 'ziel')
    const { list } = await storePictures(media, find, source)
    for (const { file } of media) rmSync(file)
    const target = join(root, 'wieder')
    return { list, source, target, media, find: (medium) => findMediaFile(medium, { restored: target }) }
  }
  const contentOf = async (medium: { id: string; file: string }, lookUp: FindFile): Promise<string> => {
    const found = await lookUp(medium)
    return 'path' in found ? readFileSync(found.path, 'utf8') : found.problem
  }

  it('gibt jedem Medium sein Bild zurück, auch bei gleichen Namen', async () => {
    const { list, source, target, find, media } = await backedUp()
    expect(await restorePictures(list, source, target, find)).toEqual({ restored: 3, missing: 0 })
    expect(await Promise.all(media.map((medium) => contentOf(medium, find)))).toEqual(['eins', 'zwei', 'eins'])
    expect(readdirSync(target).sort()).toEqual([pictureListName, 'foto (2).jpg', 'foto.jpg'].sort())
  })

  it('holt nicht, was schon mit gleichem Inhalt da ist', async () => {
    const { list, source, target, find, media } = await backedUp()
    write(media[0].file, 'eins')
    write(media[1].file, 'anderes')
    write(media[2].file, 'eins')
    expect(await restorePictures(list, source, target, find)).toEqual({ restored: 1, missing: 0 })
    expect(readFileSync(join(target, 'foto (2).jpg'), 'utf8')).toBe('zwei')
    rmSync(target, { recursive: true })
    write(media[1].file, 'zwei')
    expect(await restorePictures(list, source, target, find)).toEqual({ restored: 0, missing: 0 })
    expect(existsSync(target)).toBe(false)
  })

  it('übernimmt keine veränderten oder fehlenden Dateien', async () => {
    const { list, source, target, find } = await backedUp()
    writeFileSync(join(source, 'foto.jpg'), 'EINS')
    rmSync(join(source, 'foto (2).jpg'))
    expect(await restorePictures(list, source, target, find)).toEqual({ restored: 0, missing: 3 })
    expect(existsSync(target)).toBe(false)
  })

  it('ergänzt beim zweiten Mal und überschreibt keine Datei', async () => {
    const { list, source, target, find, media } = await backedUp()
    await restorePictures(list, source, target, find)
    const root = temporaryDirectory()
    const later = { id: 'a', title: 'A', file: write(join(root, 'foto.jpg'), 'neu') }
    const second = await storePictures([later], find, join(root, 'ziel'))
    rmSync(later.file)
    expect(await restorePictures(second.list, join(root, 'ziel'), target, find)).toEqual({ restored: 1, missing: 0 })
    expect(await contentOf(later, find)).toBe('neu')
    expect(await contentOf(media[1], find)).toBe('zwei')
    expect(readFileSync(join(target, 'foto.jpg'), 'utf8')).toBe('eins')
  })

  it('ziehen mit in einen neuen Datenordner um', async () => {
    const { list, source, media } = await backedUp()
    const [from, to] = [temporaryDirectory(), temporaryDirectory()]
    await copyRestoredPictures(from, to)
    expect(readdirSync(to)).toEqual([])
    await restorePictures(list, source, join(from, restoredFolderName), find)
    // Am neuen Ort liegt schon ein anderes Bild desselben Namens.
    write(join(to, restoredFolderName, 'foto.jpg'), 'anderes')
    await copyRestoredPictures(from, to)
    const moved: FindFile = (medium) => findMediaFile(medium, { restored: join(to, restoredFolderName) })
    expect(await Promise.all(media.map((medium) => contentOf(medium, moved)))).toEqual(['eins', 'zwei', 'eins'])
    expect(readFileSync(join(to, restoredFolderName, 'foto.jpg'), 'utf8')).toBe('anderes')

    const blocked = temporaryDirectory()
    write(join(blocked, restoredFolderName), 'eine Datei')
    await expect(copyRestoredPictures(from, blocked)).rejects.toThrow(
      'Die wiederhergestellten Bilder lassen sich nicht in diesen Ordner kopieren. Ist genug Platz frei?')
  })

  it('ziehen auch um, wenn jemand sie seitdem bearbeitet hat', async () => {
    const { list, source, media } = await backedUp()
    const [from, to] = [temporaryDirectory(), temporaryDirectory()]
    await restorePictures(list, source, join(from, restoredFolderName), find)
    write(join(from, restoredFolderName, 'foto (2).jpg'), 'zwei, beschnitten')
    await copyRestoredPictures(from, to)
    const moved: FindFile = (medium) => findMediaFile(medium, { restored: join(to, restoredFolderName) })
    expect(await Promise.all(media.map((medium) => contentOf(medium, moved)))).toEqual(['eins', 'zwei, beschnitten', 'eins'])
  })

  it('beginnt eine unlesbare Liste neu und lässt die Bilder liegen', async () => {
    const { list, source, target, find, media } = await backedUp()
    write(join(target, pictureListName), 'kaputt')
    write(join(target, 'altes.jpg'), 'alt')
    expect(await restorePictures(list, source, target, find)).toEqual({ restored: 3, missing: 0 })
    expect(await contentOf(media[0], find)).toBe('eins')
    expect(readFileSync(join(target, 'altes.jpg'), 'utf8')).toBe('alt')
  })
})
