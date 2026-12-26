const { listPackage } = require('@electron/asar')
const { FuseV1Options, FuseVersion } = require('@electron/fuses')
const { join } = require('node:path')

/**
 * Bricht den Paketbau ab, wenn etwas anderes als das Programm im Paket liegt. Ein Fehler in den
 * Dateiregeln könnte sonst lokale Stammbaumdaten aus dem Projektordner mit ausliefern.
 */
module.exports = async (context) => {
  const { appOutDir, electronPlatformName, packager } = context
  const archive = join(packager.getResourcesDir(appOutDir), 'app.asar')
  const unexpected = listPackage(archive, { isPack: false })
    .map((path) => path.replaceAll('\\', '/'))
    .filter((path) => !/^\/(?:out|node_modules)(?:\/|$)|^\/package\.json$/.test(path)
      || /\.(?:ged|gedcom|gramps|sqlite|abk)$/i.test(path))
  if (unexpected.length > 0) {
    throw new Error(`Unerwartete Dateien im Paket, Bau abgebrochen: ${unexpected.slice(0, 10).join(', ')}`)
  }
  // Andere Programme sollen unter dem Namen der App keinen eigenen Code ausführen können.
  await packager.addElectronFuses(context, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    // Unter Linux prüft Electron das Programmarchiv nicht; die Einstellung hätte dort keine Wirkung.
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: electronPlatformName !== 'linux',
    [FuseV1Options.OnlyLoadAppFromAsar]: true
  })
}
