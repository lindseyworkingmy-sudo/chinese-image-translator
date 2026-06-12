// Google Drive API placeholder - user will provide API keys later
const fs = require('fs');
const path = require('path');

const GOOGLE_DRIVE_API_KEY = process.env.GOOGLE_DRIVE_API_KEY || '';
const GOOGLE_DRIVE_FOLDER_ID = process.env.GOOGLE_DRIVE_FOLDER_ID || '';

/**
 * Download all images from a Google Drive folder
 * @param {string} folderId - Google Drive folder ID
 * @param {string} outputDir - Local directory to save images
 * @returns {Promise<Array<string>>} Array of downloaded file paths
 */
async function downloadTestImages(folderId, outputDir) {
  if (!GOOGLE_DRIVE_API_KEY || GOOGLE_DRIVE_API_KEY === 'your_google_api_key_here') {
    throw new Error(
      'Google Drive API not configured.\n' +
      'Please set GOOGLE_DRIVE_API_KEY and GOOGLE_DRIVE_FOLDER_ID in .env file.\n' +
      'Or manually place test images in: ' + outputDir
    );
  }

  // TODO: Implement with googleapis package
  // Steps:
  // 1. const { google } = require('googleapis');
  // 2. const drive = google.drive({ version: 'v3', auth: GOOGLE_DRIVE_API_KEY });
  // 3. List files: drive.files.list({ q: `'${folderId}' in parents and mimeType contains 'image/'` })
  // 4. Download each: drive.files.get({ fileId, alt: 'media' }, { responseType: 'stream' })
  // 5. Pipe to local file

  const { google } = require('googleapis');
  const drive = google.drive({ version: 'v3', auth: GOOGLE_DRIVE_API_KEY });

  // Ensure output directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // List image files in folder
  const response = await drive.files.list({
    q: `'${folderId}' in parents and trashed = false and (mimeType contains 'image/' or name contains '.png' or name contains '.jpg' or name contains '.jpeg' or name contains '.webp')`,
    fields: 'files(id, name, mimeType, size)',
    pageSize: 100
  });

  const files = response.data.files || [];
  console.log(`[Google Drive] Found ${files.length} images in folder`);

  const downloadedPaths = [];

  for (const file of files) {
    const outputPath = path.join(outputDir, file.name);
    console.log(`[Google Drive] Downloading: ${file.name}...`);

    const res = await drive.files.get(
      { fileId: file.id, alt: 'media' },
      { responseType: 'stream' }
    );

    await new Promise((resolve, reject) => {
      const dest = fs.createWriteStream(outputPath);
      res.data.on('error', reject).pipe(dest);
      dest.on('finish', resolve);
      dest.on('error', reject);
    });

    downloadedPaths.push(outputPath);
  }

  console.log(`[Google Drive] Downloaded ${downloadedPaths.length} images to ${outputDir}`);
  return downloadedPaths;
}

/**
 * Upload results file to Google Drive
 * @param {string} filePath - Local file to upload
 * @param {string} folderId - Destination folder ID
 */
async function uploadResults(filePath, folderId) {
  if (!GOOGLE_DRIVE_API_KEY || GOOGLE_DRIVE_API_KEY === 'your_google_api_key_here') {
    throw new Error('Google Drive API not configured.');
  }

  // TODO: Implement upload
  const { google } = require('googleapis');
  const drive = google.drive({ version: 'v3', auth: GOOGLE_DRIVE_API_KEY });

  const fileName = path.basename(filePath);
  const mimeType = filePath.endsWith('.json') ? 'application/json' : 'text/plain';

  await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [folderId]
    },
    media: {
      mimeType,
      body: fs.createReadStream(filePath)
    }
  });

  console.log(`[Google Drive] Uploaded: ${fileName}`);
}

/**
 * List available folders (for debugging)
 */
async function listFolders() {
  if (!GOOGLE_DRIVE_API_KEY || GOOGLE_DRIVE_API_KEY === 'your_google_api_key_here') {
    throw new Error('Google Drive API not configured.');
  }

  const { google } = require('googleapis');
  const drive = google.drive({ version: 'v3', auth: GOOGLE_DRIVE_API_KEY });

  const response = await drive.files.list({
    q: "mimeType = 'application/vnd.google-apps.folder'",
    fields: 'files(id, name)',
    pageSize: 50
  });

  return response.data.files || [];
}

module.exports = {
  downloadTestImages,
  uploadResults,
  listFolders
};
