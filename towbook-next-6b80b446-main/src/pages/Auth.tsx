import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import stuckLogo from "@/assets/stuck-logo.jpg";
import { z } from "zod";
import ZipCodeRadiusPicker from "@/components/ZipCodeRadiusPicker";

const phoneSchema = z.string()
  .min(10, "Phone number must be at least 10 digits")
  .max(15, "Phone number must be less than 15 digits")
  .regex(/^[\d\s\-\+\(\)]+$/, "Phone number can only contain digits, spaces, and +()-");

export default function Auth() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [zipCodes, setZipCodes] = useState("");
  const [servicesOffered, setServicesOffered] = useState<string[]>([]);
  const [phoneError, setPhoneError] = useState("");

  useEffect(() => {
    // Check if already logged in
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        navigate("/");
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        navigate("/");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError("");
    
    // Validate phone number
    const phoneValidation = phoneSchema.safeParse(phoneNumber);
    if (!phoneValidation.success) {
      setPhoneError(phoneValidation.error.errors[0].message);
      return;
    }

    // Validate required fields
    if (!name.trim()) {
      toast({
        title: "Name required",
        description: "Please enter your name",
        variant: "destructive",
      });
      return;
    }

    if (servicesOffered.length === 0) {
      toast({
        title: "Services required",
        description: "Please select at least one service you offer",
        variant: "destructive",
      });
      return;
    }

    if (!zipCodes.trim()) {
      toast({
        title: "Zip codes required",
        description: "Please enter the zip codes you cover",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    try {
      // Parse zip codes (comma or space separated)
      const zipCodesArray = zipCodes
        .split(/[,\s]+/)
        .map(z => z.trim())
        .filter(z => z.length > 0);

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/`,
          data: {
            phone_number: phoneNumber,
            name: name
          }
        }
      });

      if (authError) throw authError;

      // Update profile with driver information
      if (authData.user) {
        const { error: profileError } = await supabase
          .from('profiles')
          .update({
            name: name,
            services_offered: servicesOffered,
            covered_zip_codes: zipCodesArray,
            role: 'driver'
          })
          .eq('id', authData.user.id);

        if (profileError) {
          console.error('Profile update error:', profileError);
        }
      }

      toast({
        title: "Account created!",
        description: "Your account is pending approval. You'll receive access once an administrator approves your registration.",
      });
      
      // Reset form
      setEmail("");
      setPassword("");
      setName("");
      setPhoneNumber("");
      setZipCodes("");
      setServicesOffered([]);
    } catch (error: any) {
      toast({
        title: "Sign up failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const toggleService = (service: string) => {
    setServicesOffered(prev => 
      prev.includes(service)
        ? prev.filter(s => s !== service)
        : [...prev, service]
    );
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const { data: authData, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      // Check approval status
      const { data: profile } = await supabase
        .from('profiles')
        .select('approval_status')
        .eq('id', authData.user.id)
        .single();

      if (profile?.approval_status === 'pending') {
        // Sign them out immediately
        await supabase.auth.signOut();
        toast({
          title: "Account Pending Approval",
          description: "Your account is awaiting administrator approval. You'll be able to sign in once approved.",
          variant: "destructive",
        });
        return;
      }

      if (profile?.approval_status === 'rejected') {
        await supabase.auth.signOut();
        toast({
          title: "Access Denied",
          description: "Your account registration was not approved. Please contact support for more information.",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Welcome back!",
        description: "You have successfully signed in.",
      });
    } catch (error: any) {
      toast({
        title: "Sign in failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-4">
          <div className="flex justify-center">
            <img src={stuckLogo} alt="STUCK Logo" className="h-16 w-auto" />
          </div>
          <CardTitle className="text-2xl text-center">Welcome to STUCK</CardTitle>
          <CardDescription className="text-center">
            Sign in to your account or create a new one
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="signin" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="signin">Sign In</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>
            
            <TabsContent value="signin">
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signin-email">Email</Label>
                  <Input
                    id="signin-email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signin-password">Password</Label>
                  <Input
                    id="signin-password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? "Signing in..." : "Sign In"}
                </Button>
              </form>
            </TabsContent>
            
            <TabsContent value="signup">
              <form onSubmit={handleSignUp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-name">Full Name</Label>
                  <Input
                    id="signup-name"
                    type="text"
                    placeholder="John Doe"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-phone">Phone Number</Label>
                  <Input
                    id="signup-phone"
                    type="tel"
                    placeholder="(555) 123-4567"
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      setPhoneError("");
                    }}
                    required
                  />
                  {phoneError && (
                    <p className="text-sm text-destructive">{phoneError}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Password</Label>
                  <Input
                    id="signup-password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                  />
                </div>
                <div className="space-y-3">
                  <Label>Services Offered</Label>
                  <div className="space-y-2">
                    {[
                      { id: 'towing', label: 'Towing' },
                      { id: 'lockout', label: 'Lockout Service' },
                      { id: 'jumpstart', label: 'Jump Start' },
                      { id: 'fuel_delivery', label: 'Fuel Delivery' },
                      { id: 'tire_change', label: 'Tire Change' }
                    ].map(service => (
                      <div key={service.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={service.id}
                          checked={servicesOffered.includes(service.id)}
                          onCheckedChange={() => toggleService(service.id)}
                        />
                        <label
                          htmlFor={service.id}
                          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                        >
                          {service.label}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-zipcodes">Zip Codes Covered</Label>
                  <Textarea
                    id="signup-zipcodes"
                    placeholder="Enter zip codes separated by commas (e.g., 90210, 90211, 90212)"
                    value={zipCodes}
                    onChange={(e) => setZipCodes(e.target.value)}
                    required
                    rows={3}
                  />
                  <p className="text-xs text-muted-foreground">
                    Separate multiple zip codes with commas or spaces, or use the tool below
                  </p>
                </div>

                <ZipCodeRadiusPicker
                  currentZipCodes={zipCodes
                    .split(/[,\s]+/)
                    .map(z => z.trim())
                    .filter(z => z.length > 0)}
                  onZipCodesFound={(zipCodesArray) => {
                    setZipCodes(zipCodesArray.join(', '));
                  }}
                />
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? "Creating account..." : "Sign Up as Driver"}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
