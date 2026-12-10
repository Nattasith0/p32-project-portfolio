import { readFile } from 'node:fs/promises'
import { createMockIf03Pack } from '../../src/modules/exports/if03-mock-pack.js'

const fixture = new URL('./evidence-fixture.json', import.meta.url)
const pack = createMockIf03Pack(JSON.parse(await readFile(fixture, 'utf8')))
process.stdout.write(JSON.stringify(pack, null, 2) + '\n')
