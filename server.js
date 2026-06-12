// Chinese Image Translator - Express Backend Server
require('dotenv').config();

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { analyzeImage, analyzeBatch, healthCheck } = require('./lib/groq-vision');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Multer config for file uploads (store in memory for processing)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, WEBP, and GIF images are allowed'));
    }
  }
});

// ============ API ROUTES ============

// Health check
app.get('/api/health', async (req, res) => {
  const health = await healthCheck();
  res.json({
    ...health,
    server: 'running',
    version: '2.0.0'
  });
});

// Single image analysis
app.post('/api/translate-image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    console.log(`[API] Processing image: ${req.file.originalname} (${(req.file.size / 1024).toFixed(1)}KB)`);

    const promptType = req.body.promptType || 'accounting';
    const result = await analyzeImage(req.file.buffer, req.file.mimetype, promptType);

    res.json({
      success: true,
      file: req.file.originalname,
      result
    });

  } catch (error) {
    console.error('[API] Error processing image:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      hint: error.message.includes('not configured')
        ? 'Please configure your GROQ_API_KEY in the .env file'
        : 'Please try again or use a different image'
    });
  }
});

// Batch image analysis
app.post('/api/translate-batch', upload.array('images', 20), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No image files provided' });
    }

    console.log(`[API] Batch processing ${req.files.length} images`);

    const promptType = req.body.promptType || 'accounting';
    const images = req.files.map(f => ({
      path: f.buffer, // Pass buffer directly
      mediaType: f.mimetype,
      originalName: f.originalname
    }));

    // For batch, we need to handle buffers differently
    const results = [];
    for (let i = 0; i < images.length; i++) {
      try {
        const result = await analyzeImage(images[i].path, images[i].mediaType, promptType);
        result._file = images[i].originalName;
        result._success = true;
        results.push(result);
      } catch (error) {
        results.push({
          _file: images[i].originalName,
          _success: false,
          _error: error.message,
          confidence: 'low',
          summary: `Error: ${error.message}`
        });
      }
      // Rate limit
      if (i < images.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    const successCount = results.filter(r => r._success).length;
    res.json({
      success: true,
      total: req.files.length,
      processed: successCount,
      failed: req.files.length - successCount,
      results
    });

  } catch (error) {
    console.error('[API] Batch error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Base64 image analysis (alternative to file upload)
app.post('/api/translate-base64', async (req, res) => {
  try {
    const { image, mediaType, promptType } = req.body;

    if (!image) {
      return res.status(400).json({ error: 'No image data provided' });
    }

    // Strip data URL prefix if present
    let base64Data = image;
    let detectedMediaType = mediaType || 'image/png';
    if (image.startsWith('data:')) {
      const match = image.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        detectedMediaType = match[1];
        base64Data = match[2];
      }
    }

    const buffer = Buffer.from(base64Data, 'base64');
    const result = await analyzeImage(buffer, detectedMediaType, promptType || 'accounting');

    res.json({
      success: true,
      result
    });

  } catch (error) {
    console.error('[API] Base64 error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ============ ERROR HANDLING ============

// Multer error handling
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large. Maximum size is 10MB.' });
    }
    return res.status(400).json({ error: error.message });
  }
  if (error) {
    return res.status(400).json({ error: error.message });
  }
  next();
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// ============ START SERVER ============

app.listen(PORT, () => {
  console.log('');
  console.log('╔═══════════════════════════════════════════════════╗');
  console.log('║     Chinese Image Translator v2.0                 ║');
  console.log('║     Powered by Groq Vision API (Free)             ║');
  console.log('╠═══════════════════════════════════════════════════╣');
  console.log(`║     Server running at http://localhost:${PORT}      ║`);
  console.log('║                                                   ║');
  console.log('║     Open the URL above in your browser            ║');
  console.log('║     to start translating images.                  ║');
  console.log('╚═══════════════════════════════════════════════════╝');
  console.log('');

  // Check API key on startup
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey === 'YOUR_GROQ_API_KEY_HERE') {
    console.log('️  WARNING: GROQ_API_KEY not configured!');
    console.log('   Copy .env.example to .env and add your free Groq API key.');
    console.log('   Get yours at: https://console.groq.com/keys');
    console.log('   The app will not work without a valid API key.');
    console.log('');
  } else {
    console.log('✅ GROQ_API_KEY configured');
  }
});
