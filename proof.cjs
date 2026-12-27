const {rpc,Contract,Keypair,Networks,TransactionBuilder,Address,nativeToScVal,scValToNative}=require('@stellar/stellar-sdk')
const server=new rpc.Server('https://soroban-testnet.stellar.org')
const router=new Contract(require('./addresses.json').ids.router)
const [xlm,usdc]=require('./tokens.json')[1].assets.filter(a=>['XLM','USDC'].includes(a.code)).map(a=>new Address(a.contract))
const token=new Contract(usdc.toString())
const path=nativeToScVal([xlm,usdc])
const amount=n=>nativeToScVal(n,{type:'i128'})
const wallet=Keypair.random(), pub=wallet.publicKey(), owner=new Address(pub).toScVal()
async function simulate(contract,method,...args){
  const tx=new TransactionBuilder(await server.getAccount(pub),{fee:'1000',networkPassphrase:Networks.TESTNET}).addOperation(contract.call(method,...args)).setTimeout(120).build()
  const sim=await server.simulateTransaction(tx)
  if(!rpc.Api.isSimulationSuccess(sim))throw Error(sim.error||'restore required')
  const value=scValToNative(sim.result.retval)
  console.log(method,value)
  return {value,tx,sim}
}
async function main(){
  console.log(pub)
  const res=await fetch('https://friendbot.stellar.org/?addr='+pub)
  if(!res.ok)throw Error(await res.text())
  const balance=async()=> (await simulate(token,'balance',owner)).value
  const before=await balance()
  const output=10000000n
  const {value:[input]}=await simulate(router,'router_get_amounts_in',amount(output),path)
  const max=input+input/100n+1n
  if(max>1000000000n || input<=0n)throw Error('quote outside test budget')
  console.log('max',max)
  const deadline=nativeToScVal(BigInt((await server.getLatestLedger()).closeTime)+300n,{type:'u64'})
  const {tx,sim,value}=await simulate(router,'swap_tokens_for_exact_tokens',amount(output),amount(max),path,owner,deadline)
  if(value[1]!==output||value[0]>max||value[0]<=0n)throw Error('unexpected simulation')
  const ready=rpc.assembleTransaction(tx,sim).build()
  ready.sign(wallet)
  const sent=await server.sendTransaction(ready)
  console.log(sent.status,sent.hash)
  if(sent.status!=='PENDING')throw Error('submission failed')
  const result=await server.pollTransaction(sent.hash)
  console.log(result.status,result.ledger)
  if(result.status!=='SUCCESS')throw Error('no confirmation')
  console.log('actual',scValToNative(result.returnValue))
  if(await balance()-before!==output)throw Error('wrong amount')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
