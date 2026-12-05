import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, HashRouter, Route, Routes, useLocation } from "react-router-dom";
import { WalletProvider } from "./chain/wallet";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { MobileTabs, MobileTop, Rail } from "./components/Nav";
import { SearchPalette, WalletPicker } from "./components/Overlays";
import { Wave } from "./components/Wave";
import { DataProvider } from "./data/store";
import { Launches } from "./pages/Launches";

const Token = lazy(() => import("./pages/Token"));
const Create = lazy(() => import("./pages/Create"));
const Claims = lazy(() => import("./pages/Claims"));
const Guide = lazy(() => import("./pages/Guide"));
const Verify = lazy(() => import("./pages/Verify"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Landing = lazy(() => import("./pages/Landing"));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [pathname]);
  return null;
}

function Shell() {
  const [search, setSearch] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch((s) => !s); }
      if (e.key === "/" && !(e.target as HTMLElement).closest("input,textarea")) { e.preventDefault(); setSearch(true); }
    };
    const onOpen = () => setSearch(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("par:search", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("par:search", onOpen); };
  }, []);
  // the marketing site at "/" has its own top bar and no app chrome
  if (!pathname.startsWith("/app")) {
    return (
      <>
        <Wave />
        <ScrollTop />
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<div className="min-h-svh" />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="*" element={<main className="relative z-[1]"><NotFound site /></main>} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </>
    );
  }
  return (
    <>
      <Wave />
      <ScrollTop />
      <Rail onSearch={() => setSearch(true)} />
      <MobileTop onSearch={() => setSearch(true)} />
      <main className="relative z-[1] md:pl-[92px]">
        <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<div className="mx-auto max-w-[1180px] px-8 pt-16"><div className="skeleton h-12 w-64 rounded" /></div>}>
          <Routes>
            <Route path="/app" element={<Launches />} />
            <Route path="/app/t/:id" element={<Token />} />
            <Route path="/app/launch" element={<Create />} />
            <Route path="/app/claims" element={<Claims />} />
            <Route path="/app/guide" element={<Guide />} />
            <Route path="/app/verify" element={<Verify />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
      <MobileTabs />
      <WalletPicker />
      <SearchPalette open={search} onClose={() => setSearch(false)} />
    </>
  );
}

/** The hosted preview can't use path routing, so it routes on the hash. */
const Router = import.meta.env.VITE_ARTIFACT ? HashRouter : BrowserRouter;

export default function App() {
  return (
    <Router>
      <WalletProvider>
        <DataProvider>
          <Shell />
        </DataProvider>
      </WalletProvider>
    </Router>
  );
}
