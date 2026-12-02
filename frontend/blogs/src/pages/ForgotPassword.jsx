import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '../routes';
import './ForgotPassword.css';
import collabimg from '../assets/collabimg.png';

const BACKEND = 'http://localhost:5000';

// const LEFT_CONTENT = {
//     email: {
//         title: ['Password Reset', 'Secure Recovery'],
//         bullets: [
//             'Secure email verification to your registered inbox',
//             'Quick and easy password recovery process',
//             'Your data remains protected throughout',
//             '24/7 support available if you need assistance',
//         ],
//     },
//     otp: {
//         title: ['Verify Your', 'Identity'],
//         bullets: [
//             'A secure 6-digit code was sent to your email',
//             'Code expires in 10 minutes for your security',
//             'Resend option available if needed',
//             'Your account security is our top priority',
//         ],
//     },
//     password: {
//         title: ['Create New', 'Password'],
//         bullets: [
//             'Strong password protects your account',
//             'Secure encryption keeps your data safe',
//             'Easy to remember, hard to guess',
//             'Instant access after password is set',
//         ],
//     },
// };

const CheckIcon = () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
    </svg>
);

const XIcon = () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
);

const EyeOpen = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FB2C36" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
    </svg>
);

const EyeOff = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FB2C36" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
);

const ForgotPassword = () => {
    const navigate = useNavigate();

    const [step, setStep] = useState('email'); // 'email' | 'otp' | 'password'
    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState(['', '', '', '', '', '']);
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showNewPw, setShowNewPw] = useState(false);
    const [showConfirmPw, setShowConfirmPw] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [resendTimer, setResendTimer] = useState(60);
    const [resending, setResending] = useState(false);

    const otpRefs = useRef([]);

    // Resend cooldown countdown
    useEffect(() => {
        if (step !== 'otp' || resendTimer <= 0) return;
        const id = setInterval(() => setResendTimer(t => t - 1), 1000);
        return () => clearInterval(id);
    }, [resendTimer, step]);

    // ── OTP input handlers ──────────────────────────────────────────────────
    const handleOtpChange = (el, idx) => {
        if (isNaN(el.value)) return;
        const next = [...otp];
        next[idx] = el.value;
        setOtp(next);
        if (el.value !== '' && idx < 5) otpRefs.current[idx + 1]?.focus();
    };

    const handleOtpKeyDown = (e, idx) => {
        if (e.key === 'Backspace' && !otp[idx] && idx > 0) {
            otpRefs.current[idx - 1]?.focus();
        }
    };

    // ── Step 1: send OTP ───────────────────────────────────────────────────
    const handleSendOtp = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await fetch(`${BACKEND}/api/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            const data = await res.json();
            if (res.ok) {
                setStep('otp');
                setResendTimer(60);
                setOtp(['', '', '', '', '', '']);
                setTimeout(() => otpRefs.current[0]?.focus(), 100);
            } else {
                setError(data.error);
            }
        } catch {
            setError('Could not connect to the server.');
        } finally {
            setLoading(false);
        }
    };

    // ── Resend OTP ─────────────────────────────────────────────────────────
    const handleResend = async () => {
        setResending(true);
        setError('');
        try {
            const res = await fetch(`${BACKEND}/api/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            const data = await res.json();
            if (res.ok) {
                setOtp(['', '', '', '', '', '']);
                setResendTimer(60);
                setTimeout(() => otpRefs.current[0]?.focus(), 100);
            } else {
                setError(data.error);
            }
        } catch {
            setError('Could not connect to the server.');
        } finally {
            setResending(false);
        }
    };

    // ── Step 2: verify OTP ─────────────────────────────────────────────────
    const handleVerifyOtp = async () => {
        const code = otp.join('');
        if (code.length < 6) { setError('Please enter the 6-digit code.'); return; }
        setError('');
        setLoading(true);
        try {
            const res = await fetch(`${BACKEND}/api/verify-reset-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, otp: code }),
            });
            const data = await res.json();
            if (res.ok) {
                setStep('password');
            } else {
                setError(data.error);
            }
        } catch {
            setError('Could not connect to the server.');
        } finally {
            setLoading(false);
        }
    };

    // ── Step 3: reset password ─────────────────────────────────────────────
    const handleResetPassword = async (e) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) { setError('Passwords do not match.'); return; }
        if (!Object.values(pwChecks).every(Boolean)) { setError('Password does not meet all requirements.'); return; }
        setError('');
        setLoading(true);
        try {
            const res = await fetch(`${BACKEND}/api/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, otp: otp.join(''), newPassword }),
            });
            const data = await res.json();
            if (res.ok) {
                setStep('success');
                setTimeout(() => navigate(ROUTES.login), 3000); // auto-redirect after 3s
            } else {
                setError(data.error);
            }
        } catch {
            setError('Could not connect to the server.');
        } finally {
            setLoading(false);
        }
    };

    // ── Password validation checks ─────────────────────────────────────────
    const pwChecks = {
        length:  newPassword.length >= 8,
        upper:   /[A-Z]/.test(newPassword),
        lower:   /[a-z]/.test(newPassword),
        number:  /[0-9]/.test(newPassword),
        special: /[!@#$%^&*]/.test(newPassword),
    };

    // const left = LEFT_CONTENT[step];

    return (
        <div className="fp-page">
            <div className="fp-card">

                {/* ── Left Pane ── */}
                <div className="fp-left">
                    <div className="fp-blur-top" />
                    <div className="fp-blur-bottom" />
                    <div className="fp-left-inner">
                        <img src={collabimg} alt="Collabridge" className="fp-logo" />
                        
                      
                    </div>
                </div>

                {/* ── Right Pane ── */}
                <div className="fp-right">

                    {/* ── STEP 1: Enter email ── */}
                    {step === 'email' && (
                        <>
                            <div className="fp-header">
                                <h2>Forgot password?</h2>
                                <p>Enter the email address linked to your account</p>
                            </div>
                            <form className="fp-form" onSubmit={handleSendOtp}>
                                <div className="fp-group">
                                    <label>Email Address</label>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={e => setEmail(e.target.value)}
                                        placeholder="@collabridge.com"
                                        required
                                        autoFocus
                                    />
                                    <span className="fp-hint">We'll send a 6-digit reset code to this address</span>
                                </div>
                                {error && <div className="fp-error">{error}</div>}
                                <button className="fp-btn" type="submit" disabled={loading}>
                                    {loading ? 'Sending…' : 'Send reset code'}
                                </button>
                                <div className="fp-footer-link">
                                    Remember your password?{' '}
                                    <Link to={ROUTES.login} className="fp-link">Sign in</Link>
                                </div>
                            </form>
                        </>
                    )}

                    {/* ── STEP 2: Enter OTP ── */}
                    {step === 'otp' && (
                        <>
                            <div className="fp-header">
                                <h2>Enter verification code</h2>
                                <p>We sent a 6-digit code to <strong>{email}</strong></p>
                            </div>
                            <p className="fp-otp-label">Enter Verification Code</p>
                            <div className="fp-otp-inputs">
                                {otp.map((digit, i) => (
                                    <input
                                        key={i}
                                        type="text"
                                        inputMode="numeric"
                                        maxLength="1"
                                        value={digit}
                                        onChange={e => handleOtpChange(e.target, i)}
                                        onKeyDown={e => handleOtpKeyDown(e, i)}
                                        ref={el => (otpRefs.current[i] = el)}
                                        autoComplete="off"
                                        className="fp-otp-box"
                                    />
                                ))}
                            </div>
                            <div className="fp-resend-row">
                                <span>Didn't receive the code?</span>
                                {resendTimer > 0 ? (
                                    <span className="fp-resend-timer">Resend in {resendTimer}s</span>
                                ) : (
                                    <button className="fp-resend-btn" onClick={handleResend} disabled={resending}>
                                        {resending ? 'Sending…' : 'Resend code'}
                                    </button>
                                )}
                            </div>
                            {error && <div className="fp-error">{error}</div>}
                            <button
                                className="fp-btn"
                                onClick={handleVerifyOtp}
                                disabled={loading || otp.join('').length < 6}
                            >
                                {loading ? 'Verifying…' : 'Verify code'}
                            </button>
                            <div className="fp-footer-link" style={{ marginTop: 12 }}>
                                Wrong email?{' '}
                                <button className="fp-link-btn" onClick={() => { setStep('email'); setError(''); }}>
                                    Go back
                                </button>
                            </div>
                        </>
                    )}

                    {/* ── STEP 3: Set new password ── */}
                    {step === 'password' && (
                        <>
                            <div className="fp-header">
                                <h2>Set new password</h2>
                                <p>Create a strong password to protect your account</p>
                            </div>
                            <form className="fp-form" onSubmit={handleResetPassword}>
                                <div className="fp-group">
                                    <label>New password</label>
                                    <div className="fp-pw-wrapper">
                                        <input
                                            type={showNewPw ? 'text' : 'password'}
                                            value={newPassword}
                                            onChange={e => setNewPassword(e.target.value)}
                                            placeholder="Enter new password"
                                            required
                                            autoFocus
                                        />
                                        <span className="fp-eye" onClick={() => setShowNewPw(v => !v)}>
                                            {showNewPw ? <EyeOff /> : <EyeOpen />}
                                        </span>
                                    </div>
                                </div>

                                {newPassword && (
                                    <div className="fp-pw-checks">
                                        <p className="fp-pw-checks-title">Password must contain:</p>
                                        {[
                                            [pwChecks.length,  'At least 8 characters'],
                                            [pwChecks.upper,   'One uppercase letter (A-Z)'],
                                            [pwChecks.lower,   'One lowercase letter (a-z)'],
                                            [pwChecks.number,  'One number (0-9)'],
                                            [pwChecks.special, 'One special character (!@#$%^&*)'],
                                        ].map(([ok, label]) => (
                                            <div key={label} className={`fp-pw-check ${ok ? 'ok' : ''}`}>
                                                {ok ? <CheckIcon /> : <XIcon />}
                                                {label}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="fp-group">
                                    <label>Confirm new password</label>
                                    <div className="fp-pw-wrapper">
                                        <input
                                            type={showConfirmPw ? 'text' : 'password'}
                                            value={confirmPassword}
                                            onChange={e => setConfirmPassword(e.target.value)}
                                            placeholder="Re-enter new password"
                                            required
                                        />
                                        <span className="fp-eye" onClick={() => setShowConfirmPw(v => !v)}>
                                            {showConfirmPw ? <EyeOff /> : <EyeOpen />}
                                        </span>
                                    </div>
                                </div>

                                {error && <div className="fp-error">{error}</div>}
                                <button className="fp-btn" type="submit" disabled={loading}>
                                    {loading ? 'Resetting…' : 'Reset password'}
                                </button>
                            </form>
                        </>
                    )}

                    {/* ── SUCCESS ── */}
                    {step === 'success' && (
                        <>
                            <div className="fp-success-icon">
                                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="20 6 9 17 4 12" />
                                </svg>
                            </div>
                            <div className="fp-header">
                                <h2>Password reset!</h2>
                                <p>Your password has been reset successfully. Redirecting you to login…</p>
                            </div>
                            <button className="fp-btn" onClick={() => navigate(ROUTES.login)}>
                                Go to login
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ForgotPassword;
