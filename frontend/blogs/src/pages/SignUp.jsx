import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '../routes';
import './SignUp.css';
import collabimg from '../assets/collabimg.png';

const SignUp = () => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('employee');
    const [showPassword, setShowPassword] = useState(false);

    const [formData, setFormData] = useState({
        email: '',
        designation: '',
        password: ''
    });

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleContinue = async (e) => {
        e.preventDefault();

        if (!formData.email.toLowerCase().endsWith('@collabridge.com')) {
            alert("Registration is restricted to @collabridge.com email addresses only.");
            return;
        }

        try {
            const response = await fetch('http://localhost:5000/api/signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: formData.email,
                    password: formData.password,
                    designation: formData.designation,
                    role: activeTab
                }),
            });

            const data = await response.json();

            if (response.ok) {
                navigate(ROUTES.verify, { state: { email: formData.email, role: activeTab, password: formData.password,
    designation: formData.designation } });
            } else {
                alert("Error: " + data.error);
            }
        } catch (error) {
            console.error("Signup failed:", error);
            alert("Could not connect to the backend server.");
        }
    };

    return (
        <div className="signup-page">
            <div className="signup-card">
                {/* Left Pane */}
                <div className="signup-left">
                    <div className="signup-blur-top" />
                    <div className="signup-blur-bottom" />
                    <div className="signup-logo-center">
                        <img src={collabimg} alt="collabridge" className="brand-logo" />
                    </div>
                </div>

                {/* Right Pane */}
                <div className="signup-right">
                    <div className="signup-tabs">
                        <div className={`signup-tab ${activeTab === 'employee' ? 'active' : ''}`} onClick={() => setActiveTab('employee')}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                                <circle cx="12" cy="7" r="4"></circle>
                            </svg>
                            Employee
                        </div>
                        <div className={`signup-tab ${activeTab === 'reviewer' ? 'active' : ''}`} onClick={() => setActiveTab('reviewer')}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                                <circle cx="9" cy="7" r="4"></circle>
                                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                            </svg>
                            Reviewer
                        </div>
                    </div>

                    <div className="signup-header">
                        <h2>Create your account</h2>
                        <p>{activeTab === 'reviewer' ? 'Enter your reviewer credentials to get started' : 'Set up your login credentials to get started'}</p>
                    </div>

                    <form className="signup-form" onSubmit={handleContinue}>
                        <div className="signup-group">
                            <label>Email Address</label>
                            <input
                                type="email"
                                name="email"
                                value={formData.email}
                                onChange={handleChange}
                                placeholder="@collabridge.com"
                                required
                            />
                            <span className="field-hint">We'll send an OTP to verify your email address</span>
                        </div>

                        <div className="signup-group">
                            <label>Designation</label>
                            <input
                                type="text"
                                name="designation"
                                value={formData.designation}
                                onChange={handleChange}
                                placeholder="e.g. UI UX Designer"
                                required
                            />
                        </div>

                        <div className="signup-group">
                            <label>Create Password</label>
                            <div className="password-wrapper">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    name="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    placeholder="Create a strong password"
                                    required
                                />
                                <span className="eye-icon" onClick={() => setShowPassword(!showPassword)}>
                                    {showPassword ? (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FB2C36" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>
                                        </svg>
                                    ) : (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FB2C36" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                            <circle cx="12" cy="12" r="3"></circle>
                                        </svg>
                                    )}
                                </span>
                            </div>
                            <span className="field-hint">Must be at least 8 characters with uppercase, lowercase, and numbers</span>
                        </div>

                        <button type="submit" className="continue-btn">Continue</button>

                        <div className="login-redirect">
                            Already have an account? <Link to={ROUTES.login} className="signup-link">Sign in</Link>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default SignUp;