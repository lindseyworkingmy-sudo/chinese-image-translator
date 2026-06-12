// Test Runner - Batch OCR testing with self-improvement loop
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const { analyzeImage } = require('../lib/groq-vision');
const { computeMetrics, formatMetricsReport, saveMetrics, loadGroundTruth } = require('./accuracy-metrics');

const TEST_IMAGES_DIR = path.join(__dirname, 'test-images');
const RESULTS_DIR = path.join(__dirname, 'results');
const GROUND_TRUTH_FILE = path.join(TEST_IMAGES_DIR, 'ground-truth.json');

// ============ MAIN TEST RUNNER ============

async function runTests(options = {}) {
  const {
    maxIterations = 1,
    promptType = 'accounting',
    autoImprove = false,
    downloadFromDrive = false,
    folderId = null
  } = options;

  console.log('\n╔═══════════════════════════════════════════════════╗');
  console.log('║     Chinese Image Translator - Test Runner        ║');
  console.log('╚═══════════════════════════════════════════════════╝\n');

  // Step 1: Download from Google Drive if requested
  if (downloadFromDrive && folderId) {
    try {
      const { downloadTestImages } = require('../lib/google-drive');
      console.log('[Test] Downloading images from Google Drive...');
      await downloadTestImages(folderId, TEST_IMAGES_DIR);
    } catch (error) {
      console.warn('[Test] Google Drive download failed:', error.message);
      console.log('[Test] Falling back to local test images...');
    }
  }

  // Step 2: Load test images
  const images = loadTestImages();
  if (images.length === 0) {
    console.error('[Test] No test images found!');
    console.log(`[Test] Place images in: ${TEST_IMAGES_DIR}`);
    console.log('[Test] Supported formats: JPG, PNG, WEBP, GIF');
    process.exit(1);
  }
  console.log(`[Test] Found ${images.length} test images\n`);

  // Step 3: Load ground truth (if available)
  const groundTruth = loadGroundTruth(GROUND_TRUTH_FILE);
  if (groundTruth.length > 0) {
    console.log(`[Test] Loaded ground truth for ${groundTruth.length} images\n`);
  } else {
    console.log('[Test] No ground truth file found. Running without accuracy comparison.');
    console.log(`[Test] To add ground truth, create: ${GROUND_TRUTH_FILE}\n`);
  }

  // Step 4: Run test iterations
  let bestMetrics = null;
  let bestPrompt = null;

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    console.log(`\n${'='.repeat(50)}`);
    console.log(`  ITERATION ${iteration}/${maxIterations}`);
    console.log(`${'='.repeat(50)}\n`);

    // Run batch
    const results = await runBatch(images, promptType);

    // Compute metrics
    const metrics = computeMetrics(results, groundTruth);
    const report = formatMetricsReport(metrics);
    console.log(report);

    // Save results
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const resultFile = path.join(RESULTS_DIR, `test-${timestamp}-iter${iteration}.json`);
    saveMetrics({
      iteration,
      timestamp: new Date().toISOString(),
      promptType,
      images: images.map(i => path.basename(i)),
      results,
      metrics
    }, resultFile);

    // Track best
    if (!bestMetrics || metrics.overallScore > bestMetrics.overallScore) {
      bestMetrics = metrics;
    }

    // Auto-improve if enabled and accuracy is below threshold
    if (autoImprove && iteration < maxIterations && metrics.overallScore < 95) {
      console.log('\n[Test] Score below 95%. Analyzing errors for improvements...');
      // TODO: Implement prompt improvement via Claude
      // const improvements = await suggestImprovements(metrics);
      console.log('[Test] Auto-improvement not yet implemented. Continuing...');
    }
  }

  // Final summary
  console.log('\n' + '='.repeat(50));
  console.log('  FINAL SUMMARY');
  console.log('='.repeat(50));
  if (bestMetrics) {
    console.log(`Best overall score: ${bestMetrics.overallScore.toFixed(1)}%`);
    console.log(`Number accuracy: ${bestMetrics.numberAccuracy.toFixed(1)}%`);
    console.log(`Amount accuracy: ${bestMetrics.amountAccuracy.toFixed(1)}%`);
    console.log(`Field extraction: ${bestMetrics.fieldExtractionRate.toFixed(1)}%`);
  }
  console.log(`\nResults saved to: ${RESULTS_DIR}`);
  console.log('');

  return bestMetrics;
}

// ============ BATCH PROCESSING ============

async function runBatch(imagePaths, promptType) {
  const results = [];

  for (let i = 0; i < imagePaths.length; i++) {
    const imgPath = imagePaths[i];
    const fileName = path.basename(imgPath);
    console.log(`[Batch] (${i + 1}/${imagePaths.length}) Processing: ${fileName}`);

    const startTime = Date.now();

    try {
      const result = await analyzeImage(imgPath, undefined, promptType);
      const elapsed = Date.now() - startTime;

      result._file = fileName;
      result._success = true;
      result._elapsed = elapsed;

      console.log(`  ✓ Done in ${(elapsed / 1000).toFixed(1)}s`);
      if (result.confidence) console.log(`  Confidence: ${result.confidence}`);
      if (result.transaction_type) console.log(`  Type: ${result.transaction_type}`);
      if (result.amounts && result.amounts.total) {
        console.log(`  Total: ${result.amounts.total.value} ${result.amounts.total.currency || 'CNY'}`);
      }

      results.push(result);

    } catch (error) {
      const elapsed = Date.now() - startTime;
      console.error(`  ✗ Failed after ${(elapsed / 1000).toFixed(1)}s: ${error.message}`);

      results.push({
        _file: fileName,
        _success: false,
        _error: error.message,
        _elapsed: elapsed
      });
    }

    // Rate limit between requests
    if (i < imagePaths.length - 1) {
      await sleep(1500);
    }
  }

  return results;
}

// ============ HELPER FUNCTIONS ============

function loadTestImages() {
  if (!fs.existsSync(TEST_IMAGES_DIR)) {
    fs.mkdirSync(TEST_IMAGES_DIR, { recursive: true });
    return [];
  }

  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
  const files = fs.readdirSync(TEST_IMAGES_DIR)
    .filter(f => {
      const ext = path.extname(f).toLowerCase();
      return allowedExts.includes(ext) && f !== 'ground-truth.json';
    })
    .map(f => path.join(TEST_IMAGES_DIR, f));

  return files;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ============ CLI INTERFACE ============

async function main() {
  const args = process.argv.slice(2);
  const options = {
    maxIterations: 1,
    promptType: 'accounting',
    autoImprove: false,
    downloadFromDrive: false,
    folderId: null
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--iterations':
      case '-n':
        options.maxIterations = parseInt(args[++i]) || 1;
        break;
      case '--prompt':
      case '-p':
        options.promptType = args[++i] || 'accounting';
        break;
      case '--auto-improve':
        options.autoImprove = true;
        break;
      case '--download':
      case '-d':
        options.downloadFromDrive = true;
        options.folderId = args[++i] || process.env.GOOGLE_DRIVE_FOLDER_ID;
        break;
      case '--help':
      case '-h':
        console.log(`
Usage: node test-runner.js [options]

Options:
  -n, --iterations <N>     Run N iterations (default: 1)
  -p, --prompt <type>      Prompt type: base or accounting (default: accounting)
  --auto-improve           Auto-improve prompt between iterations
  -d, --download <folder>  Download images from Google Drive folder
  -h, --help               Show this help

Examples:
  node test-runner.js                              # Run once with local images
  node test-runner.js -n 5 --auto-improve          # 5 iterations with auto-improvement
  node test-runner.js -d FOLDER_ID                 # Download from Drive then test
  node test-runner.js -d FOLDER_ID -n 10 --auto-improve  # Full test suite
        `);
        process.exit(0);
    }
  }

  try {
    await runTests(options);
  } catch (error) {
    console.error('\n[Test] Fatal error:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { runTests, runBatch };
