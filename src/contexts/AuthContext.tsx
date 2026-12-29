import { createContext, useContext, useEffect, useRef, useState } from "react";
import { AuthError, Session, User } from "@supabase/supabase-js";
import { supabase, Profile } from "@/lib/supabase";

type AuthResult = { error: AuthError | Error | null };

type AuthContextType = {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signUp: (email: string, password: string, displayName: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);
  const lastFetchedUserIdRef = useRef<string | null>(null);

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();

      if (!mountedRef.current) return;
      if (!error && data) {
        setProfile(data as Profile);
      } else {
        setProfile(null);
      }
    } catch {
      if (mountedRef.current) {
        setProfile(null);
      }
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    let initialized = false;

    const applySession = async (nextSession: Session | null, forceFetch = false) => {
      if (!mountedRef.current) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      const nextUserId = nextSession?.user?.id ?? null;
      if (nextUserId) {
        if (forceFetch || lastFetchedUserIdRef.current !== nextUserId) {
          lastFetchedUserIdRef.current = nextUserId;
          await fetchProfile(nextUserId);
        }
      } else {
        lastFetchedUserIdRef.current = null;
        setProfile(null);
      }

      if (mountedRef.current) {
        setLoading(false);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!initialized) return;
      // Avoid awaiting inside Supabase's callback deadlock window
      setTimeout(() => {
        void applySession(nextSession, true);
      }, 0);
    });

    supabase.auth
      .getSession()
      .then(async ({ data: { session: initialSession } }) => {
        initialized = true;
        await applySession(initialSession, true);
      })
      .catch(() => {
        initialized = true;
        if (mountedRef.current) {
          setSession(null);
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
      });

    return () => {
      mountedRef.current = false;
      subscription.unsubscribe();
    };
  }, []);

  const signUp = async (email: string, password: string, displayName: string): Promise<AuthResult> => {
    try {
      const redirectUrl = `${window.location.origin}/`;
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            display_name: displayName,
          },
        },
      });
      return { error };
    } catch (err) {
      return { error: err instanceof Error ? err : new Error("Unable to reach auth service") };
    }
  };

  const signIn = async (email: string, password: string): Promise<AuthResult> => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      return { error };
    } catch (err) {
      return { error: err instanceof Error ? err : new Error("Unable to reach auth service") };
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Clear local session state gracefully even when offline
      setSession(null);
      setUser(null);
      setProfile(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signUp, signIn, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
