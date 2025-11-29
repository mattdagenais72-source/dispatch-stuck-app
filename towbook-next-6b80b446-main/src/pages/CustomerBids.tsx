import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Clock, DollarSign, User, MapPin, Loader2, CheckCircle } from "lucide-react";

interface Bid {
  id: string;
  price: number;
  eta_minutes: number;
  driver_notes: string | null;
  created_at: string;
  status: string;
  profiles: {
    name: string;
  };
}

interface Job {
  id: string;
  customer_name: string;
  service_type: string;
  pickup_location: string;
  destination: string | null;
  bidding_enabled: boolean;
  bidding_ends_at: string | null;
  winning_bid_id: string | null;
  payment_status?: string;
  stripe_payment_link_id?: string | null;
}

export default function CustomerBids() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const jobId = searchParams.get("job");
  const [job, setJob] = useState<Job | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!jobId) {
      navigate("/");
      return;
    }

    fetchJobAndBids();

    // Subscribe to real-time bid updates
    const channel = supabase
      .channel(`bids-${jobId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bids',
          filter: `job_id=eq.${jobId}`
        },
        (payload) => {
          console.log('Bid update:', payload);
          fetchJobAndBids();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [jobId, navigate]);

  const fetchJobAndBids = async () => {
    try {
      // Fetch job details
      const { data: jobData, error: jobError } = await supabase
        .from("jobs")
        .select("*")
        .eq("id", jobId)
        .single();

      if (jobError) throw jobError;
      setJob(jobData);

      // Fetch bids
      const { data: bidsData, error: bidsError } = await supabase
        .from("bids")
        .select(`
          id,
          price,
          eta_minutes,
          driver_notes,
          created_at,
          status,
          profiles (
            name
          )
        `)
        .eq("job_id", jobId)
        .order("price", { ascending: true });

      if (bidsError) throw bidsError;
      setBids(bidsData || []);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({
        title: "Error",
        description: "Failed to load bids",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptBid = async (bidId: string) => {
    setAccepting(bidId);
    try {
      const { data, error } = await supabase.functions.invoke("accept-bid", {
        body: { bidId, jobId },
      });

      if (error) throw error;

      toast({
        title: "Bid Accepted",
        description: "Redirecting to payment...",
      });

      // Redirect to Stripe checkout
      if (data?.paymentUrl) {
        window.location.href = data.paymentUrl;
      } else {
        toast({
          title: "Payment Link Missing",
          description: "Bid accepted but payment link not available. Please contact support.",
          variant: "destructive",
        });
        await fetchJobAndBids();
      }
    } catch (error) {
      console.error("Error accepting bid:", error);
      toast({
        title: "Error",
        description: "Failed to accept bid",
        variant: "destructive",
      });
    } finally {
      setAccepting(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card>
          <CardContent className="pt-6">
            <p>Job not found</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const pendingBids = bids.filter(bid => bid.status === 'pending');
  const acceptedBid = bids.find(bid => bid.status === 'accepted');

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 p-4">
      <div className="max-w-4xl mx-auto space-y-6 py-8">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Service Request Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p><strong>Customer:</strong> {job.customer_name}</p>
            <p><strong>Service:</strong> {job.service_type}</p>
            <p><strong>Pickup:</strong> {job.pickup_location}</p>
            {job.destination && <p><strong>Destination:</strong> {job.destination}</p>}
          </CardContent>
        </Card>

        {acceptedBid ? (
          <Card className="border-green-500 bg-green-50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-green-700">
                <CheckCircle className="h-5 w-5" />
                Bid Accepted!
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Driver</p>
                  <p className="font-medium">{acceptedBid.profiles.name}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Price</p>
                  <p className="font-medium text-lg">${acceptedBid.price.toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">ETA</p>
                  <p className="font-medium">{acceptedBid.eta_minutes} minutes</p>
                </div>
              </div>
              {acceptedBid.driver_notes && (
                <div>
                  <p className="text-sm text-muted-foreground">Driver Notes</p>
                  <p className="text-sm mt-1">{acceptedBid.driver_notes}</p>
                </div>
              )}
{job.payment_status !== 'paid' ? (
  <>
    <p className="text-sm text-green-700">
      Bid accepted. Please complete payment to confirm your driver.
    </p>
    {job.stripe_payment_link_id && (
      <Button className="mt-2" onClick={() => { window.location.href = job.stripe_payment_link_id as string; }}>
        Pay Now
      </Button>
    )}
  </>
) : (
  <p className="text-sm text-green-700">
    Payment received. Your driver will be dispatched shortly.
  </p>
)}
            </CardContent>
          </Card>
        ) : job.bidding_enabled ? (
          <>
            <Card>
              <CardHeader>
                <CardTitle>
                  {pendingBids.length === 0 ? "Waiting for Bids..." : `Available Bids (${pendingBids.length})`}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {pendingBids.length === 0 ? (
                  <div className="text-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
                    <p className="text-muted-foreground">
                      Nearby drivers are being notified. Bids will appear here in real-time.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {pendingBids.map((bid) => (
                      <Card key={bid.id} className="border-2">
                        <CardContent className="pt-6">
                          <div className="flex items-start justify-between">
                            <div className="space-y-3 flex-1">
                              <div className="flex items-center gap-2">
                                <User className="h-4 w-4 text-muted-foreground" />
                                <span className="font-medium">{bid.profiles.name}</span>
                              </div>
                              
                              <div className="grid grid-cols-2 gap-4">
                                <div className="flex items-center gap-2">
                                  <DollarSign className="h-4 w-4 text-green-600" />
                                  <span className="text-2xl font-bold">${bid.price.toFixed(2)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Clock className="h-4 w-4 text-blue-600" />
                                  <span className="text-lg">{bid.eta_minutes} min</span>
                                </div>
                              </div>

                              {bid.driver_notes && (
                                <div className="bg-secondary/50 p-3 rounded-md">
                                  <p className="text-sm">{bid.driver_notes}</p>
                                </div>
                              )}
                            </div>

                            <Button
                              onClick={() => handleAcceptBid(bid.id)}
                              disabled={accepting !== null}
                              className="ml-4"
                            >
                              {accepting === bid.id ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  Accepting...
                                </>
                              ) : (
                                "Accept Bid"
                              )}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        ) : (
          <Card>
            <CardContent className="pt-6">
              <p className="text-center text-muted-foreground">
                Bidding has ended for this job.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
