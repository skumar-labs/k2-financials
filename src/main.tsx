import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import BlogIndexPage from '@/pages/BlogIndexPage.tsx';
import BlogPostPage from '@/pages/BlogPostPage.tsx';
import AdminLoginPage from '@/pages/admin/AdminLoginPage.tsx';
import AdminDashboardPage from '@/pages/admin/AdminDashboardPage.tsx';
import PostEditorPage from '@/pages/admin/PostEditorPage.tsx';
import RequireAdmin from '@/pages/admin/RequireAdmin.tsx';
import { Routes, Route } from 'react-router-dom';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/blog" element={<BlogIndexPage />} />
        <Route path="/blog/:slug" element={<BlogPostPage />} />
        <Route path="/admin" element={<AdminLoginPage />} />
        <Route
          path="/admin/posts"
          element={
            <RequireAdmin>
              <AdminDashboardPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/posts/new"
          element={
            <RequireAdmin>
              <PostEditorPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/posts/:id"
          element={
            <RequireAdmin>
              <PostEditorPage />
            </RequireAdmin>
          }
        />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
