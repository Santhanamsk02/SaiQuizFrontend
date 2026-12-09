import { cheerpjRuntime } from "../engine/cheerpjRuntime";
import { runLeetCodeSolution } from "../engine/testRunner";

export function isMissingExpectedValue(expectedVal) {
  return expectedVal === null || expectedVal === undefined || expectedVal === "";
}

export function needsExpectedResolution(codingPayload) {
  if (!codingPayload) return false;
  const returnType = codingPayload.method_definition?.returnType || "int";
  if (returnType === "void") return false;
  const tests = Array.isArray(codingPayload.input_testcases) ? codingPayload.input_testcases : [];
  return tests.some((tc) => isMissingExpectedValue(tc.expected));
}

export async function resolveCodingPayloadExpected(codingPayload) {
  if (!needsExpectedResolution(codingPayload)) {
    return { payload: codingPayload, computedCount: 0, error: null };
  }
  if (!codingPayload.solution?.trim()) {
    return {
      payload: codingPayload,
      computedCount: 0,
      error: "Reference Java solution is required to compute hidden expected outputs.",
    };
  }

  await cheerpjRuntime.initRuntime();
  const tests = codingPayload.input_testcases || [];
  const missingIndices = [];
  const missingCases = [];

  tests.forEach((tc, idx) => {
    if (isMissingExpectedValue(tc.expected)) {
      missingIndices.push(idx);
      missingCases.push(tc);
    }
  });

  const result = await runLeetCodeSolution({
    code: codingPayload.solution,
    methodSignature: codingPayload.method_definition,
    testCases: missingCases,
    timeoutMs: 12000,
  });

  if (result.compileResult && !result.compileResult.success) {
    return {
      payload: codingPayload,
      computedCount: 0,
      error: `Reference solution failed to compile: ${result.compileResult.rawOutput}`,
    };
  }

  const nextTests = [...tests];
  let computedCount = 0;
  let firstExecError = null;

  (result.testResults || []).forEach((resItem, rIdx) => {
    const origIdx = missingIndices[rIdx];
    if (resItem.actualValue !== null && resItem.actualValue !== undefined) {
      nextTests[origIdx] = {
        ...nextTests[origIdx],
        expected: resItem.actualValue,
      };
      computedCount += 1;
    } else if (!firstExecError && resItem.errorMessage) {
      firstExecError = resItem.errorMessage;
    }
  });

  return {
    payload: {
      ...codingPayload,
      input_testcases: nextTests,
    },
    computedCount,
    error: firstExecError,
  };
}

export async function resolveQuestionsCodingOutputs(questions) {
  let totalComputed = 0;
  const resolved = [];

  for (const q of questions) {
    if (q.question_type !== "coding" || !needsExpectedResolution(q.payload)) {
      resolved.push(q);
      continue;
    }
    const { payload, computedCount, error } = await resolveCodingPayloadExpected(q.payload);
    if (error && computedCount === 0) {
      throw new Error(`${q.payload?.title || "Coding Question"}: ${error}`);
    }
    totalComputed += computedCount;
    resolved.push({ ...q, payload });
  }

  return { questions: resolved, totalComputed };
}
