import assert from "node:assert/strict";
import {testFixture} from "../Protools/shared/pdf-isolation/invalid-fixtures.mjs";
import {validateRequest,validateResponse} from "../Protools/shared/pdf-isolation/protocol.mjs";
const ids={requestId:"a".repeat(32),documentId:"b".repeat(32)};
for(const kind of ["nonpdf","badheader","truncated","broken","encrypted","1","101"]){
 const bytes=testFixture(kind);
 assert.equal(validateRequest({version:1,type:"inspect",...ids,bytes:bytes.buffer}),!["nonpdf","badheader"].includes(kind));
}
const encrypted=testFixture("encrypted");
assert.equal(encrypted.length,828);
assert(new TextDecoder().decode(encrypted).includes("/Encrypt 5 0 R"));
assert.throws(()=>testFixture("unknown"));
for(const code of ["INVALID_PDF","PASSWORD_REQUIRED"])assert(validateResponse({version:1,type:"error",...ids,code},ids));
assert(!validateResponse({version:1,type:"error",...ids,code:"PASSWORD_REQUIRED",password:"test"},ids));
console.log("PASS: synthetic fixture preflight and bounded error codes");
