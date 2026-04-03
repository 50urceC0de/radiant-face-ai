import { useState, useEffect, useCallback, createContext, useContext } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import VoiceDemo from "./pages/VoiceDemo";
import { FaceAuthModal } from "./components/auth/Faceauthmodal";
import { supabase } from "@/integrations/supabase/client";
import { ScanFace, ShieldCheck, ShieldOff } from "lucide-react";
import { getUserToken } from "./hooks/Usefaceauth";

const queryClient = new QueryClient();

const SESSION_TTL_MS = 30 * 60 * 1000;
const SESSION_KEY = "face_auth_verified_at";
const SESSION_TOKEN_KEY = "face_auth_user_token";

function isFaceSessionValid(): boolean {
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return false;
  return Date.now() - Number(raw) < SESSION_TTL_MS;
}

// ── Auth Context ─────────────────────────────────────────────────────────────
interface AuthContextType {
  verified: boolean;
  userToken: string | null;
}

const AuthContext = createContext<AuthContextType>({ verified: false, userToken: null });
export const useAuth = () => useContext(AuthContext);

// ── Auth Gate ────────────────────────────────────────────────────────────────
function FaceAuthGate({ children }: { children: React.ReactNode }) {
  const [hasEnrolled, setHasEnrolled] = useState<boolean | null>(null);
  const [verified, setVerified] = useState(false);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [mode, setMode] = useState<"register" | "authenticate">("authenticate");
  const [showModal, setShowModal] = useState(false);
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    const init = async () => {
      if (isFaceSessionValid()) {
        const token = sessionStorage.getItem(SESSION_TOKEN_KEY);
        setUserToken(token);
        setVerified(true);
        return;
      }

      const token = getUserToken();
      if (token) {
        const { data } = await (supabase as any)
          .from("face_descriptors")
          .select("id")
          .eq("user_token", token)
          .maybeSingle();

        if (data) {
          setHasEnrolled(true);
          setMode("authenticate");
        } else {
          setHasEnrolled(false);
          setMode("register");
        }
      } else {
        setHasEnrolled(false);
        setMode("register");
      }

      setShowModal(true);
    };

    init();
  }, []);

  const handleSuccess = useCallback((ok: boolean) => {
    if (ok) {
      const resolvedToken = getUserToken();
      sessionStorage.setItem(SESSION_KEY, String(Date.now()));
      if (resolvedToken) sessionStorage.setItem(SESSION_TOKEN_KEY, resolvedToken);
      setUserToken(resolvedToken);
      setVerified(true);
      setSkipped(false);
      setShowModal(false);
    }
  }, []);

  // User dismissed modal without completing — track as skipped
  const handleSkip = useCallback(() => {
    setSkipped(true);
    setShowModal(false);
  }, []);

  // Re-open from the floating button
  const reopenModal = () => {
    setSkipped(false);
    setShowModal(true);
  };

  // Loading state
  if (!verified && hasEnrolled === null && !showModal) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <ScanFace className="w-8 h-8 text-primary animate-pulse" />
          <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider">
            Initialising…
          </p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ verified, userToken }}>
      {children}

      {/* ── Face auth modal ─────────────────────────────────────────── */}
      {showModal && !verified && (
        <div className="fixed inset-0 z-50">
          <FaceAuthModal
            mode={mode}
            onSuccess={handleSuccess}
            onClose={handleSkip}
          />

          {mode === "register" && (
            <div className="absolute bottom-8 left-0 right-0 flex justify-center">
              <button
                onClick={handleSkip}
                className="text-xs text-muted-foreground/60 underline underline-offset-4 hover:text-muted-foreground transition-colors"
              >
                Skip for now
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Floating trigger — always visible when not verified ──────── */}
      {!showModal && !verified && (
        <button
          onClick={reopenModal}
          title={mode === "register" ? "Set up face authentication" : "Verify your identity"}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2 px-3 py-2 rounded-full
                     bg-background/80 border border-amber-500/30 backdrop-blur-md shadow-lg
                     hover:border-amber-400/60 hover:bg-amber-500/5
                     transition-all duration-200 group animate-pulse-slow"
        >
          <ShieldOff className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-medium text-amber-400">
            {mode === "register" ? "Set up face ID" : "Verify face"}
          </span>
        </button>
      )}

      {/* ── Verified badge ───────────────────────────────────────────── */}
      {verified && (
        <div
          className="fixed bottom-6 right-6 z-40 flex items-center gap-1.5 px-2.5 py-1.5
                     rounded-full bg-green-500/10 border border-green-500/20 pointer-events-none"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-green-400" />
          <span className="text-[10px] text-green-400 font-mono">Face verified</span>
        </div>
      )}
    </AuthContext.Provider>
  );
}

// ── App ──────────────────────────────────────────────────────────────────────
const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <FaceAuthGate>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/voice-demo" element={<VoiceDemo />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </FaceAuthGate>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;