import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import './index.css';
import { SnapshotProvider } from './lib/store';
import { Activity } from './pages/Activity';
import { Approvals } from './pages/Approvals';
import { Backlog } from './pages/Backlog';
import { Design } from './pages/Design';
import { Governance } from './pages/Governance';
import { Overview } from './pages/Overview';
import { Reports } from './pages/Reports';
import { Story } from './pages/Story';
import { Product } from './pages/Product';
import { Tech } from './pages/Tech';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SnapshotProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Overview />} />
            <Route path="approvals" element={<Approvals />} />
            <Route path="approvals/:id/*" element={<Approvals />} />
            <Route path="backlog" element={<Backlog />} />
            <Route path="sprint" element={<Navigate to="/" replace />} />
            <Route path="sprint/:number" element={<Overview />} />
            <Route path="stories/:id" element={<Story />} />
            <Route path="product" element={<Product />} />
            <Route path="product/:doc" element={<Product />} />
            <Route path="tech/product" element={<Navigate to="/product" replace />} />
            <Route path="tech" element={<Tech />} />
            <Route path="tech/:tab/*" element={<Tech />} />
            <Route path="design" element={<Design />} />
            <Route path="governance" element={<Governance />} />
            <Route path="reports" element={<Reports />} />
            <Route path="reports/:number" element={<Reports />} />
            <Route path="activity" element={<Activity />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SnapshotProvider>
  </StrictMode>,
);
