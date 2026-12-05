import {readFileSync} from "node:fs";
const root="Protools/shared/vendor/pdfjs/6.5.438/";
const manifest=JSON.parse(readFileSync(root+"prose-integrity-manifest.json","utf8"));
const expected="sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==";
if(manifest.registryIntegrity!==expected||manifest.files.length!==570||manifest.version!=="6.5.438")throw Error("Distribution differs from verified acquisition receipt");
console.log("PASS: pinned registry digest and asset count match acquisition receipt");
