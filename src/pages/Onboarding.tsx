import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Copy, Link as LinkIcon, Heart } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function Onboarding() {
  const { profile, refreshProfile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [partnerCode, setPartnerCode] = useState("");
  const [step, setStep] = useState<"name" | "code" | "share">("name");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authLoading && profile) {
      // If user already has a name and partner, go to dashboard
      if (profile.display_name && profile.partner_id) {
        navigate("/dashboard");
      } else if (profile.display_name && !profile.partner_id) {
        setStep("code");
      }
    }
  }, [profile, authLoading, navigate]);

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      toast.error("Please enter a display name");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: displayName })
        .eq("id", profile?.id);

      if (error) throw error;

      await refreshProfile();
      toast.success("Name updated!");
      setStep("code");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleLinkPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerCode.trim()) {
      toast.error("Please enter a partner code");
      return;
    }

    setLoading(true);
    try {
      // Find partner by code
      const { data: partner, error: findError } = await supabase
        .from("profiles")
        .select("*")
        .eq("partner_code", partnerCode.toUpperCase())
        .single();

      if (findError || !partner) {
        toast.error("Invalid partner code");
        setLoading(false);
        return;
      }

      if (partner.id === profile?.id) {
        toast.error("You can't link with yourself!");
        setLoading(false);
        return;
      }

      if (partner.partner_id) {
        toast.error("This code is already linked to someone");
        setLoading(false);
        return;
      }

      // Link both profiles
      const { error: updateError1 } = await supabase
        .from("profiles")
        .update({ partner_id: partner.id })
        .eq("id", profile?.id);

      const { error: updateError2 } = await supabase
        .from("profiles")
        .update({ partner_id: profile?.id })
        .eq("id", partner.id);

      if (updateError1 || updateError2) {
        throw updateError1 || updateError2;
      }

      await refreshProfile();
      toast.success("🎉 Successfully linked with your partner!");
      navigate("/dashboard");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  const copyCode = () => {
    navigator.clipboard.writeText(profile?.partner_code || "");
    toast.success("Code copied to clipboard!");
  };

  if (authLoading || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-soft">
        <div className="text-center">
          <Heart className="w-12 h-12 text-primary mx-auto mb-4 animate-pulse" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-soft p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {step === "name" && (
          <Card className="shadow-soft border-2">
            <CardHeader>
              <CardTitle>Welcome! What's your name?</CardTitle>
              <CardDescription>This is how your partner will see you</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleUpdateName} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="displayName">Display Name</Label>
                  <Input
                    id="displayName"
                    type="text"
                    placeholder="Your name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="rounded-xl"
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-primary hover:opacity-90 text-primary-foreground font-semibold"
                  disabled={loading}
                >
                  {loading ? "Saving..." : "Continue"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {step === "code" && (
          <Card className="shadow-soft border-2">
            <CardHeader>
              <CardTitle>Link with your partner</CardTitle>
              <CardDescription>Enter their code or share yours</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <div className="p-4 bg-gradient-primary rounded-2xl">
                  <p className="text-sm font-medium text-primary-foreground mb-2">Your Partner Code</p>
                  <div className="flex items-center gap-2">
                    <code className="text-2xl font-bold text-primary-foreground tracking-wider flex-1">
                      {profile.partner_code}
                    </code>
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      onClick={copyCode}
                      className="rounded-xl"
                    >
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">Or</span>
                  </div>
                </div>

                <form onSubmit={handleLinkPartner} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="partnerCode">Enter Partner Code</Label>
                    <Input
                      id="partnerCode"
                      type="text"
                      placeholder="ABC123XY"
                      value={partnerCode}
                      onChange={(e) => setPartnerCode(e.target.value)}
                      className="rounded-xl uppercase"
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full rounded-xl bg-gradient-primary hover:opacity-90 text-primary-foreground font-semibold"
                    disabled={loading}
                  >
                    {loading ? "Linking..." : <><LinkIcon className="w-4 h-4 mr-2" /> Link Now</>}
                  </Button>
                </form>
              </div>
            </CardContent>
          </Card>
        )}
      </motion.div>
    </div>
  );
}
