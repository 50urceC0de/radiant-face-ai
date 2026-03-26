import { useState, useEffect, createContext, useContext } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { FaceAuthModal } from "./components/auth/Faceauthmodal";
import { supabase } from "@/integrations/supabase/client";
import { ScanFace } from "lucide-react";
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

  useEffect(() => {
    const init = async () => {
      // Check existing session
      if (isFaceSessionValid()) {
        const token = sessionStorage.getItem(SESSION_TOKEN_KEY);
        setUserToken(token);
        setVerified(true);
        return;
      }

      // Check if this device has a registered face
      const token = getUserToken();
      if (token) {
        // Check DB for enrolled face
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

  const handleSuccess = (ok: boolean, token?: string) => {
    if (ok) {
      const resolvedToken = token || getUserToken();
      sessionStorage.setItem(SESSION_KEY, String(Date.now()));
      if (resolvedToken) sessionStorage.setItem(SESSION_TOKEN_KEY, resolvedToken);
      setUserToken(resolvedToken);
      setVerified(true);
      setShowModal(false);
    }
  };

  const handleSkip = () => {
    setVerified(true);
    setShowModal(false);
  };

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
      {/* Avatar always visible - no blur */}
      {children}

      {showModal && !verified && (
        <div className="fixed inset-0 z-50">
          <FaceAuthModal
            mode={mode}
            onSuccess={(ok) => handleSuccess(ok)}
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
            <Route path="*" element={<NotFound />} />
          </Routes>
        </FaceAuthGate>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
