import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogOut, MapPin, Phone, Mail, Car, Navigation, Share2, DollarSign, Sun } from "lucide-react";
import { playJobAlert } from "@/utils/audioAlert";
import { BidDialog } from "@/components/BidDialog";
import NoSleep from "nosleep.js";
import { useDriverStability } from "@/hooks/useDriverStability";
import { InstallPrompt } from "@/components/InstallPrompt";

interface Job {
  id: string;
  customer_name: string;
  phone: string;
  email: string | null;
  pickup_location: string;
  destination: string | null;
  year: string;
  make: string;
  model: string;
  color: string;
  status: string;
  distance_miles: number | null;
  distance?: number | null;
  created_at: string;
  tracking_token: string | null;
  service_type: string;
  bidding_enabled: boolean;
  bidding_ends_at: string | null;
}

interface BiddingJob {
  id: string;
  customer_name: string;
  service_type: string;
  pickup_location: string;
  destination: string | null;
  year: string;
  make: string;
  model: string;
  color: string;
  bidding_enabled: boolean;
  bidding_ends_at: string;
  created_at: string;
}

const Driver = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [biddingJobs, setBiddingJobs] = useState<BiddingJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [isAvailable, setIsAvailable] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [screenAwake, setScreenAwake] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const availabilityWatchIdRef = useRef<number | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const noSleepRef = useRef<NoSleep | null>(null);
  const wakeLockRef = useRef<any>(null);
  
  // Initialize driver stability features
  useDriverStability();

  useEffect(() => {
    // Register service worker for PWA
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/service-worker.js')
        .then((registration) => {
          console.log('Service Worker registered:', registration);
        })
        .catch((error) => {
          console.log('Service Worker registration failed:', error);
        });
    }

    // Initialize NoSleep
    noSleepRef.current = new NoSleep();

    const requestPermissions = async () => {
      // Request notification permission
      if ('Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
      
      // Request location permission
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          () => {
            toast.success("Location access granted");
          },
          (error) => {
            console.error("Location permission denied:", error);
            toast.error("Please enable location access to receive job updates");
          }
        );
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        navigate("/auth");
        return;
      }
      setUser(session.user);
      requestPermissions();

      // Load availability from localStorage and database
      const storedAvailability = localStorage.getItem('driver_availability');
      const wasAvailable = storedAvailability === 'true';
      
      setTimeout(async () => {
        const { data } = await supabase
          .from('profiles')
          .select('is_available')
          .eq('id', session.user.id)
          .maybeSingle();
        
        // Resume online status if driver was online before
        if (data && (data.is_available || wasAvailable)) {
          setIsAvailable(true);
          beginAvailabilityWatch();
          startHeartbeat();
        } else if (data) {
          setIsAvailable(!!data.is_available);
        }
      }, 0);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate("/auth");
      } else {
        setUser(session.user);
      }
    });

    // Handle page visibility changes - keep tracking in background
    const handleVisibilityChange = () => {
      if (document.hidden) {
        console.log('Page hidden - continuing background tracking');
      } else {
        console.log('Page visible - resuming foreground tracking');
        // Refresh location immediately when returning
        if (isAvailable && availabilityWatchIdRef.current === null) {
          beginAvailabilityWatch();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [navigate]);

  useEffect(() => {
    if (!user) return;

    fetchDriverJobs();
    fetchBiddingJobs();

    const jobsChannel = supabase
      .channel('driver-jobs')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'jobs',
          filter: `assigned_driver_id=eq.${user.id}`
        },
        (payload) => {
          console.log('Job update:', payload);
          
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            fetchDriverJobs();
            playJobAlert();
            
            if ('Notification' in window && Notification.permission === 'granted') {
              const job = payload.new as Job;
              new Notification('New Job Assigned!', {
                body: `${job.customer_name} - ${job.pickup_location}`,
                icon: '/favicon.ico',
              });
            }
            
            toast.success("New job assigned to you!");
          }
        }
      )
      .subscribe();

    // Listen for new bidding opportunities
    const biddingChannel = supabase
      .channel('bidding-jobs')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'jobs',
        },
        (payload) => {
          console.log('New job available for bidding:', payload);
          if (payload.new && (payload.new as any).bidding_enabled) {
            fetchBiddingJobs();
            playJobAlert();
            
            if ('Notification' in window && Notification.permission === 'granted') {
              const job = payload.new as BiddingJob;
              new Notification('New Job Available for Bidding!', {
                body: `${job.customer_name} - ${job.pickup_location}`,
                icon: '/favicon.ico',
              });
            }
            
            toast.success("New job available for bidding!");
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(jobsChannel);
      supabase.removeChannel(biddingChannel);
      // Note: Don't mark offline here - let the driver stay online
      // They only go offline when explicitly toggling or signing out
    };
  }, [user]);

  const fetchDriverJobs = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('assigned_driver_id', user.id)
        .in('status', ['waiting', 'enroute', 'dispatched'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      setJobs(data || []);
    } catch (error) {
      console.error('Error fetching jobs:', error);
      toast.error("Failed to load jobs");
    } finally {
      setLoading(false);
    }
  };

  const fetchBiddingJobs = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('bidding_enabled', true)
        .is('assigned_driver_id', null)
        .gt('bidding_ends_at', new Date().toISOString())
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Check if driver already bid on each job
      const jobsWithBidStatus = await Promise.all(
        (data || []).map(async (job) => {
          const { data: bid } = await supabase
            .from('bids')
            .select('id')
            .eq('job_id', job.id)
            .eq('driver_id', user.id)
            .maybeSingle();
          
          return { ...job, alreadyBid: !!bid };
        })
      );

      setBiddingJobs(jobsWithBidStatus.filter((job: any) => !job.alreadyBid));
    } catch (error) {
      console.error('Error fetching bidding jobs:', error);
    }
  };

  const updateJobStatus = async (jobId: string, newStatus: 'enroute' | 'onsite' | 'completed') => {
    try {
      const { error } = await supabase
        .from('jobs')
        .update({ status: newStatus })
        .eq('id', jobId);

      if (error) throw error;

      setJobs(jobs.map(job => 
        job.id === jobId ? { ...job, status: newStatus } : job
      ).filter(job => newStatus !== 'completed' || job.id !== jobId));

      if (newStatus === 'completed') {
        stopSharingLocation();
      }

      toast.success(`Job marked as ${newStatus}`);
    } catch (error) {
      console.error('Error updating job status:', error);
      toast.error("Failed to update job status");
    }
  };

  const handleSignOut = async () => {
    stopSharingLocation();
    stopHeartbeat();
    // Mark offline on sign out and clear stored state
    if (user) {
      await supabase.from('profiles').update({ is_available: false }).eq('id', user.id);
      localStorage.removeItem('driver_availability');
    }
    await supabase.auth.signOut();
    navigate("/auth");
  };

  // Heartbeat to maintain online status
  const startHeartbeat = () => {
    // Send heartbeat every 30 seconds
    heartbeatIntervalRef.current = setInterval(async () => {
      if (user && isAvailable) {
        try {
          await supabase
            .from('profiles')
            .update({ 
              is_available: true,
              location_updated_at: new Date().toISOString()
            })
            .eq('id', user.id);
          console.log('Heartbeat sent');
        } catch (error) {
          console.error('Heartbeat error:', error);
        }
      }
    }, 30000); // 30 seconds
  };

  const stopHeartbeat = () => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
  };
  const startSharingLocation = (jobId: string) => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }

    setSharingLocation(true);
    
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        
        try {
          await supabase.functions.invoke('update-driver-location', {
            body: {
              latitude,
              longitude,
              heading: position.coords.heading,
              speed: position.coords.speed,
              jobId,
            },
          });
        } catch (error) {
          console.error('Error updating location:', error);
        }
      },
      (error) => {
        console.error('Geolocation error:', error);
        toast.error("Could not get your location");
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 5000,
      }
    );
  };

  const stopSharingLocation = () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharingLocation(false);
  };

  // Start background availability location updates (no job context)
  const beginAvailabilityWatch = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }

    // Send an immediate one-time position so you appear right away
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          await supabase.functions.invoke('update-driver-location', {
            body: {
              latitude,
              longitude,
              heading: position.coords.heading,
              speed: position.coords.speed,
            },
          });
        } catch (error) {
          console.error('Error updating location (one-time):', error);
        }
      },
      (error) => {
        console.error('Geolocation error (one-time):', error);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
    );

    // Then keep watching in the background
    availabilityWatchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          await supabase.functions.invoke('update-driver-location', {
            body: {
              latitude,
              longitude,
              heading: position.coords.heading,
              speed: position.coords.speed,
            },
          });
        } catch (error) {
          console.error('Error updating location:', error);
        }
      },
      (error) => {
        console.error('Geolocation error:', error);
        toast.error("Could not get your location");
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 5000,
      }
    );
  };
  const toggleAvailability = async () => {
    if (!user || isToggling) return;

    setIsToggling(true);
    try {
      if (isAvailable) {
        // Stop sharing location
        if (availabilityWatchIdRef.current !== null) {
          navigator.geolocation.clearWatch(availabilityWatchIdRef.current);
          availabilityWatchIdRef.current = null;
        }
        stopHeartbeat();

        // Update profile to not available and confirm it updated
        const { data, error } = await supabase
          .from('profiles')
          .update({ is_available: false })
          .eq('id', user.id)
          .select('id, is_available')
          .maybeSingle();

        if (error) {
          console.error('Availability OFF update error:', error);
          toast.error(`Failed to update availability: ${error.message}`);
          return;
        }
        if (!data) {
          console.warn('No profile row found when setting offline.');
          toast.error('Profile not found for your account. Please contact support.');
          return;
        }

        setIsAvailable(false);
        localStorage.setItem('driver_availability', 'false');
        toast.success('You are now offline');
      } else {
        // Start sharing location
        if (!navigator.geolocation) {
          toast.error('Geolocation is not supported by your browser');
          return;
        }

        // Update profile to available and confirm it updated
        const { data, error } = await supabase
          .from('profiles')
          .update({ is_available: true })
          .eq('id', user.id)
          .select('id, is_available')
          .maybeSingle();

        if (error) {
          console.error('Availability ON update error:', error);
          toast.error(`Failed to update availability: ${error.message}`);
          return;
        }
        if (!data) {
          console.warn('No profile row found when setting online.');
          toast.error('Profile not found for your account. Please contact support.');
          return;
        }

        beginAvailabilityWatch();
        startHeartbeat();
        setIsAvailable(true);
        localStorage.setItem('driver_availability', 'true');
        toast.success('You are now online and visible to dispatchers');
      }
    } finally {
      setIsToggling(false);
    }
  };

  const toggleScreenAwake = async () => {
    try {
      if (!screenAwake) {
        // Try Wake Lock API first (Android Chrome)
        if ('wakeLock' in navigator) {
          try {
            wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
            wakeLockRef.current.addEventListener('release', () => {
              console.log('Wake Lock released');
            });
            toast.success("Screen will stay awake");
            setScreenAwake(true);
            return;
          } catch (err) {
            console.log('Wake Lock not supported, using NoSleep');
          }
        }

        // Fallback to NoSleep.js (iOS Safari)
        if (noSleepRef.current) {
          await noSleepRef.current.enable();
          toast.success("Screen will stay awake");
          setScreenAwake(true);
        }
      } else {
        // Disable wake lock
        if (wakeLockRef.current) {
          await wakeLockRef.current.release();
          wakeLockRef.current = null;
        }
        
        if (noSleepRef.current) {
          noSleepRef.current.disable();
        }
        
        toast.info("Screen wake disabled");
        setScreenAwake(false);
      }
    } catch (error) {
      console.error('Error toggling screen wake:', error);
      toast.error("Failed to toggle screen wake");
    }
  };

  const copyTrackingLink = (trackingToken: string) => {
    const link = `${window.location.origin}/track/${trackingToken}`;
    navigator.clipboard.writeText(link);
    toast.success("Tracking link copied to clipboard");
  };

  const statusColors: Record<string, string> = {
    waiting: "bg-yellow-500",
    enroute: "bg-blue-500",
    completed: "bg-green-500",
    dispatched: "bg-purple-500",
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="flex items-center justify-between px-6 py-4">
          <h1 className="text-2xl font-bold text-foreground">Driver Portal</h1>
          <div className="flex items-center gap-2">
            <Button 
              variant={screenAwake ? "default" : "outline"}
              size="icon"
              onClick={toggleScreenAwake}
              title={screenAwake ? "Screen awake enabled" : "Keep screen awake"}
            >
              <Sun className={`h-4 w-4 ${screenAwake ? 'text-yellow-400' : ''}`} />
            </Button>
            <Button 
              variant={isAvailable ? "default" : "outline"} 
              onClick={toggleAvailability}
              disabled={isToggling}
              aria-busy={isToggling}
            >
              <MapPin className="h-4 w-4 mr-2" />
              {isAvailable ? "Online" : "Go Online"}
            </Button>
            <Button variant="ghost" size="icon" onClick={handleSignOut}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto p-6 max-w-4xl">
        <Tabs defaultValue="assigned" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="assigned">
              Assigned Jobs ({jobs.length})
            </TabsTrigger>
            <TabsTrigger value="bidding">
              Bidding Opportunities ({biddingJobs.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="assigned" className="space-y-4">
            {jobs.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <p className="text-muted-foreground">No jobs assigned yet</p>
                  <p className="text-sm text-muted-foreground mt-2">
                    You'll be notified when a job is assigned to you
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {jobs.map((job) => (
                  <Card key={job.id}>
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <CardTitle className="text-lg">{job.customer_name}</CardTitle>
                        <Badge className={statusColors[job.status]}>
                          {job.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-center gap-2 text-sm">
                        <Phone className="h-4 w-4 text-muted-foreground" />
                        <a href={`tel:${job.phone}`} className="hover:underline">
                          {job.phone}
                        </a>
                      </div>

                      {job.email && (
                        <div className="flex items-center gap-2 text-sm">
                          <Mail className="h-4 w-4 text-muted-foreground" />
                          <a href={`mailto:${job.email}`} className="hover:underline">
                            {job.email}
                          </a>
                        </div>
                      )}

                      <div className="flex items-center gap-2 text-sm">
                        <Car className="h-4 w-4 text-muted-foreground" />
                        <span>{job.year} {job.make} {job.model} - {job.color}</span>
                      </div>

                      <div className="flex items-start gap-2 text-sm">
                        <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                        <div>
                          <p className="font-medium">Pickup:</p>
                          <p className="text-muted-foreground">{job.pickup_location}</p>
                        </div>
                      </div>

                      {job.destination && (
                        <div className="flex items-start gap-2 text-sm">
                          <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                          <div>
                            <p className="font-medium">Destination:</p>
                            <p className="text-muted-foreground">{job.destination}</p>
                          </div>
                        </div>
                      )}

                      {(job.distance_miles || job.distance) && (
                        <p className="text-sm text-muted-foreground">
                          Distance: {(job.distance_miles || job.distance)?.toFixed(1)} miles
                        </p>
                      )}

                      <div className="flex gap-2 pt-2">
                        {job.status === "waiting" || job.status === "dispatched" ? (
                          <Button
                            onClick={() => {
                              updateJobStatus(job.id, "enroute");
                              startSharingLocation(job.id);
                            }}
                            className="flex-1"
                          >
                            <Navigation className="h-4 w-4 mr-2" />
                            Start Job
                          </Button>
                        ) : null}
                        
                        {job.status === "enroute" ? (
                          <Button
                            onClick={() => updateJobStatus(job.id, "onsite")}
                            className="flex-1"
                          >
                            Mark On-Site
                          </Button>
                        ) : null}
                        
                        {job.status === "onsite" ? (
                          <Button
                            onClick={() => updateJobStatus(job.id, "completed")}
                            className="flex-1"
                          >
                            Mark Complete
                          </Button>
                        ) : null}

                        {job.tracking_token && (
                          <Button
                            onClick={() => copyTrackingLink(job.tracking_token!)}
                            variant="outline"
                            size="icon"
                            title="Copy tracking link"
                          >
                            <Share2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="bidding" className="space-y-4">
            {biddingJobs.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <p className="text-muted-foreground">No jobs available for bidding</p>
                  <p className="text-sm text-muted-foreground mt-2">
                    You'll be notified when jobs in your area become available
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {biddingJobs.map((job) => (
                  <Card key={job.id} className="border-2 border-primary/20">
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <CardTitle className="text-lg">{job.customer_name}</CardTitle>
                        <Badge variant="outline" className="bg-green-50">
                          <DollarSign className="h-3 w-3 mr-1" />
                          Bidding
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-center gap-2 text-sm">
                        <Car className="h-4 w-4 text-muted-foreground" />
                        <span>{job.year} {job.make} {job.model}</span>
                      </div>

                      <div className="flex items-start gap-2 text-sm">
                        <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                        <div>
                          <p className="font-medium">Pickup:</p>
                          <p className="text-muted-foreground">{job.pickup_location}</p>
                        </div>
                      </div>

                      {job.destination && (
                        <div className="flex items-start gap-2 text-sm">
                          <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                          <div>
                            <p className="font-medium">Destination:</p>
                            <p className="text-muted-foreground">{job.destination}</p>
                          </div>
                        </div>
                      )}

                      <div className="pt-2">
                        <BidDialog 
                          jobId={job.id}
                          jobDetails={{
                            customer_name: job.customer_name,
                            service_type: job.service_type,
                            pickup_location: job.pickup_location,
                            destination: job.destination || undefined
                          }}
                          onBidSubmitted={fetchBiddingJobs}
                        />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
      <InstallPrompt />
    </div>
  );
};

export default Driver;
