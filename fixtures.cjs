// Download test dependencies only. Never submit a transaction.
const { rpc } = require('@stellar/stellar-sdk')
const { createHash } = require('node:crypto')
const { mkdirSync, writeFileSync } = require('node:fs')
const { hashes } = require('./addresses.json')

async function fetchFixtures() {
  const server = new rpc.Server('https://soroban-testnet.stellar.org')
  mkdirSync('target/fixtures', { recursive: true })
  for (const [name, hash] of Object.entries(hashes)) {
    const wasm = await server.getContractWasmByHash(Buffer.from(hash, 'hex'))
    if (createHash('sha256').update(wasm).digest('hex') !== hash) {
      throw Error('Unexpected WASM for ' + name)
    }
    writeFileSync('target/fixtures/' + name + '.wasm', wasm)
    console.log(name, hash)
  }
}
fetchFixtures().catch(error => { console.error(error.message); process.exitCode = 1 })
