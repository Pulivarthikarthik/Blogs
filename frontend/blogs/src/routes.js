// Encodes a route name to Base64 (no padding) to obfuscate URLs
const enc = (s) => btoa(s).replace(/=/g, '');

export const ROUTES = {
    login:             '/' + enc('login'),             // /bG9naW4
    signup:            '/' + enc('signup'),            // /c2lnbnVw
    verify:            '/' + enc('verify'),            // /dmVyaWZ5
    dashboard:         '/' + enc('dashboard'),         // /ZGFzaGJvYXJk
    postArticle:       '/' + enc('post-article'),      // /cG9zdC1hcnRpY2xl
    reviewerDashboard: '/' + enc('reviewer-dashboard'),// /cmV2aWV3ZXItZGFzaGJvYXJk
    forgotPassword:    '/' + enc('forgot-password'),   // /Zm9yZ290LXBhc3N3b3Jk
};
