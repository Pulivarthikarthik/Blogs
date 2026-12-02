import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '../routes';
import './PostArticle.css';
import collabimg from '../assets/collabimg.png';
import Quill from 'quill';
import 'quill/dist/quill.snow.css';

const BACKEND = 'http://localhost:5000';

const QUILL_TOOLBAR_HTML = `
<span class="ql-formats">
    <select class="ql-header" data-testid="ql-header">
        <option value="1"></option>
        <option value="2"></option>
        <option value="3"></option>
        <option value=""></option>
    </select>
</span>
<span class="ql-formats">
    <button class="ql-bold" type="button"></button>
    <button class="ql-italic" type="button"></button>
    <button class="ql-underline" type="button"></button>
    <button class="ql-strike" type="button"></button>
</span>
<span class="ql-formats">
    <button class="ql-blockquote" type="button"></button>
    <button class="ql-code-block" type="button"></button>
</span>
<span class="ql-formats">
    <button class="ql-list" value="ordered" type="button"></button>
    <button class="ql-list" value="bullet" type="button"></button>
</span>
<span class="ql-formats">
    <button class="ql-link" type="button"></button>
</span>
<span class="ql-formats">
    <button class="ql-clean" type="button"></button>
</span>
`;

const getNameFromEmail = (email = '') => {
    const firstName = email.split('@')[0].split('.')[0];
    return firstName.charAt(0).toUpperCase() + firstName.slice(1);
};

const htmlToPlainText = (html) => {
    if (!html) return '';
    return html
        // Headings → UPPERCASE + double newline
        .replace(/<h1[^>]*>(.*?)<\/h1>/gi, (_, t) => `\n${t.replace(/<[^>]+>/g, '').toUpperCase()}\n\n`)
        .replace(/<h2[^>]*>(.*?)<\/h2>/gi, (_, t) => `\n${t.replace(/<[^>]+>/g, '').toUpperCase()}\n\n`)
        .replace(/<h3[^>]*>(.*?)<\/h3>/gi, (_, t) => `\n${t.replace(/<[^>]+>/g, '')}\n\n`)
        // List items → bullet points
        .replace(/<li[^>]*>(.*?)<\/li>/gi, (_, t) => `• ${t.replace(/<[^>]+>/g, '').trim()}\n`)
        // Block elements → newlines
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<blockquote[^>]*>/gi, '"')
        .replace(/<\/blockquote>/gi, '"\n\n')
        .replace(/<\/pre>/gi, '\n\n')
        // Decode common HTML entities
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&nbsp;/gi, ' ')
        // Strip remaining tags
        .replace(/<[^>]+>/g, '')
        // Collapse excessive blank lines (max 2 consecutive)
        .replace(/\n{3,}/g, '\n\n')
        .trim();
};

const PostArticle = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const user = location.state?.user;
    const existingArticle = location.state?.article;
    const reviewMode = !!existingArticle;
    const viewMode = reviewMode && existingArticle?.status === 'published';

    const [form, setForm] = useState({
        title: existingArticle?.title || '',
        content: existingArticle?.content || ''
    });
    const [image, setImage] = useState(null);
    const [imagePreview, setImagePreview] = useState(
        existingArticle ? `${BACKEND}/api/articles/${existingArticle.id}/image` : null
    );
    const [submitting, setSubmitting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [publishing, setPublishing] = useState(false);
    const [result, setResult] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [showPublishWarning, setShowPublishWarning] = useState(false);
    const [showSubmitWarning, setShowSubmitWarning] = useState(false);
    const [autoSaveMsg, setAutoSaveMsg] = useState(null); // 'saving' | 'saved' | null
    const editorContainerRef = useRef(null);
    const quillRef = useRef(null);
    const toolbarRef = useRef(null);
    const isFirstRender = useRef(true);
    const autoSaveTimer = useRef(null);

    useEffect(() => {
        if (!user) navigate(ROUTES.login);
    }, [user, navigate]);

    // Autosave: fires 2s after reviewer stops typing (pending mode only)
    useEffect(() => {
        if (!reviewMode || viewMode) return;
        if (isFirstRender.current) { isFirstRender.current = false; return; }
        clearTimeout(autoSaveTimer.current);
        setAutoSaveMsg('saving');
        autoSaveTimer.current = setTimeout(async () => {
            const plainContent = new DOMParser().parseFromString(form.content, 'text/html').body.textContent?.trim() || '';
            if (!form.title.trim() || !plainContent) { setAutoSaveMsg(null); return; }
            try {
                const fd = new FormData();
                fd.append('title', form.title);
                fd.append('content', form.content);
                if (image) fd.append('image', image);
                const res = await fetch(`${BACKEND}/api/articles/${existingArticle.id}`, { method: 'PUT', body: fd });
                if (res.ok) {
                    setAutoSaveMsg('saved');
                    setTimeout(() => setAutoSaveMsg(null), 2500);
                } else { setAutoSaveMsg(null); }
            } catch { setAutoSaveMsg(null); }
        }, 2000);
        return () => clearTimeout(autoSaveTimer.current);
    }, [form, image]);

    // Quill init (edit mode only)
    useEffect(() => {
        const wrapper = editorContainerRef.current;
        if (viewMode || !wrapper || !toolbarRef.current || quillRef.current) return;

        // Important: Quill mutates toolbar DOM (e.g., converts <select> into a picker).
        // If React renders toolbar children, subsequent re-renders can clobber Quill's DOM.
        // So keep the toolbar container childless in React and inject HTML once here.
        toolbarRef.current.innerHTML = QUILL_TOOLBAR_HTML;

        // Mount Quill on a fresh inner div so cleanup can simply clear the wrapper
        const mountDiv = document.createElement('div');
        wrapper.appendChild(mountDiv);

        // Save toolbar HTML before Quill modifies it (needed for StrictMode cleanup)
        const savedToolbarHTML = toolbarRef.current.innerHTML;
        const savedToolbarClass = toolbarRef.current.className;

        let lastRange = null; // must be before Quill init so handler closes over it

        const q = new Quill(mountDiv, {
            theme: 'snow',
            placeholder: 'Write here…',
            modules: {
                toolbar: {
                    container: toolbarRef.current,
                    handlers: {
                        header: function(value) {
                            // Clicking picker items can blur the editor and clear selection.
                            // Recover a usable selection before formatting.
                            this.quill.focus();
                            const range = this.quill.getSelection() || lastRange;
                            if (range) {
                                this.quill.setSelection(range.index, range.length, 'api');
                            }

                            const headerValue = value === null || value === undefined || value === '' || value === false
                                ? false
                                : parseInt(value, 10);
                            if (range) {
                                // Header is a line format; formatLine is more reliable than format()
                                this.quill.formatLine(range.index, range.length, 'header', headerValue, 'user');
                            } else {
                                this.quill.format('header', headerValue, 'user');
                            }
                        }
                    }
                }
            }
        });

        // Ensure header handler is definitely registered (Quill v2 picker events can be finicky)
        const toolbarModule = q.getModule('toolbar');
        if (toolbarModule?.addHandler) {
            toolbarModule.addHandler('header', (value) => {
                q.focus();
                const range = q.getSelection() || lastRange;
                if (range) {
                    q.setSelection(range.index, range.length, 'api');
                }
                const headerValue = value === null || value === undefined || value === '' || value === false
                    ? false
                    : parseInt(value, 10);
                if (range) q.formatLine(range.index, range.length, 'header', headerValue, 'user');
                else q.format('header', headerValue, 'user');
            });
        }

        if (form.content) q.clipboard.dangerouslyPasteHTML(form.content);
        q.on('text-change', () => {
            setForm(prev => ({ ...prev, content: q.root.innerHTML }));
        });
        q.on('selection-change', (range) => {
            if (range) lastRange = range;
        });
        quillRef.current = q;

        return () => {
            q.off('text-change');
            q.off('selection-change');
            quillRef.current = null;
            wrapper.innerHTML = '';
            // Restore toolbar to its original React-rendered state so StrictMode's
            // second effect run gets a clean toolbar for Quill to process again
            if (toolbarRef.current) {
                toolbarRef.current.innerHTML = savedToolbarHTML;
                toolbarRef.current.className = savedToolbarClass;
            }
        };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) { setImage(file); setImagePreview(URL.createObjectURL(file)); }
    };

    const removeImage = () => { setImage(null); setImagePreview(null); };

    // const applyFormat = (type) => {
    //     const textarea = contentRef.current;
    //     if (!textarea) return;
    //     const start = textarea.selectionStart;
    //     const end = textarea.selectionEnd;
    //     const selected = form.content.substring(start, end);
    //     const before = form.content.substring(0, start);
    //     const after = form.content.substring(end);
    //     const formats = {
    //         bold:     `**${selected || 'bold text'}**`,
    //         bullet:   `\n- ${selected || 'list item'}`,
    //         quote:    `\n> ${selected || 'quote'}`,
    //         numbered: `\n1. ${selected || 'list item'}`,
    //         link:     `[${selected || 'link text'}](url)`,
    //         code:     `\`${selected || 'code'}\``,
    //     };
    //     const inserted = formats[type] || selected;
    //     setForm({ ...form, content: before + inserted + after });
    //     setTimeout(() => {
    //         textarea.focus();
    //         textarea.setSelectionRange(start, start + inserted.length);
    //     }, 0);
    // };

    const handleSubmit = async (bypassWarning = false) => {
        const plainContent = new DOMParser().parseFromString(form.content, 'text/html').body.textContent?.trim() || '';
        if (!form.title.trim() || !plainContent) {
            setResult({ success: false, message: 'Title and content are required.' }); return;
        }
        if (!image) {
            setResult({ success: false, message: 'Please add a cover image.' }); return;
        }
        const formattedText = htmlToPlainText(form.content);
        if (formattedText.length > 2880 && !bypassWarning) {
            setShowSubmitWarning(true);
            return;
        }
        setShowSubmitWarning(false);
        setSubmitting(true); setResult(null);
        try {
            const formData = new FormData();
            formData.append('userId', user.id);
            formData.append('title', form.title);
            formData.append('content', form.content);
            if (image) formData.append('image', image);  // only if reviewer changed it
            const res = await fetch(`${BACKEND}/api/articles/submit`, { method: 'POST', body: formData });
            const data = await res.json();
            if (res.ok) { navigate(ROUTES.dashboard, { state: { user } }); }
            else { setResult({ success: false, message: data.error }); }
        } catch { setResult({ success: false, message: 'Could not connect to the backend server.' }); }
        finally { setSubmitting(false); }
    };

    const handleSave = async () => {
        if (!form.title.trim() || !form.content.trim()) {
            setResult({ success: false, message: 'Title and content are required.' }); return;
        }
        clearTimeout(autoSaveTimer.current);
        setAutoSaveMsg(null);
        setSaving(true); setResult(null);
        try {
            const fd = new FormData();
            fd.append('title', form.title);
            fd.append('content', form.content);
            if (image) fd.append('image', image);
            const res = await fetch(`${BACKEND}/api/articles/${existingArticle.id}`, {
                method: 'PUT',
                body: fd
            });
            if (res.ok) {
                setResult({ success: true, message: 'Changes saved successfully.' });
                setTimeout(() => setResult(null), 3000);
            }
            else { const data = await res.json(); setResult({ success: false, message: data.error }); }
        } catch { setResult({ success: false, message: 'Could not connect to the backend server.' }); }
        finally { setSaving(false); }
    };

    const handlePublish = async (bypassWarning = false) => {
        const plainText = htmlToPlainText(form.content);
        if (plainText.length > 2880 && !bypassWarning) {
            setShowPublishWarning(true);
            return;
        }
        setShowPublishWarning(false);
        setPublishing(true); setResult(null);
        try {
            const formData = new FormData();
            formData.append('userId', user.id);
            formData.append('title', form.title);
            formData.append('content', form.content);
            formData.append('articleId', existingArticle.id);
            try {
                const imgRes = await fetch(`${BACKEND}/api/articles/${existingArticle.id}/image`);
                if (imgRes.ok) { formData.append('image', await imgRes.blob(), 'article-image'); }
            } catch { /* no image */ }
            const res = await fetch(`${BACKEND}/api/linkedin/post`, { method: 'POST', body: formData });
            if (res.ok) { navigate(ROUTES.reviewerDashboard, { state: { user } }); }
            else { 
                const data = await res.json(); 
                if (res.status === 401 && data.error && (data.error.includes('expired') || data.error.includes('not connected'))) {
                    window.location.href = `${BACKEND}/api/linkedin/admin-auth`;
                    return;
                }
                setResult({ success: false, message: data.error || 'Failed to publish.' }); 
            }
        } catch { setResult({ success: false, message: 'Could not connect to the backend server.' }); }
        finally { setPublishing(false); }
    };

    const handleDeleteClick = () => {
        setShowConfirm(true);
    };

    const handleDeleteConfirm = async () => {
        setShowConfirm(false);
        setDeleting(true);
        try {
            const res = await fetch(`${BACKEND}/api/articles/${existingArticle.id}`, { method: 'DELETE' });
            if (res.ok) { navigate(ROUTES.reviewerDashboard, { state: { user } }); }
            else { const data = await res.json(); setResult({ success: false, message: data.error }); }
        } catch { setResult({ success: false, message: 'Could not connect to server.' }); }
        finally { setDeleting(false); }
    };

    if (!user) return null;

    const displayName = getNameFromEmail(user.email);
    const displayRole = user.designation || (user.role.charAt(0).toUpperCase() + user.role.slice(1));
    const initial = displayName.charAt(0).toUpperCase();
    const backPath = reviewMode ? ROUTES.reviewerDashboard : ROUTES.dashboard;

    return (
        <div className="pa-page">
            {/* FIXED TOAST NOTIFICATIONS */}
            {autoSaveMsg && (
                <div className="pa-toast pa-toast--autosave">
                    {autoSaveMsg === 'saving' ? (
                        <><span className="pa-autosave-spinner" />Autosaving…</>
                    ) : (
                        <>✓ Changes autosaved</>
                    )}
                </div>
            )}
            {result && (
                <div className={`pa-toast ${result.success ? 'pa-toast--success' : 'pa-toast--error'}`}>
                    {result.message}
                    <button className="pa-result-close" onClick={() => setResult(null)}>×</button>
                </div>
            )}

            {showConfirm && (
                <div className="pa-modal-overlay" onClick={() => setShowConfirm(false)}>
                    <div className="pa-modal" onClick={e => e.stopPropagation()}>
                        <div className="pa-modal-header">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#E31F25" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                                <line x1="12" y1="9" x2="12" y2="13"></line>
                                <line x1="12" y1="17" x2="12.01" y2="17"></line>
                            </svg>
                            <h3 className="pa-modal-title">Delete Article</h3>
                        </div>
                        <p className="pa-modal-message">
                            Are you sure you want to delete this article? This action will permanently remove it from your dashboard and from LinkedIn.
                        </p>
                        <div className="pa-modal-actions">
                            <button type="button" className="pa-modal-btn pa-modal-btn--cancel" onClick={() => setShowConfirm(false)}>
                                Cancel
                            </button>
                            <button type="button" className="pa-modal-btn pa-modal-btn--confirm" onClick={handleDeleteConfirm}>
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showPublishWarning && (
                <div className="pa-modal-overlay" onClick={() => setShowPublishWarning(false)}>
                    <div className="pa-modal" onClick={e => e.stopPropagation()}>
                        <div className="pa-modal-header">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F5A623" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                                <line x1="12" y1="9" x2="12" y2="13"></line>
                                <line x1="12" y1="17" x2="12.01" y2="17"></line>
                            </svg>
                            <h3 className="pa-modal-title" style={{ color: '#F5A623' }}>Character Limit Warning</h3>
                        </div>
                        <p className="pa-modal-message">
                            Your article contains {htmlToPlainText(form.content).length} characters of formatted plain text, which exceeds the LinkedIn post limit of 2880 characters.
                            <br /><br />
                            Publishing will automatically trim the post to 2880 characters and append an ellipsis ("...").
                            Do you want to publish the trimmed version?
                        </p>
                        <div className="pa-modal-actions">
                            <button type="button" className="pa-modal-btn pa-modal-btn--cancel" onClick={() => setShowPublishWarning(false)}>
                                Cancel
                            </button>
                            <button type="button" className="pa-modal-btn pa-modal-btn--confirm" style={{ background: '#F5A623' }} onClick={() => handlePublish(true)}>
                                Publish Anyway
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showSubmitWarning && (
                <div className="pa-modal-overlay" onClick={() => setShowSubmitWarning(false)}>
                    <div className="pa-modal" onClick={e => e.stopPropagation()}>
                        <div className="pa-modal-header">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F5A623" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                                <line x1="12" y1="9" x2="12" y2="13"></line>
                                <line x1="12" y1="17" x2="12.01" y2="17"></line>
                            </svg>
                            <h3 className="pa-modal-title" style={{ color: '#F5A623' }}>Character Limit Warning</h3>
                        </div>
                        <p className="pa-modal-message">
                            Your article contains {htmlToPlainText(form.content).length} characters of formatted plain text, which exceeds the LinkedIn post limit of 2880 characters.
                            <br /><br />
                            When a reviewer publishes this article to LinkedIn later, it will be automatically trimmed to 2880 characters and append an ellipsis ("...").
                            <br /><br />
                            Do you want to submit it as-is?
                        </p>
                        <div className="pa-modal-actions">
                            <button type="button" className="pa-modal-btn pa-modal-btn--cancel" onClick={() => setShowSubmitWarning(false)}>
                                Cancel
                            </button>
                            <button type="button" className="pa-modal-btn pa-modal-btn--confirm" style={{ background: '#F5A623' }} onClick={() => handleSubmit(true)}>
                                Submit Anyway
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <nav className="pa-topbar">
                <div className="pa-topbar-left">
                    <button className="pa-back-btn" onClick={() => navigate(backPath, { state: { user } })}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="15 18 9 12 15 6"/>
                        </svg>
                    </button>
                    <img src={collabimg} alt="Collabridge" className="pa-topbar-logo" />
                </div>
                <div className="pa-topbar-center">
                    <div className="pa-topbar-avatar">{initial}</div>
                    <div className="pa-topbar-info">
                        <span className="pa-topbar-name">{displayName}</span>
                        <span className="pa-topbar-role">{reviewMode ? 'Reviewing' : 'Writing'} an article</span>
                    </div>
                </div>
                <div className="pa-topbar-right" />
            </nav>

            {/* EDITOR */}
            <div className="pa-editor-wrap">

                {/* COVER IMAGE */}
                {viewMode ? (
                    imagePreview && (
                        <div className="pa-cover-wrap">
                            <img src={imagePreview} alt="Cover" className="pa-cover-img" onError={e => { e.target.style.display = 'none'; }} />
                        </div>
                    )
                ) : imagePreview ? (
                    <div className="pa-cover-wrap">
                        <img src={imagePreview} alt="Cover" className="pa-cover-img" onError={e => { e.target.style.display = 'none'; }} />
                        <button className="pa-cover-remove" onClick={removeImage} type="button">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                            </svg>
                            
                        </button>
                    </div>
                ) : (
                    <div className="pa-cover-upload-box">
                        <svg width="46" height="46" viewBox="0 0 46 46" fill="none">
                            <rect x="6" y="6" width="34" height="34" rx="4" fill="url(#imgGrad)"/>
                            <circle cx="17" cy="17" r="3" fill="white" opacity="0.9"/>
                            <polyline points="6,38 18,26 28,34 34,28 40,34" stroke="white" strokeWidth="2.5" fill="none" strokeLinejoin="round"/>
                            <defs>
                                <linearGradient id="imgGrad" x1="0" y1="0" x2="1" y2="1">
                                    <stop offset="0%" stopColor="#4A90E2"/>
                                    <stop offset="100%" stopColor="#70B8FF"/>
                                </linearGradient>
                            </defs>
                        </svg>
                        <span className="pa-cover-upload-text">Add a cover image or video to your article.</span>
                        <label className="pa-cover-choose-btn">
                            Choose File
                            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageChange} />
                        </label>
                    </div>
                )}

                {/* TITLE + CONTENT */}
                {viewMode ? (
                    <>
                        <h2 className="pa-title-input" style={{ pointerEvents: 'none', cursor: 'default' }}>{form.title}</h2>
                        <div className="pa-content-view" dangerouslySetInnerHTML={{ __html: form.content }} />
                    </>
                ) : (
                    <div className="pa-quill-wrapper">
                        {/* Toolbar host — Quill wires button handlers onto these elements */}
                        <div ref={toolbarRef} />
                        {/* Title — inside the card, below toolbar */}
                        <input
                            className="pa-title-input"
                            type="text"
                            placeholder="Title"
                            value={form.title}
                            onChange={e => setForm({ ...form, title: e.target.value })}
                        />
                        {/* Editor container */}
                        <div ref={editorContainerRef} />

                        {/* Character Counter */}
                        <div className={`pa-char-counter ${htmlToPlainText(form.content).length > 2880 ? 'pa-char-counter--exceeded' : ''}`}>
                            {htmlToPlainText(form.content).length} / 2880 plain-text characters
                            {htmlToPlainText(form.content).length > 2880 && (
                                <span className="pa-char-warning-text"> (Exceeds LinkedIn limit; will be trimmed)</span>
                            )}
                        </div>
                    </div>
                )}

                {/* BOTTOM ACTIONS */}
                <div className="pa-bottom-actions">
                    <button className="pa-bottom-btn pa-bottom-btn--cancel" onClick={() => navigate(backPath, { state: { user } })}>
                        {viewMode ? 'Back' : 'Cancel'}
                    </button>
                    {viewMode ? (
                        <button className="pa-bottom-btn pa-bottom-btn--submit" onClick={handleDeleteClick} disabled={deleting} style={{ background: '#E31F25' }}>
                            {deleting ? 'Deleting…' : '🗑 Delete Article'}
                        </button>
                    ) : reviewMode ? (
                        <>
                            <button className="pa-bottom-btn pa-bottom-btn--save" onClick={handleSave} disabled={saving}>
                                {saving ? 'Saving…' : 'Save'}
                            </button>
                            <button className="pa-bottom-btn pa-bottom-btn--submit" onClick={handlePublish} disabled={publishing}>
                                {publishing ? 'Publishing…' : (
                                    <>
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                                            <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                                        </svg>
                                        Publish to LinkedIn
                                    </>
                                )}
                            </button>
                            <button className="pa-bottom-btn pa-bottom-btn--submit" onClick={handleDeleteClick} disabled={deleting} style={{ background: '#E31F25' }}>
                                {deleting ? 'Deleting…' : '🗑 Delete Article'}
                            </button>
                        </>
                    ) : (
                        <button className="pa-bottom-btn pa-bottom-btn--submit" onClick={handleSubmit} disabled={submitting}>
                            {submitting ? 'Submitting…' : 'Submit for Approval'}
                        </button>
                    )}
                </div>

            </div>
        </div>
    );
};

export default PostArticle;
