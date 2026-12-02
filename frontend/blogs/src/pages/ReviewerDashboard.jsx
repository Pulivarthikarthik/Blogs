import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '../routes';
import './EmpDashboard.css';
import './ReviewerDashboard.css';
import collabimg from '../assets/collabimg.png';

const BACKEND = 'http://localhost:5000';

const getNameFromEmail = (email = '') => {
    const firstName = email.split('@')[0].split('.')[0];
    return firstName.charAt(0).toUpperCase() + firstName.slice(1);
};

const calcReadTime = (html = '') => {
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return Math.max(1, Math.ceil(text.split(/\s+/).length / 200));
};

const ReviewerDashboard = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const user = location.state?.user;

    const [articles, setArticles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(false);
    const [activeTab, setActiveTab] = useState('pending');
    const scrollRef = useRef(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);
    const [scrollProgress, setScrollProgress] = useState(0);

    useEffect(() => {
        if (!user) { navigate(ROUTES.login); return; }
        loadArticles();
    }, [user, navigate]);

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollLeft = 0;
        setTimeout(updateChevrons, 50);
    }, [activeTab, articles]);

    function loadArticles() {
        setLoading(true);
        setFetchError(false);
        fetch(`${BACKEND}/api/articles/review`)
            .then(r => {
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                return r.json();
            })
            .then(data => setArticles(data.articles || []))
            .catch(() => { setArticles([]); setFetchError(true); })
            .finally(() => setLoading(false));
    }

    function updateChevrons() {
        const el = scrollRef.current;
        if (!el) return;
        setCanScrollLeft(el.scrollLeft > 0);
        setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
        const progress = el.scrollWidth <= el.clientWidth
            ? 0
            : (el.scrollLeft / (el.scrollWidth - el.clientWidth)) * 100;
        setScrollProgress(progress);
    }

    const scrollLeft = () => scrollRef.current?.scrollBy({ left: -400, behavior: 'smooth' });
    const scrollRight = () => scrollRef.current?.scrollBy({ left: 400, behavior: 'smooth' });

    const [downloading, setDownloading] = useState(false);

    const handleDownload = async () => {
        setDownloading(true);
        try {
            const res = await fetch(`${BACKEND}/api/export-inquiries`);
            if (!res.ok) throw new Error('Failed to export');
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Website_Inquiries_${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            alert('Download failed. Make sure the backend is running.');
        } finally {
            setDownloading(false);
        }
    };

    if (!user) return null;

    const displayName = getNameFromEmail(user.email);
    const displayRole = user.designation || (user.role.charAt(0).toUpperCase() + user.role.slice(1));
    const initial = displayName.charAt(0).toUpperCase();
    const filtered = articles.filter(a => a.status === activeTab);

    return (
        <div className="emp-page">

            {/* NAVBAR */}
            <nav className="emp-navbar">
                <img src={collabimg} alt="Collabridge" className="emp-nav-logo" />
                <div className="rev-nav-right">
                    <button
                        id="download-inquiries-btn"
                        className="rev-download-btn"
                        onClick={handleDownload}
                        disabled={downloading}
                    >
                        {downloading ? (
                            <>
                                <svg className="rev-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
                                Exporting...
                            </>
                        ) : (
                            <>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                                Download logs
                            </>
                        )}
                    </button>
                    <div className="emp-nav-profile">
                        <div className="emp-avatar">{initial}</div>
                        <div className="emp-nav-info">
                            <span className="emp-nav-name">{displayName}</span>
                            <span className="emp-nav-role">{displayRole}</span>
                        </div>
                    </div>
                </div>
            </nav>

            {/* MAIN */}
            <main className="emp-main">
                <div className="emp-header" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 0, marginBottom: 24 }}>
                    <h1 className="emp-title">Review Articles</h1>
                    <p className="emp-subtitle">All your Reviewed articles at a glance.</p>
                </div>

                {/* TOGGLE */}
                <div className="rev-tabs">
                    <button
                        className={`rev-tab${activeTab === 'pending' ? ' rev-tab--active' : ''}`}
                        onClick={() => setActiveTab('pending')}
                    >
                        Pending
                    </button>
                    <button
                        className={`rev-tab${activeTab === 'published' ? ' rev-tab--active' : ''}`}
                        onClick={() => setActiveTab('published')}
                    >
                        Published
                    </button>
                </div>

                {/* CONTENT */}
                {loading ? (
                    <p className="emp-status-text">Loading...</p>
                ) : fetchError ? (
                    <div className="emp-banner emp-banner--error">
                        Failed to load articles. Make sure the backend server is running.
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="emp-empty">
                        <p>No {activeTab} articles at the moment.</p>
                    </div>
                ) : (
                    <div className="emp-grid-wrapper">
                        {canScrollLeft && (
                            <button className="emp-chevron emp-chevron--left" onClick={scrollLeft}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="15 18 9 12 15 6" />
                                </svg>
                            </button>
                        )}

                        <div className="emp-grid" ref={scrollRef} onScroll={updateChevrons}>
                            {filtered.map(article => {
                                const date = new Date(article.created_at).toLocaleDateString('en-US', {
                                    month: 'short', day: 'numeric', year: 'numeric'
                                });
                                const readTime = calcReadTime(article.content);
                                const plainText = new DOMParser().parseFromString(article.content, 'text/html').body.textContent || '';
                                const excerpt = plainText.length > 180
                                    ? plainText.slice(0, 180) + '…'
                                    : plainText;
                                const category = article.category || 'Article';

                                return (
                                    <div key={article.id} className="emp-card rev-card">
                                        <div className="emp-card-img">
                                            <img
                                                src={`${BACKEND}/api/articles/${article.id}/image`}
                                                onError={(e) => { e.target.style.display = 'none'; }}
                                                alt={article.title}
                                            />
                                            <span className={`emp-status-badge emp-status-badge--${article.status}`}>
                                                {article.status}
                                            </span>
                                        </div>
                                        <div className="emp-card-body">
                                            <div className="emp-card-meta">
                                                <span className="emp-card-meta-item">
                                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6A7282" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
                                                    </svg>
                                                    {date}
                                                </span>
                                                <span className="emp-card-meta-item">
                                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6A7282" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                        <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                                                    </svg>
                                                    {readTime} min read
                                                </span>
                                            </div>
                                            <span className="emp-card-category">{category}</span>
                                            <h3 className="emp-card-title">{article.title}</h3>
                                            <p className="emp-card-excerpt">{excerpt}</p>
                                            <div
                                                className="emp-card-read"
                                                style={{ cursor: 'pointer' }}
                                                onClick={() => navigate(ROUTES.postArticle, { state: { user, article } })}
                                            >
                                                Read Article
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E31F25" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
                                                </svg>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {canScrollRight && (
                            <button className="emp-chevron emp-chevron--right" onClick={scrollRight}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="9 18 15 12 9 6" />
                                </svg>
                            </button>
                        )}
                    </div>
                )}

                <div className="emp-progress-track">
                    <div className="emp-progress-bar" style={{ width: `${scrollProgress}%` }} />
                </div>
            </main>

        </div>
    );
};

export default ReviewerDashboard;