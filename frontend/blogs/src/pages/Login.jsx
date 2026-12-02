import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '../routes';
import './Login.css';
import collabimg from '../assets/collabimg.png';

const Login = () => {
    const navigate = useNavigate();

    // Controls which tab is selected — 'employee' or 'reviewer'
    const [activeTab, setActiveTab] = useState('employee');

    // Controls whether the password text is visible or hidden
    const [showPassword, setShowPassword] = useState(false);

    // Holds the form input values
    const [formData, setFormData] = useState({
        email: '',
        password: ''
    });

    // Updates formData when user types in any input field
    // e.target.name maps to the 'name' attribute on the input
    const handleChange = (e) => {
        let value = e.target.value;
        // If user pastes a full email, strip the domain so only the prefix is stored
        if (e.target.name === 'email') {
            value = value.replace(/@collabridge\.com$/i, '');
        }
        setFormData({ ...formData, [e.target.name]: value });
    };

    // Runs when the form is submitted
    const handleSubmit = async (e) => {
        e.preventDefault(); // Stops the browser from reloading the page

        // Append fixed domain to the username prefix the user typed
        const fullEmail = formData.email.trim() + '@collabridge.com';

        try {
            // Send email, password, and selected role to the backend
            const response = await fetch('http://localhost:5000/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: fullEmail,
                    password: formData.password,
                    role: activeTab  // 'employee' or 'reviewer' from the selected tab
                }),
            });

            const data = await response.json();

            if (response.ok) {
                // Redirect based on the role returned from the backend
                if (data.user.role === 'reviewer') {
                    navigate(ROUTES.reviewerDashboard, { state: { user: data.user } });
                } else {
                    navigate(ROUTES.dashboard, { state: { user: data.user } });
                }
            } else {
                alert("Error: " + data.error);
            }
        } catch (error) {
            console.error("Login failed:", error);
            alert("Could not connect to the backend server.");
        }
    };

    return (
        <div className="login-page">
            <div className="login-card">

                {/* ── LEFT PANE ── Salmon decorative panel with logo */}
                <div className="login-left">
                    {/* Decorative blur circles — pure CSS visual effect */}
                    <div className="login-blur-top" />
                    <div className="login-blur-bottom" />
                    {/* Logo centered in the left panel */}
                    <div className="login-logo-center">
                        <img src={collabimg} alt="collabridge" className="brand-logo" />
                    </div>
                </div>

                {/* ── RIGHT PANE ── Form area */}
                <div className="login-right">

                    {/* Role selection tabs — clicking changes activeTab state */}
                    <div className="login-tabs">
                        <div
                            className={`login-tab ${activeTab === 'employee' ? 'active' : ''}`}
                            onClick={() => setActiveTab('employee')}
                        >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                                <circle cx="12" cy="7" r="4"></circle>
                            </svg>
                            Employee
                        </div>
                        <div
                            className={`login-tab ${activeTab === 'reviewer' ? 'active' : ''}`}
                            onClick={() => setActiveTab('reviewer')}
                        >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                                <circle cx="9" cy="7" r="4"></circle>
                                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                            </svg>
                            Reviewer
                        </div>
                    </div>

                    {/* Heading and subtitle — subtitle changes based on selected tab */}
                    <div className="login-header">
                        <h2>Sign in to your account</h2>
                        <p>Enter your credentials to access your {activeTab} portal</p>
                    </div>

                    {/* Login form — onSubmit triggers handleSubmit */}
                    <form className="login-form" onSubmit={handleSubmit}>

                        {/* Email field */}
                        <div className="login-group">
                            <label>Email Address</label>
                            <div className="email-wrapper">
                                <input
                                    type="text"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    placeholder="yourname"
                                    autoComplete="off"
                                    required
                                />
                                <span className="email-suffix">@collabridge.com</span>
                            </div>
                        </div>

                        {/* Password field with show/hide toggle */}
                        <div className="login-group">
                            <label>Password</label>
                            <div className="password-wrapper">
                                {/* type switches between 'password' and 'text' based on showPassword */}
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    name="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    placeholder="Enter your password"
                                    autoComplete="new-password"
                                    required
                                />
                                {/* Eye icon toggles showPassword state on click */}
                                <span className="eye-icon" onClick={() => setShowPassword(!showPassword)}>
                                    {showPassword ? (
                                        // Eye-off icon (password is visible)
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FB2C36" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                                            <line x1="1" y1="1" x2="23" y2="23"/>
                                        </svg>
                                    ) : (
                                        // Eye icon (password is hidden)
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FB2C36" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                            <circle cx="12" cy="12" r="3"></circle>
                                        </svg>
                                    )}
                                </span>
                            </div>
                        </div>

                        {/* Remember me checkbox and forgot password link */}
                        <div className="login-options">
                            <label className="remember-me">
                                <input type="checkbox" /> Remember me
                            </label>
                            <Link to={ROUTES.forgotPassword} className="forgot-password">Forgot password?</Link>
                        </div>

                        {/* Submit button — triggers the form's onSubmit */}
                        <button type="submit" className="signin-btn">Sign in</button>

                        {/* Redirect to signup page */}
                        <div className="login-redirect">
                            Don't have an account? <Link to={ROUTES.signup} className="signup-link">Sign up</Link>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default Login;