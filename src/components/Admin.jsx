import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config';
import { galleryCategories } from '../data/galleryData';

const NEW_ALBUM = '__new__';

const slugify = (text) => text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Phone photos are often 5–10 MB, over Vercel's 4.5 MB upload limit. Shrink each one to at most
// 1600px on its longest side as a JPEG, which keeps it sharp on screen at a few hundred KB.
const shrinkPhoto = (file) => new Promise((resolve, reject) => {
    if (file.type === 'image/gif') return resolve(file); // keep animations intact
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not process image'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`${file.name} is not an image this browser can read (iPhone HEIC photos must be exported as JPG first).`));
    };
    img.src = url;
});

const Admin = () => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('notices');

    // Notice Form State
    const [noticeTitle, setNoticeTitle] = useState('');
    const [noticeDate, setNoticeDate] = useState('');
    const [noticeContent, setNoticeContent] = useState('');
    const [noticeFile, setNoticeFile] = useState(null);

    // Messages State
    const [messages, setMessages] = useState([]);

    // Result Form State
    const [resultName, setResultName] = useState('');
    const [resultRollNo, setResultRollNo] = useState('');
    const [resultAdmissionNo, setResultAdmissionNo] = useState('');
    const [resultDob, setResultDob] = useState('');
    const [resultClass, setResultClass] = useState('');
    const [resultMarks, setResultMarks] = useState({ Math: '', Science: '', English: '', Hindi: '', SST: '' });

    // Gallery State
    const [galleryPhotos, setGalleryPhotos] = useState([]);
    const [photoAlbum, setPhotoAlbum] = useState(galleryCategories[1]?.id || NEW_ALBUM);
    const [newAlbumName, setNewAlbumName] = useState('');
    const [photoTitle, setPhotoTitle] = useState('');
    const [photoFiles, setPhotoFiles] = useState([]);
    const [uploadStatus, setUploadStatus] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [fileInputKey, setFileInputKey] = useState(0);

    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token) {
            navigate('/login');
            return;
        }
        fetchMessages();
        fetchGallery();
        fetchNotices();
    }, [navigate]);

    const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

    // Notices already posted, shown under the form so they can be deleted
    const [notices, setNotices] = useState([]);

    const fetchNotices = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/notices`);
            const data = await res.json();
            if (Array.isArray(data.data)) setNotices(data.data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleNoticeDelete = async (notice) => {
        if (!window.confirm(`Delete this notice?\n\n“${notice.title}”\n\nIt will be removed from the website immediately.`)) return;
        try {
            const res = await fetch(`${API_BASE_URL}/api/notices/${notice._id}`, { method: 'DELETE', headers: authHeader() });
            const result = await res.json().catch(() => ({}));
            if (res.status === 401) {
                alert(result.error || 'Session expired. Please log in again.');
                return handleLogout();
            }
            if (!res.ok) return alert('Could not delete notice: ' + (result.error || res.statusText));
            setNotices(list => list.filter(n => n._id !== notice._id));
        } catch (err) {
            alert('Error deleting notice');
        }
    };

    const fetchGallery = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/gallery`);
            const data = await res.json();
            if (Array.isArray(data.data)) setGalleryPhotos(data.data);
        } catch (err) {
            console.error(err);
        }
    };

    // Albums offered in the dropdown: the built-in ones plus any created earlier from this panel.
    const albumOptions = [
        ...galleryCategories.filter(c => c.id !== 'all'),
        ...galleryPhotos
            .filter(p => !galleryCategories.some(c => c.id === p.category))
            .reduce((list, p) => (list.some(c => c.id === p.category) ? list : [...list, { id: p.category, label: p.categoryLabel || p.category, icon: '📸' }]), [])
    ];
    const albumLabel = (id) => albumOptions.find(c => c.id === id)?.label || id;

    const handlePhotoUpload = async (e) => {
        e.preventDefault();
        const isNew = photoAlbum === NEW_ALBUM;
        const category = isNew ? slugify(newAlbumName) : photoAlbum;
        const categoryLabel = isNew ? newAlbumName.trim() : albumLabel(photoAlbum);
        if (!category) return alert('Please enter a name for the new album.');
        if (photoFiles.length === 0) return alert('Please choose at least one photo.');

        setIsUploading(true);
        const failures = [];
        for (let i = 0; i < photoFiles.length; i++) {
            const file = photoFiles[i];
            setUploadStatus(`Uploading photo ${i + 1} of ${photoFiles.length}…`);
            try {
                const image = await shrinkPhoto(file);
                const formData = new FormData();
                formData.append('title', photoFiles.length > 1 ? `${photoTitle.trim()} (${i + 1})` : photoTitle.trim());
                formData.append('category', category);
                formData.append('categoryLabel', categoryLabel);
                formData.append('photo', image, file.type === 'image/gif' ? file.name : file.name.replace(/\.\w+$/, '') + '.jpg');
                const res = await fetch(`${API_BASE_URL}/api/gallery`, { method: 'POST', headers: authHeader(), body: formData });
                const result = await res.json().catch(() => ({}));
                if (res.status === 401) {
                    alert(result.error || 'Session expired. Please log in again.');
                    return handleLogout();
                }
                if (!res.ok) failures.push(`${file.name}: ${result.error || res.statusText}`);
            } catch (err) {
                failures.push(`${file.name}: ${err.message}`);
            }
        }
        setIsUploading(false);
        const uploaded = photoFiles.length - failures.length;
        setUploadStatus(`${uploaded} photo${uploaded === 1 ? '' : 's'} added to “${categoryLabel}”.`);
        if (failures.length) alert('Some photos could not be uploaded:\n\n' + failures.join('\n'));
        setPhotoFiles([]);
        setPhotoTitle('');
        setFileInputKey(k => k + 1);
        if (isNew && uploaded) { setPhotoAlbum(category); setNewAlbumName(''); }
        fetchGallery();
    };

    const handlePhotoDelete = async (photo) => {
        if (!window.confirm(`Delete “${photo.title}” from the gallery?`)) return;
        try {
            const res = await fetch(`${API_BASE_URL}/api/gallery/${photo.id}`, { method: 'DELETE', headers: authHeader() });
            const result = await res.json().catch(() => ({}));
            if (res.status === 401) {
                alert(result.error || 'Session expired. Please log in again.');
                return handleLogout();
            }
            if (!res.ok) return alert('Could not delete photo: ' + (result.error || res.statusText));
            setGalleryPhotos(list => list.filter(p => p.id !== photo.id));
        } catch (err) {
            alert('Error deleting photo');
        }
    };

    const fetchMessages = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/messages`);
            const data = await res.json();
            if (data.data) setMessages(data.data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleNoticeSubmit = async (e) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append('title', noticeTitle);
        formData.append('date', noticeDate);
        formData.append('content', noticeContent);
        if (noticeFile) {
            formData.append('pdf', noticeFile);
        }

        try {
            const res = await fetch(`${API_BASE_URL}/api/notices`, {
                method: 'POST',
                headers: authHeader(),
                body: formData
            });
            const result = await res.json();

            if (res.status === 401) {
                alert(result.error || 'Session expired. Please log in again.');
                return handleLogout();
            }
            if (res.ok) {
                fetchNotices();
                alert('Notice Posted Successfully!');
                setNoticeTitle('');
                setNoticeDate('');
                setNoticeContent('');
                setNoticeFile(null);
            } else {
                alert('Failed to post notice: ' + (result.error || 'Unknown error'));
            }
        } catch (err) {
            console.error(err);
            alert('Error posting notice');
        }
    };

    const handleResultSubmit = async (e) => {
        e.preventDefault();
        try {
            const res = await fetch(`${API_BASE_URL}/api/results`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    student_name: resultName,
                    roll_no: resultRollNo,
                    admission_no: resultAdmissionNo,
                    dob: resultDob,
                    class: resultClass,
                    marks: resultMarks
                })
            });
            const result = await res.json();

            if (res.ok) {
                alert('Result Uploaded Successfully!');
                setResultName('');
                setResultRollNo('');
                setResultAdmissionNo('');
                setResultDob('');
                setResultClass('');
                setResultMarks({ Math: '', Science: '', English: '', Hindi: '', SST: '' });
            } else {
                alert('Failed to upload result: ' + (result.error || 'Unknown error'));
            }
        } catch (err) {
            console.error(err);
            alert('Error uploading result');
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('token');
        navigate('/login');
    };

    return (
        <div className="container page-content">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <h1>Admin Dashboard</h1>
                <button onClick={handleLogout} className="btn" style={{ background: '#dc3545', color: 'white' }}>Logout</button>
            </div>

            <div className="admin-tabs" style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
                <button
                    className={`btn ${activeTab === 'notices' ? 'btn-primary' : ''}`}
                    style={{ background: activeTab !== 'notices' ? '#ccc' : '' }}
                    onClick={() => setActiveTab('notices')}
                >
                    Post Notice
                </button>
                <button
                    className={`btn ${activeTab === 'results' ? 'btn-primary' : ''}`}
                    style={{ background: activeTab !== 'results' ? '#ccc' : '' }}
                    onClick={() => setActiveTab('results')}
                >
                    Upload Result
                </button>
                <button
                    className={`btn ${activeTab === 'gallery' ? 'btn-primary' : ''}`}
                    style={{ background: activeTab !== 'gallery' ? '#ccc' : '' }}
                    onClick={() => setActiveTab('gallery')}
                >
                    Gallery Photos
                </button>
                <button
                    className={`btn ${activeTab === 'messages' ? 'btn-primary' : ''}`}
                    style={{ background: activeTab !== 'messages' ? '#ccc' : '' }}
                    onClick={() => setActiveTab('messages')}
                >
                    Messages
                </button>
            </div>

            {/* Notice Tab */}
            {activeTab === 'notices' && (
                <div className="tab-content glass" style={{ padding: '2rem', borderRadius: '8px' }}>
                    <h3>Post New Notice</h3>
                    <form onSubmit={handleNoticeSubmit}>
                        <div className="form-group">
                            <label>Title</label>
                            <input type="text" required value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label>Date</label>
                            <input type="date" required value={noticeDate} onChange={(e) => setNoticeDate(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label>Content</label>
                            <textarea required rows="4" value={noticeContent} onChange={(e) => setNoticeContent(e.target.value)}></textarea>
                        </div>
                        <div className="form-group" style={{ background: 'rgba(0,0,0,0.05)', padding: '1rem', borderRadius: '8px', border: '1px dashed #ccc' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                                <span style={{ fontSize: '1.5rem' }}>📎</span>
                                <strong>Attach PDF File</strong> (Optional)
                            </label>
                            <input type="file" accept="application/pdf" onChange={(e) => setNoticeFile(e.target.files[0])} style={{ marginTop: '0.5rem' }} />
                        </div>
                        <button type="submit" className="btn btn-primary">Post Notice</button>
                    </form>

                    <h3 style={{ marginTop: '2.5rem' }}>Posted Notices ({notices.length})</h3>
                    {notices.length === 0 ? <p>No notices posted yet.</p> : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {notices.map(notice => (
                                <div key={notice._id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', background: '#fff', padding: '0.9rem 1rem', borderRadius: '10px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
                                    <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                                        <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{notice.title}</div>
                                        <small style={{ color: '#667' }}>
                                            📅 {(notice.date || '').split('-').reverse().join('/')}{notice.filePath ? ' · 📄 PDF attached' : ''}
                                        </small>
                                    </div>
                                    <button type="button" className="btn" onClick={() => handleNoticeDelete(notice)} style={{ padding: '0.35rem 0.9rem', fontSize: '0.85rem', background: '#dc3545', color: '#fff' }}>
                                        Delete
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Results Tab */}
            {activeTab === 'results' && (
                <div className="tab-content glass" style={{ padding: '2rem', borderRadius: '8px' }}>
                    <h3>Upload Student Result</h3>
                    <form onSubmit={handleResultSubmit}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div className="form-group">
                                <label>Student Name</label>
                                <input type="text" required value={resultName} onChange={(e) => setResultName(e.target.value)} />
                            </div>
                            <div className="form-group">
                                <label>Class</label>
                                <input type="text" required value={resultClass} onChange={(e) => setResultClass(e.target.value)} />
                            </div>
                            <div className="form-group">
                                <label>Roll Number</label>
                                <input type="text" required value={resultRollNo} onChange={(e) => setResultRollNo(e.target.value)} />
                            </div>
                            <div className="form-group">
                                <label>Admission Number</label>
                                <input type="text" required value={resultAdmissionNo} onChange={(e) => setResultAdmissionNo(e.target.value)} />
                            </div>
                            <div className="form-group">
                                <label>Date of Birth</label>
                                <input type="date" required value={resultDob} onChange={(e) => setResultDob(e.target.value)} />
                            </div>
                        </div>

                        <h4 style={{ marginTop: '1.5rem', marginBottom: '1rem', borderBottom: '1px solid #ccc', paddingBottom: '0.5rem' }}>Subjects & Marks</h4>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                            {Object.keys(resultMarks).map((subject) => (
                                <div key={subject} className="form-group">
                                    <label>{subject}</label>
                                    <input
                                        type="number"
                                        required
                                        value={resultMarks[subject]}
                                        onChange={(e) => setResultMarks({ ...resultMarks, [subject]: e.target.value })}
                                    />
                                </div>
                            ))}
                        </div>

                        <button type="submit" className="btn btn-primary" style={{ marginTop: '1rem' }}>Upload Result</button>
                    </form>
                </div>
            )}

            {/* Gallery Tab */}
            {activeTab === 'gallery' && (
                <div className="tab-content glass" style={{ padding: '2rem', borderRadius: '8px' }}>
                    <h3>Add Photos to Gallery</h3>
                    <form onSubmit={handlePhotoUpload}>
                        <div className="form-group">
                            <label>Album</label>
                            <select value={photoAlbum} onChange={(e) => setPhotoAlbum(e.target.value)} disabled={isUploading}>
                                {albumOptions.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
                                <option value={NEW_ALBUM}>➕ Create a new album…</option>
                            </select>
                        </div>
                        {photoAlbum === NEW_ALBUM && (
                            <div className="form-group">
                                <label>New album name</label>
                                <input type="text" required placeholder="e.g. Annual Day 2026" value={newAlbumName} onChange={(e) => setNewAlbumName(e.target.value)} disabled={isUploading} />
                            </div>
                        )}
                        <div className="form-group">
                            <label>Photo title / caption</label>
                            <input type="text" required placeholder="e.g. Students performing a folk dance" value={photoTitle} onChange={(e) => setPhotoTitle(e.target.value)} disabled={isUploading} />
                            {photoFiles.length > 1 && <small>With several photos, each gets this title plus a number: (1), (2), …</small>}
                        </div>
                        <div className="form-group" style={{ background: 'rgba(0,0,0,0.05)', padding: '1rem', borderRadius: '8px', border: '1px dashed #ccc' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span style={{ fontSize: '1.5rem' }}>🖼️</span>
                                <strong>Choose photos</strong> (you can select several at once)
                            </label>
                            <input key={fileInputKey} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setPhotoFiles(Array.from(e.target.files))} disabled={isUploading} style={{ marginTop: '0.5rem' }} />
                            {photoFiles.length > 0 && <p style={{ margin: '0.5rem 0 0' }}>{photoFiles.length} photo{photoFiles.length === 1 ? '' : 's'} selected</p>}
                        </div>
                        <button type="submit" className="btn btn-primary" disabled={isUploading}>
                            {isUploading ? 'Uploading…' : 'Upload to Gallery'}
                        </button>
                        {uploadStatus && <p style={{ marginTop: '0.75rem', fontWeight: 600, color: '#003366' }}>{uploadStatus}</p>}
                    </form>

                    <h3 style={{ marginTop: '2.5rem' }}>Photos added from this panel ({galleryPhotos.length})</h3>
                    <p style={{ marginTop: 0, color: '#556' }}>These appear on the Gallery page along with the school's original photos. The original photos are part of the website files and are not listed here.</p>
                    {galleryPhotos.length === 0 ? <p>No photos uploaded yet.</p> : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '1rem' }}>
                            {galleryPhotos.map(photo => (
                                <div key={photo.id} style={{ background: '#fff', borderRadius: '10px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
                                    <img src={`${API_BASE_URL}${photo.src}`} alt={photo.title} loading="lazy" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />
                                    <div style={{ padding: '0.6rem' }}>
                                        <div style={{ fontWeight: 600, fontSize: '0.9rem', overflowWrap: 'anywhere' }}>{photo.title}</div>
                                        <small style={{ color: '#667' }}>{albumLabel(photo.category)}</small>
                                        <button type="button" className="btn" onClick={() => handlePhotoDelete(photo)} style={{ display: 'block', marginTop: '0.5rem', padding: '0.25rem 0.6rem', fontSize: '0.8rem', background: '#dc3545', color: '#fff' }}>
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Messages Tab */}
            {activeTab === 'messages' && (
                <div className="tab-content glass" style={{ padding: '2rem', borderRadius: '8px' }}>
                    <h3>Inbox ({messages.length})</h3>
                    <div className="messages-list">
                        {messages.length === 0 ? <p>No messages found.</p> : (
                            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
                                <thead>
                                    <tr style={{ background: '#f8f9fa' }}>
                                        <th style={{ padding: '1rem', textAlign: 'left' }}>Date</th>
                                        <th style={{ padding: '1rem', textAlign: 'left' }}>Name</th>
                                        <th style={{ padding: '1rem', textAlign: 'left' }}>Subject</th>
                                        <th style={{ padding: '1rem', textAlign: 'left' }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {messages.map(msg => (
                                        <tr key={msg._id} style={{ borderBottom: '1px solid #eee' }}>
                                            <td style={{ padding: '1rem' }}>{msg.date}</td>
                                            <td style={{ padding: '1rem' }}>{msg.name} <br /><small>{msg.email}</small></td>
                                            <td style={{ padding: '1rem' }}>{msg.subject}</td>
                                            <td style={{ padding: '1rem' }}>
                                                <button className="btn" style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem' }} onClick={() => alert(msg.message)}>View</button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default Admin;
