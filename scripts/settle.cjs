const { Contract, Networks } = require('@stellar/stellar-sdk')
const assert = require('node:assert/strict')
const { account, server, send, read, json, addr, amount, u64, xlm, usd, router, path } = require('./testnet.cjs')
const invoice = new Contract(require('../deployment.json').deploy.value)
const payer = account('payer'), receiver = account('receiver')
const output = 500n * 10_000_000n
const token = c => c.address().toScVal()
const now = async () => BigInt((await server.getLatestLedger()).closeTime)
async function balances() {
  const [payerUSD,receiverUSD,payerXLM,receiverXLM] = await Promise.all(
    [usd,xlm].flatMap(c=>[payer,receiver].map(k=>read(payer,c.call('balance',addr(k))))))
  return {payerUSD,receiverUSD,payerXLM,receiverXLM}
}
async function quote() {
  const [input,out] = await read(payer,router.call('router_get_amounts_in',amount(output),path))
  assert.equal(out,output)
  const max = input + (input+99n)/100n
  assert(input>0n && max<4900n*10_000_000n)
  return {input,max}
}
async function settle(asset) {
  const create = await send(receiver,invoice.call('create_invoice',addr(receiver),token(usd),
    amount(output),u64(await now()+3600n)),'create')
  const id = u64(create.value)
  const before = await balances()
  const direct = asset === usd
  const limit = direct ? {input:output,max:output} : await quote()
  console.error('before',before,limit)
  const pay = await send(payer,invoice.call('pay',id,addr(payer),token(asset),amount(limit.max)),'pay')
  const after = await balances()
  const state = await read(receiver,invoice.call('get_invoice',id))
  console.error('after', after, state)
  assert.equal(state.receiver,receiver.publicKey())
  assert.equal(state.amount,output)
  assert.equal(state.token,usd.contractId())
  assert.deepEqual(state.status,['Paid'])
  assert(pay.value>0n && pay.value<=limit.max)
  if(direct) assert.equal(pay.value,output)
  assert.deepEqual(after,{
    payerUSD:before.payerUSD-(direct?output:0n), receiverUSD:before.receiverUSD+output,
    payerXLM:before.payerXLM-pay.fee-(direct?0n:pay.value),receiverXLM:before.receiverXLM
  })
  return {asset:asset.contractId(),create,before,limit,pay,after,state}
}
async function main() {
  assert.equal((await server.getNetwork()).passphrase,Networks.TESTNET)
  assert.notEqual(payer.publicKey(),receiver.publicKey())
  const initial = await balances()
  const limit = await quote()
  const setup = await send(payer,router.call('swap_tokens_for_exact_tokens',amount(output),
    amount(limit.max),path,addr(payer),u64(await now()+300n)),'acquire USDC')
  const funded = await balances()
  assert.equal(funded.payerUSD,initial.payerUSD+output)
  const direct = await settle(usd)
  const swap = await settle(xlm)
  console.log(json({contract:invoice.contractId(),payer:payer.publicKey(),receiver:receiver.publicKey(),
    units:'base units (10^7 per token), fees in stroops',initial,setup,funded,direct,swap}))
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
