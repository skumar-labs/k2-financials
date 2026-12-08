import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import BlogIndexPage from '@/pages/BlogIndexPage.tsx';
import BlogPostPage from '@/pages/BlogPostPage.tsx';
import PrivacyPage from '@/pages/PrivacyPage.tsx';
import NotFoundPage from '@/pages/NotFoundPage.tsx';
import EventsPage from '@/pages/EventsPage.tsx';
import EventDetailPage from '@/pages/EventDetailPage.tsx';
import AdminLoginPage from '@/pages/admin/AdminLoginPage.tsx';
import AdminDashboardPage from '@/pages/admin/AdminDashboardPage.tsx';
import PostEditorPage from '@/pages/admin/PostEditorPage.tsx';
import AdminEventsPage from '@/pages/admin/AdminEventsPage.tsx';
import EventEditorPage from '@/pages/admin/EventEditorPage.tsx';
import RequireAdmin from '@/pages/admin/RequireAdmin.tsx';
import CanonicalTag from '@/pages/CanonicalTag.tsx';
import ToolsIndexPage from '@/pages/ToolsIndexPage';
import ToolPage from '@/pages/ToolPage';
import AdminLeadsPage from '@/pages/admin/AdminLeadsPage';
import { Routes, Route } from 'react-router-dom';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <CanonicalTag />
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/blog" element={<BlogIndexPage />} />
        <Route path="/blog/:slug" element={<BlogPostPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:slug" element={<EventDetailPage />} />
        <Route path="/tools" element={<ToolsIndexPage />} />
        <Route path="/tools/:slug" element={<ToolPage />} />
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
        <Route
          path="/admin/events"
          element={
            <RequireAdmin>
              <AdminEventsPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/events/new"
          element={
            <RequireAdmin>
              <EventEditorPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/events/:id"
          element={
            <RequireAdmin>
              <EventEditorPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/leads"
          element={
            <RequireAdmin>
              <AdminLeadsPage />
            </RequireAdmin>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
