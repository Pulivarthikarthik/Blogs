import React from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import SignUp from './pages/SignUp'
import VerifyUser from './pages/VerifyUser'
import EmpDashboard from './pages/EmpDashboard'
import PostArticle from './pages/PostArticle'
import ReviewerDashboard from './pages/ReviewerDashboard'
import ForgotPassword from './pages/ForgotPassword'
import { ROUTES } from './routes'
import './App.css'

function App() {
  return (
    <Router>
      <Routes>
        <Route path={ROUTES.login}             element={<Login />} />
        <Route path={ROUTES.signup}            element={<SignUp />} />
        <Route path={ROUTES.verify}            element={<VerifyUser />} />
        <Route path={ROUTES.dashboard}         element={<EmpDashboard />} />
        <Route path={ROUTES.postArticle}       element={<PostArticle />} />
        <Route path={ROUTES.reviewerDashboard} element={<ReviewerDashboard />} />
        <Route path={ROUTES.forgotPassword}    element={<ForgotPassword />} />
        <Route path="/" element={<Navigate to={ROUTES.login} replace />} />
        <Route path="*" element={<Navigate to={ROUTES.login} replace />} />
      </Routes>
    </Router>
  )
}

export default App
