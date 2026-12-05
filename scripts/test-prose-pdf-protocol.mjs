import assert from "node:assert/strict";
import {validateRequest,validateResponse,trusted,consume,response,MAX_BYTES} from "../Protools/shared/pdf-isolation/protocol.mjs";
import {fixture} from "../Protools/shared/pdf-isolation/fixture.mjs";
const request={version:1,type:"inspect",requestId:"a".repeat(32),documentId:"b".repeat(32),bytes:fixture().buffer};
const source={},origin="http://127.0.0.1:1234",expected={requestId:request.requestId,documentId:request.documentId};
assert(validateRequest(request));
for(const bad of [null,{...request,version:2},{...request,url:"https://example.test"},{...request,bytes:new ArrayBuffer(8)},{...request,bytes:new ArrayBuffer(MAX_BYTES+1)},{...request,bytes:new Uint8Array(request.bytes)},{...request,requestId:"bad"}])assert.equal(validateRequest(bad),false);
const good=response(request,1);
assert(validateResponse(good,expected));
for(const bad of [null,{...good,pages:101},{...good,pages:0},{...good,pages:1.5},{...good,documentId:"c".repeat(32)},{...good,requestId:"d".repeat(32)},{...good,html:"x"}])assert.equal(validateResponse(bad,expected),false);
assert.equal(consume({source,origin,data:good},source,origin,expected),good);
assert.equal(consume({source:{},origin,data:good},source,origin,expected),null);
assert.equal(consume({source,origin:"null",data:good},source,origin,expected),null);
assert.equal(consume({source,origin,data:good},source,origin,null),null);
assert.equal(trusted({source,origin},source,"null"),false);
assert.equal(response(request,101).code,"LIMIT");
console.log("PASS: protocol schema, byte bounds, correlation, source/origin, stale response and page bounds");

const extract={...request,type:"extract"}, exp={...expected,type:"extract"};
assert(validateRequest(extract));const textReply=response(extract,2,"hello\n\nworld");assert(validateResponse(textReply,exp));assert(!validateResponse(textReply,expected));assert(!validateResponse(good,exp));assert(!validateResponse({...textReply,text:"x".repeat(250001)},exp));assert(!validateResponse({...textReply,text:" "},exp));assert(!validateResponse({...textReply,html:"<img>"},exp));assert.equal(response(extract,1," ").code,"NO_TEXT");

const {validateHello,readyReply,validateReady}=await import("../Protools/shared/pdf-isolation/protocol.mjs");
const hello={version:1,type:"hello",...expected};
assert(validateHello(hello));assert(!validateHello({...hello,bytes:request.bytes}));assert(validateReady(readyReply(hello),expected));assert(!validateReady({...readyReply(hello),requestId:"c".repeat(32)},expected));assert(!validateReady({...readyReply(hello),text:"unexpected"},expected));
