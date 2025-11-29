import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MapPin, CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export default function ShareLocation() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [shared, setShared] = useState(false);
  const [jobInfo, setJobInfo] = useState<any>(null);

  useEffect(() => {
    if (jobId) {
      fetchJobInfo();
    }
  }, [jobId]);

  const fetchJobInfo = async () => {
    const { data, error } = await supabase
      .from('jobs')
      .select('customer_name, pickup_location')
      .eq('id', jobId)
      .single();

    if (!error && data) {
      setJobInfo(data);
    }
  };

  const shareLocation = async () => {
    if (!jobId) return;

    setLoading(true);

    if (!navigator.geolocation) {
      toast({
        title: "Not supported",
        description: "Your device doesn't support location sharing",
        variant: "destructive",
      });
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;

        try {
          const { error } = await supabase.functions.invoke('update-job-location', {
            body: { jobId, latitude, longitude }
          });

          if (error) throw error;

          setShared(true);
          toast({
            title: "✅ Location shared!",
            description: "We've received your location. Thank you!",
          });
        } catch (error) {
          console.error('Error sharing location:', error);
          toast({
            title: "Error",
            description: "Failed to share location. Please try again.",
            variant: "destructive",
          });
        } finally {
          setLoading(false);
        }
      },
      (error) => {
        console.error('Geolocation error:', error);
        toast({
          title: "Location access denied",
          description: "Please enable location access in your browser settings",
          variant: "destructive",
        });
        setLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/5 via-background to-secondary/5 p-4">
      <Card className="w-full max-w-md p-8">
        <div className="flex flex-col items-center text-center space-y-6">
          {!shared ? (
            <>
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <MapPin className="w-8 h-8 text-primary" />
              </div>
              
              <div className="space-y-2">
                <h1 className="text-2xl font-bold">Share Your Location</h1>
                {jobInfo && (
                  <p className="text-muted-foreground">
                    Hi {jobInfo.customer_name}, we need your exact GPS location for pickup.
                  </p>
                )}
                <p className="text-sm text-muted-foreground">
                  This helps our driver find you quickly and accurately.
                </p>
              </div>

              <Button 
                onClick={shareLocation} 
                disabled={loading}
                size="lg"
                className="w-full"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Getting location...
                  </>
                ) : (
                  <>
                    <MapPin className="mr-2 h-4 w-4" />
                    Share My Location
                  </>
                )}
              </Button>

              <p className="text-xs text-muted-foreground">
                Your location will only be used for this tow service request
              </p>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-success" />
              </div>
              
              <div className="space-y-2">
                <h1 className="text-2xl font-bold">Thank You!</h1>
                <p className="text-muted-foreground">
                  We've received your location. Our driver will be on their way soon.
                </p>
              </div>

              <Button 
                onClick={() => window.close()}
                variant="outline"
                className="w-full"
              >
                Close This Window
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
