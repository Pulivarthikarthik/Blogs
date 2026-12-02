import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ROUTES } from '../routes';
import './VerifyUser.css';

const VerifyUser = () => {
    const [otp, setOtp] = useState(['', '', '', '', '', '']);
    const [resendTimer, setResendTimer] = useState(60);   // cooldown before "Resend" appears
    const [expiryTimer, setExpiryTimer] = useState(300);  // 5-min OTP lifespan
    const [resending, setResending] = useState(false);
    const inputRefs = useRef([]);
    const navigate = useNavigate();
    const location = useLocation();

    // Data passed from SignUp page via navigate state
    const signupData = location.state;

    // Format seconds as M:SS
    const formatTime = (secs) => {
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    // Move focus to the next input box when a digit is entered
    const handleChange = (element, index) => {
        if (isNaN(element.value)) return false;

        const newOtp = [...otp];
        newOtp[index] = element.value;
        setOtp(newOtp);

        // Auto-advance to next box
        if (element.value !== '' && index < 5) {
            inputRefs.current[index + 1].focus();
        }
    };

    // Move focus back when backspace is pressed on an empty box
    const handleKeyDown = (e, index) => {
        if (e.key === 'Backspace' && !otp[index] && index > 0) {
            inputRefs.current[index - 1].focus();
        }
    };

    // Resend cooldown — counts down to 0, then "Resend Code" button appears
    useEffect(() => {
        if (resendTimer <= 0) return;
        const interval = setInterval(() => setResendTimer(t => t - 1), 1000);
        return () => clearInterval(interval);
    }, [resendTimer]);

    // OTP expiry countdown — counts down from 600 to 0
    useEffect(() => {
        if (expiryTimer <= 0) return;
        const interval = setInterval(() => setExpiryTimer(t => t - 1), 1000);
        return () => clearInterval(interval);
    }, [expiryTimer]);

    // Called when user clicks "Resend Code"
    const handleResend = async () => {
        if (!signupData) return;
        setResending(true);
        try {
            const response = await fetch('http://localhost:5000/api/signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: signupData.email,
                    password: signupData.password,
                    role: signupData.role,
                    designation: signupData.designation,
                }),
            });
            const data = await response.json();
            if (response.ok) {
                // Reset everything
                setOtp(['', '', '', '', '', '']);
                setResendTimer(60);
                setExpiryTimer(600);
                inputRefs.current[0]?.focus();
                alert("A new code has been sent to your email.");
            } else {
                alert("Failed to resend: " + data.error);
            }
        } catch (err) {
            alert("Could not connect to the server.");
        } finally {
            setResending(false);
        }
    };

    // Called when user clicks "Verify & Continue"
    const handleVerify = async () => {
        if (otp.join('').length < 6) {
            alert("Please enter the 6-digit code");
            return;
        }

        if (!signupData) {
            alert("No signup data found. Please restart the process.");
            navigate(ROUTES.signup);
            return;
        }

        try {
            const response = await fetch('http://localhost:5000/api/verify-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: signupData.email,
                    otp: otp.join('')
                }),
            });

            const data = await response.json();

            if (response.ok) {
                // Tell the user which tab to use on the login page
                const role = signupData.role || 'employee';
                const tabLabel = role === 'reviewer' ? 'Reviewer' : 'Employee';
                alert(`Account verified successfully! You can now log in using the ${tabLabel} tab.`);
                navigate(ROUTES.login);
            } else {
                alert("Error: " + data.error);
            }
        } catch (error) {
            console.error("Verification failed:", error);
            alert("Could not connect to the backend server.");
        }
    };

    return (
        <div className="verify-page">
            <div className="verify-card">

                {/* ── ICON ── Pink gradient box with mail icon */}
                <div className="verify-icon-box">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#E60076" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                        <polyline points="22,6 12,13 2,6"></polyline>
                    </svg>
                </div>

                {/* ── HEADING ── */}
                <h2 className="verify-title">Verify Your Email</h2>
                <p className="verify-subtitle">
                    We've sent a 6-digit code to <strong>{signupData?.email || 'your email'}</strong>
                </p>

                {/* ── OTP INPUTS ── */}
                <div className="verify-otp-section">
                    <p className="verify-otp-label">Enter Verification Code</p>
                    <div className="verify-otp-inputs">
                        {otp.map((data, index) => (
                            <input
                                key={index}
                                type="text"
                                maxLength="1"
                                value={data}
                                onChange={(e) => handleChange(e.target, index)}
                                onKeyDown={(e) => handleKeyDown(e, index)}
                                ref={(el) => (inputRefs.current[index] = el)}
                                autoComplete="off"
                                className="verify-otp-box"
                            />
                        ))}
                    </div>
                </div>

                {/* ── EXPIRY + RESEND ROW ── */}
                <div className="verify-timer-row">
                    {expiryTimer > 0 ? (
                        <p className={`verify-expiry ${expiryTimer <= 60 ? 'verify-expiry--urgent' : ''}`}>
                            Code expires in <strong>{formatTime(expiryTimer)}</strong>
                        </p>
                    ) : (
                        <p className="verify-expiry verify-expiry--expired">Code has expired</p>
                    )}
                    {resendTimer > 0 ? (
                        <p className="verify-resend">Resend in <strong>{resendTimer}s</strong></p>
                    ) : (
                        <button
                            className="verify-resend-btn"
                            onClick={handleResend}
                            disabled={resending}
                        >
                            {resending ? 'Sending...' : 'Resend Code'}
                        </button>
                    )}
                </div>

                {/* ── BUTTONS ── */}
                <div className="verify-actions">
                    <button
                        className="verify-btn-primary"
                        onClick={handleVerify}
                        disabled={expiryTimer <= 0}
                    >
                        Verify & Continue
                    </button>
                    <button className="verify-btn-secondary" onClick={() => navigate(-1)}>
                        Back
                    </button>
                </div>

                {/* ── FOOTER NOTE ── */}
                <div className="verify-footer-note">
                    Didn't receive the code? Check your inbox or spam, or request a new one above.
                </div>
            </div>
        </div>
    );
};

export default VerifyUser;