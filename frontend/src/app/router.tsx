import { Navigate, createBrowserRouter } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { AnalysisPage } from '@/pages/AnalysisPage'
import { ComponentsPage } from '@/pages/ComponentsPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RepositoryPage } from '@/pages/RepositoryPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'repository', element: <RepositoryPage /> },
      { path: 'analysis', element: <AnalysisPage /> },
      { path: 'components', element: <ComponentsPage /> },
      { path: 'components/:componentId', lazy: async () => ({ Component: (await import('@/pages/ComponentDetailsPage')).ComponentDetailsPage }) },
      { path: 'graph', lazy: async () => ({ Component: (await import('@/pages/GraphPage')).GraphPage }) },
      { path: 'impact', lazy: async () => ({ Component: (await import('@/pages/ImpactAnalysisPage')).ImpactAnalysisPage }) },
      { path: 'risk', lazy: async () => ({ Component: (await import('@/pages/RiskAssessmentPage')).RiskAssessmentPage }) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
