// Original math recognition response projection. Keep this as the TypeScript oracle
// and rollback path when a Rust WASM adapter is introduced.
export function normalizeMathRecognition(parsed: {
  expression?: string;
  displayText?: string;
  solution?: string;
  steps?: string[];
}) {
  return {
    expression: (parsed.expression || "").trim(),
    displayText: (parsed.displayText || parsed.expression || "").trim(),
    solution: (parsed.solution || "").trim(),
    steps: Array.isArray(parsed.steps) ? parsed.steps : [],
  };
}
