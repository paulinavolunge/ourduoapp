import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase, Question, CoupleDailySession, Answer, Profile } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { Flame, Trophy, Heart, Loader2, Sparkles, LogOut } from "lucide-react";
import confetti from "canvas-confetti";

export default function Dashboard() {
  const { profile, user, signOut, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [partner, setPartner] = useState<Profile | null>(null);
  const [todaySession, setTodaySession] = useState<CoupleDailySession | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [myAnswer, setMyAnswer] = useState<Answer | null>(null);
  const [partnerAnswer, setPartnerAnswer] = useState<Answer | null>(null);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        navigate("/auth");
      } else if (!profile?.partner_id) {
        navigate("/onboarding");
      } else {
        loadDailyQuestion();
        loadPartner();
      }
    }
  }, [authLoading, user, profile, navigate]);

  const loadPartner = async () => {
    if (!profile?.partner_id) return;
    
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", profile.partner_id)
      .single();

    if (!error && data) {
      setPartner(data as Profile);
    }
  };

  const loadDailyQuestion = async () => {
    if (!profile?.id) return;

    setLoading(true);
    try {
      const today = new Date().toISOString().split("T")[0];
      const coupleId = profile.id < (profile.partner_id || "") ? profile.id : profile.partner_id;

      // Check for existing session
      const { data: existingSession } = await supabase
        .from("couple_daily_sessions")
        .select("*")
        .eq("couple_id", coupleId!)
        .eq("date", today)
        .maybeSingle();

      let session = existingSession;

      // If no session, create one
      if (!session) {
        // Get random question
        const { data: questions } = await supabase
          .from("questions")
          .select("*")
          .eq("active", true)
          .eq("mode", "daily");

        if (questions && questions.length > 0) {
          const randomQuestion = questions[Math.floor(Math.random() * questions.length)];
          
          const { data: newSession, error: createError } = await supabase
            .from("couple_daily_sessions")
            .insert({
              couple_id: coupleId!,
              question_id: randomQuestion.id,
              date: today,
            })
            .select()
            .single();

          if (!createError) {
            session = newSession;
          }
        }
      }

      if (session) {
        setTodaySession(session);

        // Load question
        const { data: question } = await supabase
          .from("questions")
          .select("*")
          .eq("id", session.question_id)
          .single();

        if (question) {
          setCurrentQuestion(question as Question);
        }

        // Load answers
        const { data: answers } = await supabase
          .from("answers")
          .select("*")
          .eq("session_id", session.id);

        if (answers) {
          const userAnswer = answers.find((a) => a.user_id === profile.id);
          const partnerAnswer = answers.find((a) => a.user_id === profile.partner_id);
          
          setMyAnswer(userAnswer || null);
          setPartnerAnswer(partnerAnswer || null);

          if (userAnswer && partnerAnswer) {
            setRevealed(true);
          }
        }
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed to load question");
    } finally {
      setLoading(false);
    }
  };

  const handleAnswer = async (option: string) => {
    if (!todaySession || !profile || myAnswer) return;

    try {
      const { error } = await supabase
        .from("answers")
        .insert({
          user_id: profile.id,
          question_id: todaySession.question_id,
          session_id: todaySession.id,
          answer_option: option,
        });

      if (error) throw error;

      await loadDailyQuestion();
      toast.success("Answer submitted!");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed to submit answer");
    }
  };

  const handleReveal = async () => {
    if (!myAnswer || !partnerAnswer || !todaySession || !profile) return;

    setRevealed(true);

    // Check if answers match
    if (myAnswer.answer_option === partnerAnswer.answer_option) {
      // Trigger confetti
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#FFD4C2", "#C2FFD4", "#D4C2FF"],
      });

      // Update scores
      const newScore = profile.score + 10;
      const today = new Date().toISOString().split("T")[0];
      const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
      const newStreak = profile.last_played === yesterday ? profile.streak + 1 : 1;

      // Update both partners
      await supabase
        .from("profiles")
        .update({ score: newScore, streak: newStreak, last_played: today })
        .eq("id", profile.id);

      if (profile.partner_id) {
        await supabase
          .from("profiles")
          .update({ score: newScore, streak: newStreak, last_played: today })
          .eq("id", profile.partner_id);
      }

      // Mark session complete
      await supabase
        .from("couple_daily_sessions")
        .update({ completed: true })
        .eq("id", todaySession.id);

      toast.success("🎉 In Sync! +10 points!");
    } else {
      await supabase
        .from("couple_daily_sessions")
        .update({ completed: true })
        .eq("id", todaySession.id);
      
      toast("Opposites attract! Better luck tomorrow 💕");
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  if (authLoading || loading || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-soft">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-primary mx-auto mb-4 animate-spin" />
          <p className="text-muted-foreground">Loading your daily question...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-soft p-4 pb-24">
      {/* Header */}
      <div className="max-w-2xl mx-auto pt-6 pb-4">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-primary rounded-2xl flex items-center justify-center shadow-glow">
              <Heart className="w-6 h-6 text-primary-foreground fill-current" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">SyncUp</h1>
              <p className="text-sm text-muted-foreground">
                {profile.display_name} & {partner?.display_name || "Partner"}
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={handleSignOut} className="rounded-xl">
            <LogOut className="w-5 h-5" />
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 mb-8">
          <Card className="shadow-soft border-2">
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-accent-light rounded-xl flex items-center justify-center">
                  <Flame className="w-5 h-5 text-accent-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{profile.streak}</p>
                  <p className="text-xs text-muted-foreground">Day Streak</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft border-2">
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-success-light rounded-xl flex items-center justify-center">
                  <Trophy className="w-5 h-5 text-success-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{profile.score}</p>
                  <p className="text-xs text-muted-foreground">Total Score</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Question Card */}
        {currentQuestion && (
          <Card className="shadow-soft border-2 mb-6">
            <CardHeader>
              <CardTitle className="text-center">Today's Question</CardTitle>
            </CardHeader>
            <CardContent>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-6"
              >
                <p className="text-xl font-semibold text-center px-4">
                  {currentQuestion.question_text}
                </p>

                {!myAnswer && (
                  <div className="grid grid-cols-1 gap-3">
                    {(currentQuestion.options as string[]).map((option, index) => (
                      <Button
                        key={index}
                        onClick={() => handleAnswer(option)}
                        className="rounded-2xl h-auto py-4 bg-card hover:bg-primary hover:text-primary-foreground border-2 text-foreground font-medium text-base"
                        variant="outline"
                      >
                        {option}
                      </Button>
                    ))}
                  </div>
                )}

                {myAnswer && !partnerAnswer && (
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="text-center py-8"
                  >
                    <Sparkles className="w-12 h-12 text-accent mx-auto mb-4 animate-pulse" />
                    <p className="text-lg font-semibold mb-2">Waiting for {partner?.display_name}...</p>
                    <p className="text-muted-foreground text-sm">You answered: {myAnswer.answer_option}</p>
                  </motion.div>
                )}

                {myAnswer && partnerAnswer && !revealed && (
                  <Button
                    onClick={handleReveal}
                    className="w-full rounded-2xl h-14 bg-gradient-primary hover:opacity-90 text-primary-foreground font-bold text-lg shadow-glow"
                  >
                    Reveal Answers
                  </Button>
                )}

                <AnimatePresence>
                  {revealed && myAnswer && partnerAnswer && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 bg-primary-light rounded-2xl">
                          <p className="text-sm font-medium mb-1">You</p>
                          <p className="font-semibold">{myAnswer.answer_option}</p>
                        </div>
                        <div className="p-4 bg-accent-light rounded-2xl">
                          <p className="text-sm font-medium mb-1">{partner?.display_name}</p>
                          <p className="font-semibold">{partnerAnswer.answer_option}</p>
                        </div>
                      </div>

                      {myAnswer.answer_option === partnerAnswer.answer_option ? (
                        <div className="p-6 bg-gradient-success rounded-2xl text-center">
                          <p className="text-2xl font-bold mb-2">🎉 In Sync!</p>
                          <p className="text-success-foreground">You both chose the same answer!</p>
                        </div>
                      ) : (
                        <div className="p-6 bg-muted rounded-2xl text-center">
                          <p className="text-xl font-bold mb-2">Opposites attract! 💕</p>
                          <p className="text-muted-foreground text-sm">Different answers, but that's okay!</p>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </CardContent>
          </Card>
        )}

        <Button
          onClick={() => navigate("/gamenight")}
          variant="outline"
          className="w-full rounded-2xl h-14 border-2 font-semibold"
        >
          Play Game Night Mode
        </Button>
      </div>
    </div>
  );
}
