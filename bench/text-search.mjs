import {withSuite} from "./wasm-suite.mjs";

await withSuite("text-search",["preludes/text.lisp"],check=>{
  for (let i=0;i<64;i++) {
    const input = i.toString(2).replaceAll("0","🙂");
    const rows=["1","🙂","1🙂","11","🙂1🙂"].map(sep=>{
      const offset = input.indexOf(sep);
      const scalar = offset < 0 ? -1 : Array.from(input.slice(0,offset)).length;
      return {sep,pieces:input.split(sep),offset:scalar};
    });
    check([input,i,"0".repeat(Math.max(0,i-1))+"🙂",rows],11);
  }
  console.log("320 split and index comparisons, 64 widths passed");
});
