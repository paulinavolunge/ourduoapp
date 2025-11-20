import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { Heart, Sparkles, Users, Trophy } from "lucide-react";

export default function Index() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      navigate("/dashboard");
    }
  }, [user, loading, navigate]);

  return (
    <div className="min-h-screen bg-gradient-soft overflow-hidden">
      <div className="max-w-6xl mx-auto px-4 py-12">
        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <motion.div
            className="inline-flex items-center justify-center w-20 h-20 bg-gradient-primary rounded-3xl mb-6 shadow-glow"
            animate={{
              scale: [1, 1.05, 1],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <Heart className="w-10 h-10 text-primary-foreground fill-current" />
          </motion.div>
          
          <h1 className="text-5xl md:text-6xl font-bold mb-4 bg-gradient-to-r from-primary via-accent to-success bg-clip-text text-transparent">
            SyncUp
          </h1>
          <p className="text-xl md:text-2xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            Stay connected with your partner through playful daily questions
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Button
              onClick={() => navigate("/auth")}
              size="lg"
              className="rounded-2xl h-14 px-8 bg-gradient-primary hover:opacity-90 text-primary-foreground font-bold text-lg shadow-glow"
            >
              Get Started
            </Button>
            <Button
              onClick={() => navigate("/auth")}
              size="lg"
              variant="outline"
              className="rounded-2xl h-14 px-8 border-2 font-semibold"
            >
              Sign In
            </Button>
          </div>
        </motion.div>

        {/* Features */}
        <div className="grid md:grid-cols-3 gap-6 mb-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            <div className="p-8 bg-card rounded-3xl shadow-soft border-2 h-full">
              <div className="w-14 h-14 bg-primary-light rounded-2xl flex items-center justify-center mb-4">
                <Sparkles className="w-7 h-7 text-primary" />
              </div>
              <h3 className="text-xl font-bold mb-3">Daily Questions</h3>
              <p className="text-muted-foreground">
                Answer one fun question each day with your partner and discover how in sync you are
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <div className="p-8 bg-card rounded-3xl shadow-soft border-2 h-full">
              <div className="w-14 h-14 bg-success-light rounded-2xl flex items-center justify-center mb-4">
                <Users className="w-7 h-7 text-success" />
              </div>
              <h3 className="text-xl font-bold mb-3">Easy Linking</h3>
              <p className="text-muted-foreground">
                Connect with your partner using a simple code - no complicated setup required
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <div className="p-8 bg-card rounded-3xl shadow-soft border-2 h-full">
              <div className="w-14 h-14 bg-accent-light rounded-2xl flex items-center justify-center mb-4">
                <Trophy className="w-7 h-7 text-accent" />
              </div>
              <h3 className="text-xl font-bold mb-3">Earn Points</h3>
              <p className="text-muted-foreground">
                Match answers to build your streak and score together as a couple
              </p>
            </div>
          </motion.div>
        </div>

        {/* CTA Section */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.5 }}
          className="text-center p-12 bg-gradient-primary rounded-3xl shadow-glow"
        >
          <h2 className="text-3xl font-bold text-primary-foreground mb-4">
            Ready to sync up with your partner?
          </h2>
          <p className="text-primary-foreground/80 mb-6 text-lg">
            Join couples who play together every day
          </p>
          <Button
            onClick={() => navigate("/auth")}
            size="lg"
            className="rounded-2xl h-14 px-8 bg-background text-foreground hover:bg-background/90 font-bold text-lg"
          >
            Start Playing Now
          </Button>
        </motion.div>
      </div>
    </div>
  );
}
