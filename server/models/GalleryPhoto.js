const mongoose = require('mongoose');

// Photos uploaded from the admin panel. The image bytes live in MongoDB because
// Vercel's filesystem is wiped between requests, so files saved to disk would disappear.
const galleryPhotoSchema = new mongoose.Schema({
    title: { type: String, required: true },
    category: { type: String, required: true },
    categoryLabel: String,
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('GalleryPhoto', galleryPhotoSchema);
