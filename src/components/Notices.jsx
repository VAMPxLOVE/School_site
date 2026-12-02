import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '../config';

const NUMBERED = /^\s*(\d+)[.)]\s+(.*)$/;
const BULLET = /^\s*[-•*]\s+(.*)$/;
const EMOJI_START = /^\p{Extended_Pictographic}/u;

// A short line that opens with an emoji, or is written fully in capitals, is treated as a sub-heading.
const isSubhead = (line) => {
    const text = line.trim();
    if (text.length > 70) return false;
    if (EMOJI_START.test(text)) return true;
    const letters = text.replace(/[^\p{L}]/gu, '');
    return letters.length >= 4 && letters === letters.toUpperCase();
};

// Turns the plain text typed in the admin panel into paragraphs, sub-headings and lists,
// keeping the line breaks and blank lines exactly as they were entered.
const renderNoticeContent = (content) => {
    const blocks = [];
    let current = null;
    const flush = () => {
        if (current) blocks.push(current);
        current = null;
    };

    String(content || '').replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
        if (!line.trim()) return flush();

        const numbered = line.match(NUMBERED);
        const bullet = line.match(BULLET);
        if (numbered) {
            if (current?.type !== 'ol') { flush(); current = { type: 'ol', start: Number(numbered[1]), items: [] }; }
            current.items.push(numbered[2]);
        } else if (bullet) {
            if (current?.type !== 'ul') { flush(); current = { type: 'ul', items: [] }; }
            current.items.push(bullet[1]);
        } else if (isSubhead(line)) {
            flush();
            blocks.push({ type: 'subhead', text: line.trim() });
        } else {
            if (current?.type !== 'p') { flush(); current = { type: 'p', lines: [] }; }
            current.lines.push(line.trim());
        }
    });
    flush();

    return blocks.map((block, i) => {
        if (block.type === 'subhead') return <h4 key={i} className="notice-subhead">{block.text}</h4>;
        if (block.type === 'ol') return <ol key={i} start={block.start}>{block.items.map((item, j) => <li key={j}>{item}</li>)}</ol>;
        if (block.type === 'ul') return <ul key={i}>{block.items.map((item, j) => <li key={j}>{item}</li>)}</ul>;
        return (
            <p key={i}>
                {block.lines.map((text, j) => (
                    <React.Fragment key={j}>{j > 0 && <br />}{text}</React.Fragment>
                ))}
            </p>
        );
    });
};

const Notices = () => {
    const [notices, setNotices] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchNotices = async () => {
            try {
                console.log(`🔌 Fetching notices from: ${API_BASE_URL}/api/notices`);
                const res = await fetch(`${API_BASE_URL}/api/notices`);
                const data = await res.json();

                if (data && data.data && Array.isArray(data.data)) {
                    setNotices(data.data);
                } else {
                    console.warn('⚠️ Received unexpected notice data format:', data);
                    setNotices([]); // Fallback to empty list
                }
            } catch (err) {
                console.error('❌ Error fetching notices:', err);
                setNotices([]);
            } finally {
                // Ensure loading is ALWAYS stopped
                setLoading(false);
            }
        };
        fetchNotices();
    }, []);

    return (
        <div className="notice-page-container">
            <div className="container">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                    <h1 style={{ color: '#003366', fontSize: '3rem', margin: 0, textShadow: 'none' }}>Notice Archive</h1>
                    <Link to="/login" className="btn btn-primary" style={{ borderRadius: '20px', boxShadow: '0 0 15px rgba(0, 80, 158, 0.5)' }}>Admin Login</Link>
                </div>
                <p style={{ color: '#445566', fontSize: '1.1rem', maxWidth: '600px' }}>
                    Stay updated with the latest news, announcements, and official communications from D.R.P. CONVENT PUBLIC SCHOOL.
                </p>

                <div className="notice-feed">
                    {loading ? (
                        <p style={{ color: '#003366' }}>Loading updates...</p>
                    ) : notices.length > 0 ? (
                        notices.map((notice, index) => (
                            <article key={index} className="ios-card">
                                <div className="notice-date-pill">📅 {notice.date.split('-').reverse().join('/')}</div>
                                <h3 className="ios-title">{notice.title}</h3>
                                <div className="ios-content">{renderNoticeContent(notice.content)}</div>
                                {notice.filePath && (
                                    <a href={notice.filePath} target="_blank" rel="noopener noreferrer" className="btn-glass">
                                        📄 View PDF
                                    </a>
                                )}
                            </article>
                        ))
                    ) : (
                        <p>No notices found.</p>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Notices;
