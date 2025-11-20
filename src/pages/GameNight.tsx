import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase, Question } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { motion } from "framer-motion";
import { ArrowLeft, Sparkles } from "lucide-react";

export default function GameNight() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [choices, setChoices] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadGameNightQuestions();
  }, []);

  const loadGameNightQuestions = async () => {
    const { data, error } = await supabase
      .from("questions")
      .select("*")
      .eq("mode", "gamenight")
      .eq("active", true);

    if (data) {
      setQuestions(data as Question[]);
    }
    setLoading(false);
  };

  const handleChoice = (option: string) => {
    setChoices([...choices, option]);
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  };

  const currentQuestion = questions[currentIndex];
  const isComplete = currentIndex === questions.length - 1 && choices.length === questions.length;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-soft">
        <p className="text-muted-foreground">Loading game...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-soft p-4">
      <div className="max-w-2xl mx-auto pt-6">
        <Button
          onClick={() => navigate("/dashboard")}
          variant="ghost"
          className="mb-6 rounded-xl"
        >
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to Dashboard
        </Button>

        <div className="text-center mb-8">
          <Sparkles className="w-12 h-12 text-accent mx-auto mb-4" />
          <h1 className="text-3xl font-bold mb-2">Game Night</h1>
          <p className="text-muted-foreground">This or That - Play together!</p>
        </div>

        {!isComplete && currentQuestion && (
          <Card className="shadow-soft border-2">
            <CardContent className="pt-8 pb-8">
              <div className="text-center mb-6">
                <p className="text-sm text-muted-foreground mb-2">
                  Question {currentIndex + 1} of {questions.length}
                </p>
                <h2 className="text-2xl font-bold">{currentQuestion.question_text}</h2>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {(currentQuestion.options as string[]).map((option, index) => (
                  <motion.div
                    key={index}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => handleChoice(option)}
                      className="w-full h-32 rounded-2xl text-lg font-semibold bg-gradient-primary hover:opacity-90 text-primary-foreground shadow-soft"
                    >
                      {option}
                    </Button>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {isComplete && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <Card className="shadow-soft border-2">
              <CardContent className="pt-8 pb-8 text-center">
                <h2 className="text-2xl font-bold mb-4">Game Complete! 🎉</h2>
                <p className="text-muted-foreground mb-6">
                  Compare your answers with your partner to see how in sync you are!
                </p>
                <div className="space-y-3 mb-6">
                  {questions.map((q, i) => (
                    <div key={i} className="p-4 bg-muted rounded-xl text-left">
                      <p className="text-sm font-medium mb-1">{q.question_text}</p>
                      <p className="text-primary font-semibold">You chose: {choices[i]}</p>
                    </div>
                  ))}
                </div>
                <Button
                  onClick={() => navigate("/dashboard")}
                  className="w-full rounded-2xl h-14 bg-gradient-primary hover:opacity-90 text-primary-foreground font-semibold"
                >
                  Back to Dashboard
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </div>
  );
}
