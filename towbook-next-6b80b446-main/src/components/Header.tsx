import { Bell, User, LogOut, MessageSquare, TruckIcon, MapPin, Mail } from "lucide-react";
import { useState, useEffect } from "react";
import { AvailableDriversDialog } from "./AvailableDriversDialog";
import { EmailInboxDialog } from "./EmailInboxDialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import stuckLogo from "@/assets/stuck-logo.jpg";
import { TawkToDialog } from "./TawkToDialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export const Header = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [showDriversMap, setShowDriversMap] = useState(false);
  const [showEmailInbox, setShowEmailInbox] = useState(false);
  const [userProfile, setUserProfile] = useState<{ name?: string; email?: string; role?: string } | null>(null);

  useEffect(() => {
    const fetchUserProfile = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('name, email, role')
          .eq('id', user.id)
          .single();
        
        setUserProfile(profile || { email: user.email });
      }
    };

    fetchUserProfile();
  }, []);

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast({
        title: "Error signing out",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Signed out successfully",
      });
      navigate("/auth");
    }
  };

  return (
    <header className="border-b border-border bg-card sticky top-0 z-50">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <img src={stuckLogo} alt="STUCK Logo" className="h-8 w-auto" />
          <h1 className="text-2xl font-bold text-foreground">STUCK</h1>
        </div>
        
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => setShowDriversMap(true)}
          >
            <MapPin className="h-4 w-4 mr-2" />
            Drivers
          </Button>
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => navigate('/driver')}
          >
            <TruckIcon className="h-4 w-4 mr-2" />
            Driver Portal
          </Button>
          <TawkToDialog />
          <Button 
            variant="ghost" 
            size="icon"
            onClick={() => setShowEmailInbox(true)}
            title="Email Inbox"
          >
            <Mail className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon">
            <Bell className="h-5 w-5" />
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon">
                <User className="h-5 w-5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 bg-card border-border">
              <div className="space-y-2">
                <div className="flex items-center gap-2 pb-2 border-b border-border">
                  <div className="p-2 rounded-full bg-primary/10">
                    <User className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {userProfile?.name || 'Dispatcher'}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {userProfile?.email || 'Loading...'}
                    </p>
                  </div>
                </div>
                {userProfile?.role && (
                  <div className="py-1">
                    <p className="text-xs text-muted-foreground">Role</p>
                    <p className="text-sm font-medium text-foreground capitalize">
                      {userProfile.role}
                    </p>
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
          <Button variant="ghost" size="icon" onClick={handleSignOut}>
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
      </div>
      <AvailableDriversDialog 
        open={showDriversMap} 
        onOpenChange={setShowDriversMap}
      />
      <EmailInboxDialog 
        open={showEmailInbox} 
        onOpenChange={setShowEmailInbox}
      />
    </header>
  );
};
