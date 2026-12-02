const express = require('express');
const cors = require('cors');
const connectDB = require('./db');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

// Models
const Notice = require('./models/Notice');
const Result = require('./models/Result');
const Message = require('./models/Message');
const GalleryPhoto = require('./models/GalleryPhoto');

// Token handed out on a successful admin login. Set ADMIN_TOKEN in Vercel to replace the default.
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'fake-jwt-token-123';

const requireAdmin = (req, res, next) => {
    const header = req.headers.authorization || '';
    if (header === `Bearer ${ADMIN_TOKEN}`) return next();
    res.status(401).json({ "error": "Please log in to the admin panel again." });
};

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configure Multer for Vercel (use /tmp for serverless runtime)
const isVercel = process.env.VERCEL === '1';
const baseUploadDir = isVercel ? '/tmp' : path.join(__dirname, '../public');
const uploadDir = path.join(baseUploadDir, 'uploads/notices');

// Ensure Upload Directory Exists (safely)
try {
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
        console.log(`Created upload directory: ${uploadDir}`);
    }
} catch (err) {
    console.warn(`Could not create upload directory ${uploadDir}: ${err.message}`);
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

// Gallery photos are kept in memory and written to MongoDB. Vercel rejects request bodies
// over 4.5 MB, and the admin panel shrinks photos well below that before sending them.
const photoUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 4 * 1024 * 1024 },
    fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))
});

// Connect to MongoDB (Non-blocking for Vercel)
connectDB();

// API Routes

// Health Check
app.get('/api/health', (req, res) => {
    res.json({ status: "ok", message: "Server is running 🚀" });
});

// GET all notices
app.get('/api/notices', async (req, res) => {
    try {
        await connectDB();
        const notices = await Notice.find().sort({ date: -1 });
        res.json({ "message": "success", "data": notices });
    } catch (err) {
        res.status(500).json({ "error": err.message });
    }
});

// POST new notice (admin only)
app.post('/api/notices', requireAdmin, upload.single('pdf'), async (req, res) => {
    try {
        await connectDB();
        if (!req.body || Object.keys(req.body).length === 0) {
            return res.status(400).json({ "error": "Request body is empty." });
        }
        const { title, content, date } = req.body;
        let filePath = null;
        if (req.file) filePath = `/uploads/notices/${req.file.filename}`;

        const notice = new Notice({ title, content, date, filePath });
        await notice.save();
        res.json({ "message": "success", "data": notice });
    } catch (err) {
        res.status(500).json({ "error": err.message });
    }
});

// Delete a notice (admin only)
app.delete('/api/notices/:id', requireAdmin, async (req, res) => {
    try {
        await connectDB();
        if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(404).json({ "error": "Notice not found." });
        const deleted = await Notice.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json({ "error": "Notice not found." });
        if (deleted.filePath && !isVercel) {
            fs.unlink(path.join(baseUploadDir, deleted.filePath), () => {}); // remove its PDF too, if one is on disk
        }
        res.json({ "message": "success" });
    } catch (err) {
        res.status(500).json({ "error": err.message });
    }
});

// GET uploaded gallery photos (details only; each image is fetched from its src)
app.get('/api/gallery', async (req, res) => {
    try {
        await connectDB();
        const photos = await GalleryPhoto.find({}, { data: 0 }).sort({ createdAt: -1 }).lean();
        const data = photos.map(p => ({
            id: p._id.toString(),
            title: p.title,
            category: p.category,
            categoryLabel: p.categoryLabel,
            createdAt: p.createdAt,
            src: `/api/gallery/${p._id}/image`
        }));
        res.json({ "message": "success", "data": data });
    } catch (err) {
        res.status(500).json({ "error": err.message });
    }
});

// Serve one gallery image. Photos never change once uploaded, so browsers may cache them for good.
app.get('/api/gallery/:id/image', async (req, res) => {
    try {
        await connectDB();
        if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(404).end();
        const photo = await GalleryPhoto.findById(req.params.id, { data: 1, contentType: 1 }).lean();
        if (!photo) return res.status(404).end();
        res.set('Content-Type', photo.contentType);
        res.set('Cache-Control', 'public, max-age=31536000, immutable');
        res.send(Buffer.from(photo.data.buffer || photo.data));
    } catch (err) {
        res.status(500).end();
    }
});

// Upload a gallery photo (admin only)
app.post('/api/gallery', requireAdmin, photoUpload.single('photo'), async (req, res) => {
    try {
        await connectDB();
        const title = (req.body.title || '').trim();
        const category = (req.body.category || '').trim();
        if (!req.file) return res.status(400).json({ "error": "Please choose a JPG, PNG, WEBP or GIF photo." });
        if (!title || !category) return res.status(400).json({ "error": "Title and album are required." });

        const photo = await GalleryPhoto.create({
            title,
            category,
            categoryLabel: (req.body.categoryLabel || '').trim() || undefined,
            contentType: req.file.mimetype,
            data: req.file.buffer
        });
        res.json({ "message": "success", "data": { id: photo._id.toString(), src: `/api/gallery/${photo._id}/image` } });
    } catch (err) {
        res.status(500).json({ "error": err.message });
    }
});

// Delete a gallery photo (admin only)
app.delete('/api/gallery/:id', requireAdmin, async (req, res) => {
    try {
        await connectDB();
        const deleted = await GalleryPhoto.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json({ "error": "Photo not found." });
        res.json({ "message": "success" });
    } catch (err) {
        res.status(500).json({ "error": err.message });
    }
});

// Contact Form Endpoint
app.post('/api/contact', async (req, res) => {
    try {
        await connectDB();
        const { name, email, subject, message } = req.body;
        const date = new Date().toISOString().split('T')[0];
        const msg = new Message({ name, email, subject, message, date });
        await msg.save();
        res.json({ "message": "success", "id": msg._id });
    } catch (err) {
        res.status(400).json({ "error": err.message });
    }
});

// Fetch Messages
app.get('/api/messages', async (req, res) => {
    try {
        await connectDB();
        const messages = await Message.find().sort({ _id: -1 });
        res.json({ "message": "success", "data": messages });
    } catch (err) {
        res.status(500).json({ "error": err.message });
    }
});

// Secure Fetch Result
app.get('/api/search_result', async (req, res) => {
    try {
        await connectDB();
        const { rollNo, admissionNo, class: studentClass, dob } = req.query;
        if (!rollNo || !admissionNo || !studentClass || !dob) {
            return res.status(400).json({ "error": "All fields required." });
        }
        const result = await Result.findOne({ roll_no: rollNo, admission_no: admissionNo, class: studentClass, dob: dob });
        res.json({ "message": result ? "success" : "not found", "data": result || null });
    } catch (err) {
        res.status(500).json({ "error": err.message });
    }
});

// Add Result
app.post('/api/results', async (req, res) => {
    try {
        await connectDB();
        const { student_name, roll_no, admission_no, dob, class: studentClass, marks } = req.body;
        const result = new Result({ student_name, roll_no, admission_no, dob, class: studentClass, marks });
        await result.save();
        res.json({ "message": "success", "id": result._id });
    } catch (err) {
        res.status(400).json({ "error": err.message });
    }
});

// Admin Login
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    if (username === 'admin' && password === 'abcd@1234') {
        res.json({ "message": "success", "token": ADMIN_TOKEN });
    } else {
        res.status(401).json({ "message": "Invalid credentials" });
    }
});

// Start Server locally (Conditional)
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
}

// Export for Vercel
module.exports = app;





