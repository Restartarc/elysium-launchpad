// Built by proof.config.ts at build time: the contract lines and tests behind every claim Par makes.
type ProofRef = { file: string; from: number; to: number; label: string };
type ProofTest = { file: string; name: string; line: number };
type ProofClaim = { id: string; claim: string; how: string; refs: ProofRef[]; tests: ProofTest[]; read?: string };
declare const __PROOF__: { commit: string; builtAt: string; compiler: string; deps: Record<string, string>; claims: ProofClaim[]; testCount: number; tests: { unitAndFuzz: number; invariant: number; fork: number } };
// Whether the deployed contracts had verified source on the explorer when this build ran (null before deploy).
declare const __SOURCE__: { checkedAt: string; factory: boolean | null; hook: boolean | null; hookAddress: string | null } | null;
