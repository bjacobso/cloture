import { assess, configuration, evaluate, report } from "expense-engine";

export type Submission = Parameters<typeof assess>[0];
export type Decision = ReturnType<typeof assess>;
export type Journey = Parameters<typeof report>[0][number];

export function submit(input: Submission): Decision {
  return assess(input);
}

export function review(line: Submission["lines"][number], today: bigint): Decision {
  const { categories, org } = configuration();
  return evaluate(categories, org, line, [], today);
}

export function checkJourneys(cases: ReadonlyArray<Journey>) {
  return report(cases);
}
