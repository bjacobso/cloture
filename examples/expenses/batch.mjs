import {random} from "../../bench/programs.mjs";

// Independent submissions with a supplied monthly balance. Both representations
// describe the same lines; day 99 is 1970-04-10.
export function batch(count=10000,seed=1){
  const rand=random(seed), pick=xs=>xs[rand(xs.length)];
  const inputs=[], rows=["person;category;amount;date;receipt"];
  for(let i=0;i<count;i++){
    const person=pick(["ana","ana","sam","lee"]), category=pick(["meal","travel"]);
    const cents=1+rand(category==="meal"?6000:55000), day=98+rand(4);
    const receipt=pick(["yes","yes","unknown","no"]);
    const prior=rand(category==="meal"?10000:100000);
    inputs.push({today:100,prior,lines:[{person,category,cents,day,receipt}],raw:""});
    const amount=`${Math.floor(cents/100)}.${String(cents%100).padStart(2,"0")}`;
    rows.push([person,category,amount,`1970-04-${String(day-89).padStart(2,"0")}`,receipt].join(";"));
  }
  return {inputs,text:rows.join("\n")};
}
