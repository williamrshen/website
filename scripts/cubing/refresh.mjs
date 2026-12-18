import { readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { fetchBackup, normalizePractice } from './cstimer.mjs'
import { fetchOfficial, normalizeOfficial } from './wca.mjs'
import { refreshSnapshot, summarizeSnapshot } from './snapshot.mjs'

const configPath = new URL('../../config/cubing.json', import.meta.url)
const snapshotPath = new URL('../../src/data/generated/cubing.json', import.meta.url)
const summaryPath = new URL('../../src/data/generated/cubing-summary.json', import.meta.url)
const config = JSON.parse(await readFile(configPath, 'utf8'))
const previous = JSON.parse(await readFile(snapshotPath, 'utf8'))
const now = new Date().toISOString()
const id = process.env.CSTIMER_ID

try {
  const { snapshot, warnings } = await refreshSnapshot({
    config, previous, now,
    loadOfficial: async () => normalizeOfficial(await fetchOfficial(config.wcaId), config, now),
    loadPractice: id ? async () => normalizePractice(await fetchBackup(id), config, now) : null,
  })
  const temporaryPath = fileURLToPath(snapshotPath) + '.tmp'
  await writeFile(temporaryPath, JSON.stringify(snapshot, null, 2) + '\n')
  await rename(temporaryPath, snapshotPath)
  const summaryTempPath = fileURLToPath(summaryPath) + '.tmp'
  await writeFile(summaryTempPath, JSON.stringify(summarizeSnapshot(snapshot, config), null, 2) + '\n')
  await rename(summaryTempPath, summaryPath)
  console.log('Updated src/data/generated/cubing.json and cubing-summary.json')
  for (const warning of warnings) console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}Kept last-good data for ${warning}`)
  if (!id) console.log('Practice refresh skipped: set CSTIMER_ID in .env.local or the workflow secret.')
  const officialEvents = Object.keys(snapshot.sources.official.events).length
  const practiceEvents = Object.keys(snapshot.sources.unofficial.events).length
  console.log(`Published ${officialEvents} official events and ${practiceEvents} practice events.`)
} catch (error) {
  console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}Kept last-good cubing data: ${error.message}`)
}
