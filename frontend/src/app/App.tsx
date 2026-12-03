import { lazy, Suspense, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { Icon } from "../components/Icon";
import { useI18n } from "../i18n";
import { I18nProvider } from "../i18n";
import { SessionProvider, ToastProvider, useSession } from "./state";
import { Frame } from "../components/Frame";
import { SignSprite } from "../components/Sign";

const Landing = lazy(() => import("../pages/Landing"));
const Home = lazy(() => import("../pages/Home"));
const Planner = lazy(() => import("../pages/Planner"));
const Result = lazy(() => import("../pages/Result"));
const Auth = lazy(() => import("../pages/Auth"));
const Profile = lazy(() => import("../pages/Profile"));
const Places = lazy(() => import("../pages/Places"));
const Info = lazy(() => import("../pages/Info"));
const NotFound = lazy(() => import("../pages/NotFound"));
const Welcome = lazy(() => import("../pages/Welcome"));

function Private({ children }: { children: ReactNode }) {
  const { user, ready } = useSession();
  const loc = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

function Loading() {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" />
    </div>
  );
}

function Boundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname} render={(retry) => <Broken retry={retry} />}>
      {children}
    </ErrorBoundary>
  );
}

function Broken({ retry }: { retry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="broken" role="alert">
      <Icon name="alert" size={40} />
      <h1 className="broken__title">{t("broken_h")}</h1>
      <p>{t("broken_p")}</p>
      <div className="broken__acts">
        <button type="button" className="btn btn--primary" onClick={retry}>
          <Icon name="rotR" />
          {t("broken_retry")}
        </button>
        <Link to="/" className="btn btn--ghost">
          <Icon name="home" />
          {t("nav_home")}
        </Link>
      </div>
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <SessionProvider>
        <ToastProvider>
          <SignSprite />
          <Frame>
            <Boundary>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/home" element={<Private><Home /></Private>} />
                <Route path="/plan" element={<Planner />} />
                <Route path="/route" element={<Result />} />
                <Route path="/example/:id" element={<Result />} />
                <Route path="/login" element={<Auth mode="login" />} />
                <Route path="/signup" element={<Auth mode="signup" />} />
                <Route path="/welcome" element={<Private><Welcome /></Private>} />
                <Route path="/profile" element={<Private><Profile /></Private>} />
                <Route path="/places" element={<Private><Places /></Private>} />
                <Route path="/how-it-works" element={<Info page="how" />} />
                <Route path="/accessibility" element={<Info page="a11y" />} />
                <Route path="/privacy" element={<Info page="privacy" />} />
                <Route path="/dashboard" element={<Navigate to="/plan" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
            </Boundary>
          </Frame>
        </ToastProvider>
      </SessionProvider>
    </I18nProvider>
  );
}
