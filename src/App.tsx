import { useState, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { FaceAuthModal } from "./components/auth/Faceauthmodal";
import { supabase } from "@/integrations/supabase/client";
import { ScanFace, ShieldCheck } from "lucide-react";

const queryClient = new QueryClient();

// How long a successful face-auth session lasts (ms)
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const SESSION_KEY    = "face_auth_verified_at";

function isFaceSessionValid(): boolean {
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return false;
  return Date.now() - Number(raw) < SESSION_TTL_MS;
}

// ── Auth gate wrapper ────────────────────────────────────────────────────────
function FaceAuthGate({ children }: { children: React.ReactNode }) {
  // null = checking, true = has face enrolled, false = no face enrolled yet
  const [hasEnrolled, setHasEnrolled] = useState<boolean | null>(null);
  const [verified, setVerified]       = useState(false);
  const [mode, setMode]               = useState<"register" | "authenticate">("authenticate");
  const [showModal, setShowModal]     = useState(false);
  const [userId, setUserId]           = useState<string | null>(null);

  // On mount: check Supabase session + whether user has a face enrolled
  useEffect(() => {
    const init = async () => {
      // If already verified this browser session, skip
      if (isFaceSessionValid()) {
        setVerified(true);
        return;
      }

      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        // No Supabase session → just let them through (handle auth elsewhere)
        // or redirect to a login page if you have one.
        setVerified(true);
        return;
      }

      setUserId(user.id);

      // Check if face is enrolled
      const db = supabase as any; // typed via types.ts face_descriptors entry
      const { data } = await db
        .from("face_descriptors")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (data) {
        // Face enrolled → ask them to verify
        setHasEnrolled(true);
        setMode("authenticate");
      } else {
        // No face enrolled → offer registration
        setHasEnrolled(false);
        setMode("register");
      }

      setShowModal(true);
    };

    init();
  }, []);

  const handleSuccess = (ok: boolean) => {
    if (ok) {
      sessionStorage.setItem(SESSION_KEY, String(Date.now()));
      setVerified(true);
      setShowModal(false);
    }
  };

  const handleSkip = () => {
    // Allow skipping registration (first-time users). 
    // Remove this button if you want face auth to be mandatory.
    setVerified(true);
    setShowModal(false);
  };

  // Still checking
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
    <>
      {/* Blur the app content while modal is open */}
      <div
        className="contents"
        style={showModal && !verified ? { filter: 'blur(8px)', pointerEvents: 'none', userSelect: 'none' } : undefined}
      >
        {children}
      </div>

      {showModal && !verified && (
        <div className="fixed inset-0 z-50">
          <FaceAuthModal
            mode={mode}
            onSuccess={handleSuccess}
            onClose={handleSkip}
          />

          {/* Registration skip hint */}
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
    </>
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
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </FaceAuthGate>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;