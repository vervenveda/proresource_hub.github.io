// One-shot lifecycle. A terminal transition invalidates all later completions.
export const MAX_CHARS=250000,WORKER_MS=10000,PARENT_MS=15000;
export function lifecycle({terminate,settle,schedule=setTimeout,unschedule=clearTimeout,ms=WORKER_MS}){
 let active=true,timer;
 function finish(code,value){
  if(!active)return false;
  active=false;unschedule(timer);
  try{terminate();}finally{settle(code,value);}
  return true;
 }
 timer=schedule(()=>finish("TIMEOUT"),ms);
 return {get active(){return active;},finish};
}
export function addCharacters(total,text){
 if(!Number.isSafeInteger(total)||total<0||typeof text!=="string"||text.length>MAX_CHARS-total)throw Error("LIMIT");
 return total+text.length;
}
