
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { lazy, Suspense, useEffect } from 'react';
import { AppProvider } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import Layout from './components/Layout';
import { interactionLogger } from './services/interactionLogger';
import CustomCursor from './components/CustomCursor';
import './i18n/config'; // Initialize i18n

// Eager load critical pages
import Landing from './pages/Landing';
import Login from './pages/Login';
import SignUp from './pages/SignUp';

// Lazy load non-critical pages for better performance
const Dashboard = lazy(() => import('./pages/Dashboard'));
const NewQuote = lazy(() => import('./pages/NewQuote'));
const NativeOrder = lazy(() => import('./pages/NativeOrder'));
const NativeFirstOrder = lazy(() => import('./pages/NativeFirstOrder'));
const NativeWorkspace = lazy(() => import('./pages/NativeWorkspace'));
const Channels = lazy(() => import('./pages/Channels'));
const Configuration = lazy(() => import('./pages/Configuration'));
const EmailAssistant = lazy(() => import('./pages/EmailAssistant'));
const EmailInboxConfig = lazy(() => import('./pages/EmailInboxConfig'));
const CustomerJourney = lazy(() => import('./pages/CustomerJourney'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Settings = lazy(() => import('./pages/Settings'));
const RulesEngine = lazy(() => import('./pages/RulesEngine'));
const MyProfile = lazy(() => import('./pages/MyProfile'));
const Blocked = lazy(() => import('./pages/Blocked'));
// Salesforce OAuth callback page
const SalesforceCallback = lazy(() => import('./pages/SalesforceCallback'));
// Channel configuration pages
const EmailChannelConfig = lazy(() => import('./pages/EmailChannelConfig'));
const SMSChannelConfig = lazy(() => import('./pages/SMSChannelConfig'));
const WhatsAppChannelConfig = lazy(() => import('./pages/WhatsAppChannelConfig'));
const VoiceChannelConfig = lazy(() => import('./pages/VoiceChannelConfig'));
const SlackChannelConfig = lazy(() => import('./pages/SlackChannelConfig'));
const TeamsChannelConfig = lazy(() => import('./pages/TeamsChannelConfig'));

// Google OAuth Client ID
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

// Loading component for lazy-loaded routes
function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-white">
      <div className="text-center">
        <div className="inline-block w-12 h-12 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mb-4"></div>
        <p className="text-gray-600 font-medium">Loading...</p>
      </div>
    </div>
  );
}

// Protected Route Wrapper
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingFallback />;
  }

  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

// Route Logger - Tracks page views
function RouteLogger() {
  const location = useLocation();
  const { user } = useAuth();

  useEffect(() => {
    // Set user ID when authenticated
    if (user?.id) {
      interactionLogger.setUserId(user.id);
    }

    // Log page view
    if (user?.id) {
      const pagePath = location.pathname;
      const pageTitle = document.title;

      interactionLogger.logPageView(pagePath, pageTitle);
    }
  }, [location, user]);

  return null;
}

// Public Route Wrapper (redirect if already authenticated for login/signup)
function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingFallback />;
  }

  return !isAuthenticated ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

function App() {
  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <AuthProvider>
        <AppProvider>
          <ToastProvider>
            <Router>
              <CustomCursor />
              <RouteLogger />
              <Suspense fallback={<LoadingFallback />}>
                <Routes>
                  {/* Blocked Page - Public (for geo-restricted users) */}
                  <Route path="/blocked" element={<Blocked />} />

                  {/* Landing Page - Public */}
                  <Route path="/" element={<Landing />} />

            {/* Auth Routes - Public */}
            <Route
              path="/login"
              element={
                <PublicRoute>
                  <Login />
                </PublicRoute>
              }
            />
            <Route
              path="/signup"
              element={
                <PublicRoute>
                  <SignUp />
                </PublicRoute>
              }
            />
              {/* Salesforce OAuth Callback Route (public, no auth required) */}
              <Route path="/salesforce/callback" element={<SalesforceCallback />} />

            {/* Protected Routes */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Layout>
                    <Dashboard />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/quotes"
              element={
                <ProtectedRoute>
                  <Layout>
                    <NewQuote />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route path="/new" element={<Navigate to="/quotes" replace />} />
            <Route path="/lightspace/orders" element={<ProtectedRoute><Layout><NativeWorkspace /></Layout></ProtectedRoute>} />
            <Route path="/lightspace/orders/:orderId" element={<ProtectedRoute><Layout><NativeFirstOrder /></Layout></ProtectedRoute>} />
            <Route path="/lightspace/orders/:orderId/correction" element={<ProtectedRoute><Layout><NativeOrder /></Layout></ProtectedRoute>} />
            <Route
              path="/channels"
              element={
                <ProtectedRoute>
                  <Layout>
                    <Channels />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/channels/email/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <EmailChannelConfig />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/channels/sms/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <SMSChannelConfig />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/channels/whatsapp/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <WhatsAppChannelConfig />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/channels/phone/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <VoiceChannelConfig />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/channels/slack/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <SlackChannelConfig />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/channels/teams/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <TeamsChannelConfig />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/channels/web/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <EmailChannelConfig />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute>
                  <Layout>
                    <Analytics />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Layout>
                    <Settings />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/email/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <EmailInboxConfig />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Layout>
                    <MyProfile />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/email"
              element={
                <ProtectedRoute>
                  <Layout>
                    <EmailAssistant />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/config"
              element={
                <ProtectedRoute>
                  <Layout>
                    <Configuration />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/email-assistant"
              element={
                <ProtectedRoute>
                  <Layout>
                    <EmailAssistant />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/customer-journey"
              element={
                <ProtectedRoute>
                  <Layout>
                    <CustomerJourney />
                  </Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/rules"
              element={
                <ProtectedRoute>
                  <Layout>
                    <RulesEngine />
                  </Layout>
                </ProtectedRoute>
              }
            />

                  {/* 404 Catch-all - Redirect to landing page */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </Router>
          </ToastProvider>
        </AppProvider>
      </AuthProvider>
    </GoogleOAuthProvider>
  );
}

export default App;
