const { rpc, Networks, Keypair, TransactionBuilder, scValToNative, Address, nativeToScVal, Contract } = require('@stellar/stellar-sdk')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const server = new rpc.Server('https://soroban-testnet.stellar.org')
const account = role => Keypair.fromSecret(fs.readFileSync(process.env.TEST_KEYS + '/' + role, 'utf8').trim())
const addr = k => new Address(k.publicKey()).toScVal()
const amount = n => nativeToScVal(n, {type:'i128'})
const u64 = n => nativeToScVal(n, {type:'u64'})
const router = new Contract(require('../addresses.json').ids.router)
const assets = require('../tokens.json').find(a => a.network === 'testnet').assets
const token = code => new Contract(assets.find(a => a.code === code).contract)
const xlm = token('XLM'), usd = token('USDC')
const path = nativeToScVal([xlm,usd].map(c => new Address(c.contractId())))
async function simulate(k, op) {
  const tx = new TransactionBuilder(await server.getAccount(k.publicKey()), {
    fee:'1000', networkPassphrase:Networks.TESTNET
  }).addOperation(op).setTimeout(120).build()
  const sim = await server.simulateTransaction(tx)
  if (!rpc.Api.isSimulationSuccess(sim)) throw Error(sim.error || 'Restore required')
  return {tx,sim}
}
async function read(k, op) {
  return scValToNative((await simulate(k,op)).sim.result.retval)
}
async function send(k, op, label) {
  const {tx,sim} = await simulate(k,op)
  const ready = rpc.assembleTransaction(tx,sim).build()
  ready.sign(k)
  const sent = await server.sendTransaction(ready)
  console.error(label,sent.status,sent.hash)
  assert.equal(sent.status,'PENDING')
  const result = await server.pollTransaction(sent.hash)
  assert.equal(result.status,'SUCCESS')
  const value = scValToNative(result.returnValue)
  const fee = BigInt(result.resultXdr.feeCharged)
  console.error(label,result.status,result.ledger,value,fee)
  return {hash:sent.hash,ledger:result.ledger,value,fee}
}
const json = data => JSON.stringify(data, (_,v)=>typeof v==='bigint'?v.toString():v, 2)
module.exports = {server,account,addr,amount,u64,router,xlm,usd,path,read,send,json}
