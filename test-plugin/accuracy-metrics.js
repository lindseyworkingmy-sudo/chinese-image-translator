// Accuracy metrics computation for OCR testing
const fs = require('fs');
const path = require('path');

/**
 * Compute accuracy metrics by comparing results against ground truth
 * @param {Array} results - Array of Claude Vision results
 * @param {Array} groundTruth - Array of expected results
 * @returns {object} Metrics object
 */
function computeMetrics(results, groundTruth) {
  const metrics = {
    total: results.length,
    successful: 0,
    failed: 0,
    numberAccuracy: 0,
    amountAccuracy: 0,
    fieldExtractionRate: 0,
    translationQuality: 0,
    avgConfidence: 0,
    avgLatency: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    errors: [],
    details: []
  };

  let numberMatches = 0;
  let numberTotal = 0;
  let amountMatches = 0;
  let amountTotal = 0;
  let fieldExtracted = 0;
  let fieldExpected = 0;
  let confidenceSum = 0;
  let latencySum = 0;
  let latencyCount = 0;

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const truth = groundTruth[i] || {};
    const detail = {
      file: result._file || `image_${i}`,
      success: result._success !== false,
      errors: []
    };

    if (!result._success) {
      metrics.failed++;
      detail.errors.push(result._error || 'Unknown error');
      metrics.errors.push({ file: detail.file, error: result._error });
      metrics.details.push(detail);
      continue;
    }

    metrics.successful++;

    // Check numbers (order number, tracking number, etc.)
    const resultNumbers = result.numbers || result.reference_numbers || {};
    const truthNumbers = truth.numbers || truth.reference_numbers || {};

    for (const [key, truthVal] of Object.entries(truthNumbers)) {
      const expected = typeof truthVal === 'string' ? truthVal : (truthVal.value || '');
      if (!expected) continue;

      fieldExpected++;
      const resultNum = resultNumbers[key];
      const actual = typeof resultNum === 'string' ? resultNum : (resultNum ? resultNum.value || '' : '');

      if (actual) fieldExtracted++;

      numberTotal++;
      if (actual === expected) {
        numberMatches++;
      } else {
        detail.errors.push(`Number mismatch [${key}]: expected "${expected}", got "${actual}"`);
      }
    }

    // Check amounts
    const resultAmounts = result.amounts || {};
    const truthAmounts = truth.amounts || {};

    for (const [key, truthAmt] of Object.entries(truthAmounts)) {
      const expected = truthAmt.value;
      if (expected === undefined || expected === null) continue;

      fieldExpected++;
      const resultAmt = resultAmounts[key];
      const actual = resultAmt ? resultAmt.value : undefined;

      if (actual !== undefined) fieldExtracted++;

      amountTotal++;
      if (actual !== undefined && Math.abs(actual - expected) < 0.01) {
        amountMatches++;
      } else {
        detail.errors.push(`Amount mismatch [${key}]: expected ${expected}, got ${actual}`);
      }
    }

    // Check other fields
    if (truth.document_type && result.document_type) {
      fieldExpected++;
      if (result.document_type === truth.document_type) fieldExtracted++;
    }
    if (truth.transaction_type && result.transaction_type) {
      fieldExpected++;
      if (result.transaction_type === truth.transaction_type) fieldExtracted++;
    }

    // Confidence
    const confidence = result.confidence || 'medium';
    const confScore = confidence === 'high' ? 1.0 : confidence === 'medium' ? 0.7 : 0.4;
    confidenceSum += confScore;

    // Token usage
    if (result._meta) {
      metrics.totalInputTokens += result._meta.input_tokens || 0;
      metrics.totalOutputTokens += result._meta.output_tokens || 0;
    }

    if (detail.errors.length > 0) {
      metrics.errors.push({ file: detail.file, errors: detail.errors });
    }

    metrics.details.push(detail);
  }

  // Calculate percentages
  metrics.numberAccuracy = numberTotal > 0 ? (numberMatches / numberTotal * 100) : 0;
  metrics.amountAccuracy = amountTotal > 0 ? (amountMatches / amountTotal * 100) : 0;
  metrics.fieldExtractionRate = fieldExpected > 0 ? (fieldExtracted / fieldExpected * 100) : 0;
  metrics.avgConfidence = metrics.successful > 0 ? (confidenceSum / metrics.successful * 100) : 0;
  metrics.avgLatency = latencyCount > 0 ? (latencySum / latencyCount) : 0;

  // Overall score (weighted)
  metrics.overallScore = (
    metrics.numberAccuracy * 0.35 +
    metrics.amountAccuracy * 0.35 +
    metrics.fieldExtractionRate * 0.2 +
    metrics.avgConfidence * 0.1
  );

  return metrics;
}

/**
 * Format metrics for console output
 */
function formatMetricsReport(metrics) {
  const lines = [];
  lines.push('');
  lines.push('╔═══════════════════════════════════════════════════╗');
  lines.push('║           ACCURACY TEST REPORT                    ║');
  lines.push('╠═══════════════════════════════════════════════════╣');
  lines.push(`║  Total Images:      ${String(metrics.total).padStart(5)}                          ║`);
  lines.push(`║  Successful:        ${String(metrics.successful).padStart(5)}                          ║`);
  lines.push(`║  Failed:            ${String(metrics.failed).padStart(5)}                          ║`);
  lines.push('╠═══════════════════════════════════════════════════╣');
  lines.push(`║  Number Accuracy:   ${metrics.numberAccuracy.toFixed(1).padStart(6)}%                        ║`);
  lines.push(`║  Amount Accuracy:   ${metrics.amountAccuracy.toFixed(1).padStart(6)}%                        ║`);
  lines.push(`║  Field Extraction:  ${metrics.fieldExtractionRate.toFixed(1).padStart(6)}%                        ║`);
  lines.push(`║  Avg Confidence:    ${metrics.avgConfidence.toFixed(1).padStart(6)}%                        ║`);
  lines.push('╠═══════════════════════════════════════════════════╣');
  lines.push(`║  OVERALL SCORE:     ${metrics.overallScore.toFixed(1).padStart(6)}%                        ║`);
  lines.push('╠═══════════════════════════════════════════════════╣');
  lines.push(`║  Token Usage:       ${String(metrics.totalInputTokens).padStart(5)} in / ${String(metrics.totalOutputTokens).padStart(5)} out       ║`);
  lines.push('╚═══════════════════════════════════════════════════╝');

  if (metrics.errors.length > 0) {
    lines.push('');
    lines.push('ERRORS FOUND:');
    for (const err of metrics.errors) {
      lines.push(`  ${err.file}:`);
      if (err.errors) {
        for (const e of err.errors) {
          lines.push(`    - ${e}`);
        }
      } else if (err.error) {
        lines.push(`    - ${err.error}`);
      }
    }
  }

  return lines.join('\n');
}

/**
 * Save metrics to JSON file
 */
function saveMetrics(metrics, outputPath) {
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(outputPath, JSON.stringify(metrics, null, 2));
  console.log(`[Metrics] Saved to ${outputPath}`);
}

/**
 * Load ground truth from JSON file
 */
function loadGroundTruth(filePath) {
  if (!fs.existsSync(filePath)) {
    console.warn(`[Metrics] Ground truth file not found: ${filePath}`);
    return [];
  }
  const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return Array.isArray(data) ? data : [data];
}

module.exports = {
  computeMetrics,
  formatMetricsReport,
  saveMetrics,
  loadGroundTruth
};
