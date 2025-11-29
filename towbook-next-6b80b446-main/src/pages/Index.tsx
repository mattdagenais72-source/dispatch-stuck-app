import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { StatsCard } from "@/components/StatsCard";
import { JobCard } from "@/components/JobCard";
import { CreateJobDialog } from "@/components/CreateJobDialog";
import { ReportsDialog } from "@/components/ReportsDialog";
import { DeletedJobsDialog } from "@/components/DeletedJobsDialog";
import { InstallPrompt } from "@/components/InstallPrompt";
import UnifiedMap from "@/components/UnifiedMap";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Clock, CheckCircle2, TruckIcon, XCircle, Map, Search, AlertTriangle, DollarSign, Calendar, Radio, Users, Volume2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Tables } from "@/integrations/supabase/types";
import { playJobAlert, enableAudio, isAudioEnabledState } from "@/utils/audioAlert";
import { useToast } from "@/hooks/use-toast";
import type { User } from "@supabase/supabase-js";
import { deleteBulkJobs } from "@/utils/deleteBulkJobs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
const mockJobs = [{
  id: "3776",
  status: "dispatched" as const,
  customer: "Lisa Brown",
  vehicle: "2019 Acura TL (Black)",
  location: "1234 6th St, Maryville, MI 48040, USA",
  time: "10/03/2019 - 12:00 PM",
  phone: "(555) 123-4567",
  driver: "Unit #3 - Lisa Brown",
  createdAt: new Date(Date.now() - 45 * 60000).toISOString() // 45 minutes ago
}, {
  id: "3775",
  status: "enroute" as const,
  customer: "W. Smith",
  vehicle: "2017 Chevrolet Corvette (Red)",
  location: "123 Lancy Place, Saint Clair, MI 48079",
  time: "10/03/2019 - 4:28 PM",
  phone: "(555) 234-5678",
  driver: "Unit #2 - W. Smith",
  createdAt: new Date(Date.now() - 120 * 60000).toISOString() // 2 hours ago
}, {
  id: "3774",
  status: "waiting" as const,
  customer: "John Davis",
  vehicle: "2018 GMC Yukon (Black)",
  location: "4394 Poloock St, Port Huron, MI 48060, USA",
  time: "10/03/2019 - 6:13 PM",
  phone: "(555) 345-6789",
  createdAt: new Date(Date.now() - 15 * 60000).toISOString() // 15 minutes ago
}, {
  id: "3773",
  status: "completed" as const,
  customer: "Sarah Wilson",
  vehicle: "2020 Ford F-150 (White)",
  location: "789 Pine St, Detroit, MI 48201, USA",
  time: "10/03/2019 - 8:45 AM",
  phone: "(555) 456-7890",
  driver: "Unit #1 - Mike Johnson",
  createdAt: new Date(Date.now() - 240 * 60000).toISOString() // 4 hours ago
}];
const Index = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState("active");
  const [showMap, setShowMap] = useState(false);
  const [jobs, setJobs] = useState<Tables<'jobs'>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [unreadMessageJobs, setUnreadMessageJobs] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [audioEnabled, setAudioEnabled] = useState(isAudioEnabledState());
  const [selectedJobs, setSelectedJobs] = useState<Set<string>>(new Set());
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false);
  const {
    toast
  } = useToast();
  const handleEnableAudio = async () => {
    const enabled = await enableAudio();
    if (enabled) {
      setAudioEnabled(true);
      toast({
        title: "Audio Alerts Enabled",
        description: "You will now hear alerts for new jobs"
      });
    }
  };

  // Register service worker for PWA
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/service-worker.js').then(registration => {
        console.log('Service Worker registered:', registration);
      }).catch(error => {
        console.log('Service Worker registration failed:', error);
      });
    }
  }, []);

  // Check authentication
  useEffect(() => {
    supabase.auth.getSession().then(({
      data: {
        session
      }
    }) => {
      if (!session) {
        navigate("/auth");
      } else {
        setUser(session.user);
      }
    });
    const {
      data: {
        subscription
      }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth");
      } else {
        setUser(session.user);
      }
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  // Auto-check payment status for awaiting_payment jobs
  useEffect(() => {
    const checkPaymentStatus = async () => {
      const awaitingJobs = jobs.filter(job => job.status === "awaiting_payment");
      for (const job of awaitingJobs) {
        try {
          const {
            data,
            error
          } = await supabase.functions.invoke('check-payment-status', {
            body: {
              jobId: job.id
            }
          });
          if (error) {
            console.error(`Error checking payment for job ${job.id}:`, error);
          } else if (data?.paymentStatus === 'paid') {
            console.log(`Payment confirmed for job ${job.id}`);
            // Job will be updated via realtime subscription
          }
        } catch (err) {
          console.error(`Failed to check payment for job ${job.id}:`, err);
        }
      }
    };

    // Check immediately on mount if there are awaiting payment jobs
    if (jobs.some(job => job.status === "awaiting_payment")) {
      checkPaymentStatus();
    }

    // Set up interval to check every 30 seconds
    const interval = setInterval(checkPaymentStatus, 30000);
    return () => clearInterval(interval);
  }, [jobs]);
  useEffect(() => {
    fetchJobs();

    // Set up realtime subscription for new jobs and updates
    const channel = supabase.channel('jobs-changes').on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'jobs'
    }, async payload => {
      console.log('New job created:', payload);
      const newJob = payload.new as Tables<'jobs'>;

      // Fetch driver info if job has assigned driver
      let jobWithDriver = newJob;
      if (newJob.assigned_driver_id) {
        const {
          data: driver
        } = await supabase.from('profiles').select('name, email').eq('id', newJob.assigned_driver_id).maybeSingle();
        jobWithDriver = {
          ...newJob,
          driver
        } as any;
      }

      // Add the new job to the list
      setJobs(prevJobs => [jobWithDriver, ...prevJobs]);

      // Play audio alert
      playJobAlert("Roadside Service Request");

      // Show toast notification
      toast({
        title: "New Service Request",
        description: `${newJob.customer_name || 'New customer'} - ${newJob.pickup_location}`,
        duration: 5000
      });
    }).on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'jobs'
    }, async payload => {
      console.log('Job updated:', payload);
      const updatedJob = payload.new as Tables<'jobs'>;

      // If job is soft-deleted, remove it from the list
      if (updatedJob.deleted_at) {
        setJobs(prevJobs => prevJobs.filter(job => job.id !== updatedJob.id));
        return;
      }

      // Fetch driver info if job has assigned driver
      let jobWithDriver = updatedJob;
      if (updatedJob.assigned_driver_id) {
        const {
          data: driver
        } = await supabase.from('profiles').select('name, email').eq('id', updatedJob.assigned_driver_id).maybeSingle();
        jobWithDriver = {
          ...updatedJob,
          driver
        } as any;
      }

      // Update the job in the list
      setJobs(prevJobs => prevJobs.map(job => job.id === updatedJob.id ? jobWithDriver : job));
    }).on('postgres_changes', {
      event: 'DELETE',
      schema: 'public',
      table: 'jobs'
    }, payload => {
      console.warn('Job deleted:', payload);
      const deletedJob = payload.old as Tables<'jobs'>;
      setJobs(prevJobs => prevJobs.filter(job => job.id !== deletedJob.id));
      toast({
        title: "Job deleted",
        description: `${deletedJob?.customer_name || 'A job'} was removed`
      });
    }).on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'messages'
    }, payload => {
      console.log('New message received:', payload);
      const newMessage = payload.new as any;
      // Only mark as unread if it's an inbound message
      if (newMessage.direction === 'inbound' && newMessage.job_id) {
        setUnreadMessageJobs(prev => new Set(prev).add(newMessage.job_id));
      }
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [toast]);
  const fetchJobs = async () => {
    try {
      const {
        data,
        error
      } = await supabase.from('jobs').select('*').is('deleted_at', null).order('created_at', {
        ascending: false
      });
      if (error) throw error;

      // Fetch driver info for jobs that have assigned drivers
      if (data && data.length > 0) {
        const jobsWithDrivers = await Promise.all(data.map(async job => {
          if (job.assigned_driver_id) {
            const {
              data: driver
            } = await supabase.from('profiles').select('name, email').eq('id', job.assigned_driver_id).maybeSingle();
            return {
              ...job,
              driver
            };
          }
          return job;
        }));
        setJobs(jobsWithDrivers);
      } else {
        setJobs(data || []);
      }
    } catch (error) {
      console.error('Error fetching jobs:', error);
    } finally {
      setIsLoading(false);
    }
  };
  const handleChatOpen = (jobId: string) => {
    setUnreadMessageJobs(prev => {
      const newSet = new Set(prev);
      newSet.delete(jobId);
      return newSet;
    });
  };
  const handleJobSelect = (jobId: string, selected: boolean) => {
    setSelectedJobs(prev => {
      const newSet = new Set(prev);
      if (selected) {
        newSet.add(jobId);
      } else {
        newSet.delete(jobId);
      }
      return newSet;
    });
  };
  const handleBulkDelete = async () => {
    const result = await deleteBulkJobs(Array.from(selectedJobs));
    if (result.success) {
      toast({
        title: "Jobs deleted",
        description: `${result.deletedCount} job(s) moved to trash.`
      });
      setSelectedJobs(new Set());
      fetchJobs();
    } else {
      toast({
        title: "Delete failed",
        description: "Could not delete selected jobs.",
        variant: "destructive"
      });
    }
    setShowBulkDeleteDialog(false);
  };

  // Filter jobs based on search query
  const filterJobs = (jobsList: Tables<'jobs'>[]) => {
    if (!searchQuery.trim()) return jobsList;
    const query = searchQuery.toLowerCase();
    return jobsList.filter(job => job.customer_name?.toLowerCase().includes(query) || job.phone?.toLowerCase().includes(query) || job.email?.toLowerCase().includes(query) || `${job.year} ${job.make} ${job.model}`.toLowerCase().includes(query) || job.color?.toLowerCase().includes(query) || job.pickup_location?.toLowerCase().includes(query) || job.destination?.toLowerCase().includes(query));
  };
  const waitingJobs = filterJobs(jobs.filter(job => job.status === "waiting"));
  const activeJobs = filterJobs(jobs.filter(job => job.status === "dispatched" || job.status === "enroute" || job.status === "on-site" || job.status === "dropped_off"));
  const completedJobs = filterJobs(jobs.filter(job => job.status === "completed"));
  const canceledJobs = filterJobs(jobs.filter(job => job.status === "canceled"));
  const disputedJobs = filterJobs(jobs.filter(job => job.status === "disputed"));
  const awaitingPaymentJobs = filterJobs(jobs.filter(job => job.status === "awaiting_payment"));
  const appointmentJobs = filterJobs(jobs.filter(job => job.status === "appointment"));
  return <div className="min-h-screen bg-background">
      <Header />
      
      <main className="px-6 py-8 max-w-7xl mx-auto text-primary bg-secondary">
        <div className="space-y-6 mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-3xl font-bold text-foreground mb-2">Dispatch Dashboard</h2>
              <p className="text-muted-foreground">Manage your towing operations in real-time</p>
            </div>
            <div className="flex gap-2">
              {selectedJobs.size > 0 && <Button variant="destructive" onClick={() => setShowBulkDeleteDialog(true)} className="flex items-center gap-2">
                  <Trash2 className="h-4 w-4" />
                  Delete Selected ({selectedJobs.size})
                </Button>}
              {!audioEnabled && <Button variant="outline" onClick={handleEnableAudio} className="flex items-center gap-2 animate-pulse border-orange-500 text-orange-500 hover:bg-orange-500 hover:text-white">
                  <Volume2 className="h-4 w-4" />
                  Enable Audio Alerts
                </Button>}
              <ReportsDialog />
              <DeletedJobsDialog />
              <Button variant={showMap ? "default" : "outline"} onClick={() => setShowMap(!showMap)} className="flex items-center gap-2">
                <Map className="h-4 w-4" />
                {showMap ? "Hide Map" : "Show Map"}
              </Button>
              <CreateJobDialog />
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input type="text" placeholder="Search jobs by customer, phone, vehicle, location..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10" />
          </div>
        </div>

        {showMap && <div className="mb-8">
            <UnifiedMap jobs={jobs} activeTab={activeTab} />
          </div>}


        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-6 mb-8">
          <StatsCard title="Waiting" value={waitingJobs.length} icon={Clock} trend="+2 today" onClick={() => setActiveTab("waiting")} isActive={activeTab === "waiting"} />
          <StatsCard title="Awaiting Payment" value={awaitingPaymentJobs.length} icon={DollarSign} onClick={() => setActiveTab("awaiting_payment")} isActive={activeTab === "awaiting_payment"} />
          <StatsCard title="Active" value={activeJobs.length} icon={TruckIcon} onClick={() => setActiveTab("active")} isActive={activeTab === "active"} />
          <StatsCard title="Completed" value={completedJobs.length} icon={CheckCircle2} trend="+12 today" onClick={() => setActiveTab("completed")} isActive={activeTab === "completed"} />
          <StatsCard title="Canceled" value={canceledJobs.length} icon={XCircle} onClick={() => setActiveTab("canceled")} isActive={activeTab === "canceled"} />
          <StatsCard title="Disputed" value={disputedJobs.length} icon={AlertTriangle} onClick={() => setActiveTab("disputed")} isActive={activeTab === "disputed"} />
          <StatsCard title="Appointment" value={appointmentJobs.length} icon={Calendar} onClick={() => setActiveTab("appointment")} isActive={activeTab === "appointment"} />
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-card border border-border">
            <TabsTrigger value="waiting" className="data-[state=active]:bg-warning data-[state=active]:text-warning-foreground">
              Waiting ({waitingJobs.length})
            </TabsTrigger>
            <TabsTrigger value="awaiting_payment" className="data-[state=active]:bg-amber-500 data-[state=active]:text-white">
              Awaiting Payment ({awaitingPaymentJobs.length})
            </TabsTrigger>
            <TabsTrigger value="active" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              Active ({activeJobs.length})
            </TabsTrigger>
            <TabsTrigger value="completed" className="data-[state=active]:bg-success data-[state=active]:text-success-foreground">
              Completed ({completedJobs.length})
            </TabsTrigger>
            <TabsTrigger value="canceled" className="data-[state=active]:bg-destructive data-[state=active]:text-destructive-foreground">
              Canceled ({canceledJobs.length})
            </TabsTrigger>
            <TabsTrigger value="disputed" className="data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              Disputed ({disputedJobs.length})
            </TabsTrigger>
            <TabsTrigger value="appointment" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
              Appointment ({appointmentJobs.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="waiting" className="space-y-4">
            {isLoading ? <div className="text-center py-12">Loading...</div> : waitingJobs.length > 0 ? <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {waitingJobs.map(job => <JobCard key={job.id} id={job.id} status={job.status as "waiting" | "dispatched" | "enroute" | "on-site" | "dropped_off" | "completed" | "canceled" | "disputed" | "awaiting_payment" | "appointment"} customer={job.customer_name} vehicle={`${job.year} ${job.make} ${job.model} (${job.color})`} location={job.pickup_location} time={new Date(job.created_at).toLocaleString()} phone={job.phone} driver={(job as any).driver?.name || (job as any).driver?.email} createdAt={job.created_at} fullJobData={job} onJobUpdated={fetchJobs} hasUnreadMessages={unreadMessageJobs.has(job.id)} onChatOpen={() => handleChatOpen(job.id)} isSelected={selectedJobs.has(job.id)} onSelect={handleJobSelect} />)}
              </div> : <div className="text-center py-12 bg-card rounded-lg border border-border">
                <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">No waiting jobs</p>
              </div>}
          </TabsContent>

          <TabsContent value="appointment" className="space-y-4">
            {isLoading ? <div className="text-center py-12">Loading...</div> : appointmentJobs.length > 0 ? <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {appointmentJobs.map(job => <JobCard key={job.id} id={job.id} status={job.status as "waiting" | "dispatched" | "enroute" | "on-site" | "dropped_off" | "completed" | "canceled" | "disputed" | "awaiting_payment" | "appointment"} customer={job.customer_name} vehicle={`${job.year} ${job.make} ${job.model} (${job.color})`} location={job.pickup_location} time={new Date(job.created_at).toLocaleString()} phone={job.phone} driver={(job as any).driver?.name || (job as any).driver?.email} createdAt={job.created_at} fullJobData={job} onJobUpdated={fetchJobs} hasUnreadMessages={unreadMessageJobs.has(job.id)} onChatOpen={() => handleChatOpen(job.id)} isSelected={selectedJobs.has(job.id)} onSelect={handleJobSelect} />)}
              </div> : <div className="text-center py-12 bg-card rounded-lg border border-border">
                <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">No appointment jobs</p>
              </div>}
          </TabsContent>

          <TabsContent value="awaiting_payment" className="space-y-4">
            {isLoading ? <div className="text-center py-12">Loading...</div> : awaitingPaymentJobs.length > 0 ? <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {awaitingPaymentJobs.map(job => <JobCard key={job.id} id={job.id} status={job.status as "waiting" | "dispatched" | "enroute" | "on-site" | "dropped_off" | "completed" | "canceled" | "disputed" | "awaiting_payment" | "appointment"} customer={job.customer_name} vehicle={`${job.year} ${job.make} ${job.model} (${job.color})`} location={job.pickup_location} time={new Date(job.created_at).toLocaleString()} phone={job.phone} driver={(job as any).driver?.name || (job as any).driver?.email} createdAt={job.created_at} fullJobData={job} onJobUpdated={fetchJobs} hasUnreadMessages={unreadMessageJobs.has(job.id)} onChatOpen={() => handleChatOpen(job.id)} isSelected={selectedJobs.has(job.id)} onSelect={handleJobSelect} />)}
              </div> : <div className="text-center py-12 bg-card rounded-lg border border-border">
                <DollarSign className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">No jobs awaiting payment</p>
              </div>}
          </TabsContent>

          <TabsContent value="active" className="space-y-4">
            {isLoading ? <div className="text-center py-12">Loading...</div> : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeJobs.map(job => <JobCard key={job.id} id={job.id} status={job.status as "waiting" | "dispatched" | "enroute" | "on-site" | "dropped_off" | "completed" | "canceled" | "disputed" | "awaiting_payment" | "appointment"} customer={job.customer_name} vehicle={`${job.year} ${job.make} ${job.model} (${job.color})`} location={job.pickup_location} time={new Date(job.created_at).toLocaleString()} phone={job.phone} driver={(job as any).driver?.name || (job as any).driver?.email} createdAt={job.created_at} fullJobData={job} onJobUpdated={fetchJobs} hasUnreadMessages={unreadMessageJobs.has(job.id)} onChatOpen={() => handleChatOpen(job.id)} isSelected={selectedJobs.has(job.id)} onSelect={handleJobSelect} />)}
              </div>}
          </TabsContent>

          <TabsContent value="completed" className="space-y-4">
            {isLoading ? <div className="text-center py-12">Loading...</div> : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {completedJobs.map(job => <JobCard key={job.id} id={job.id} status={job.status as "waiting" | "dispatched" | "enroute" | "on-site" | "dropped_off" | "completed" | "canceled" | "disputed" | "awaiting_payment" | "appointment"} customer={job.customer_name} vehicle={`${job.year} ${job.make} ${job.model} (${job.color})`} location={job.pickup_location} time={new Date(job.created_at).toLocaleString()} phone={job.phone} driver={(job as any).driver?.name || (job as any).driver?.email} createdAt={job.created_at} fullJobData={job} onJobUpdated={fetchJobs} hasUnreadMessages={unreadMessageJobs.has(job.id)} onChatOpen={() => handleChatOpen(job.id)} isSelected={selectedJobs.has(job.id)} onSelect={handleJobSelect} />)}
              </div>}
          </TabsContent>

          <TabsContent value="canceled" className="space-y-4">
            {isLoading ? <div className="text-center py-12">Loading...</div> : canceledJobs.length > 0 ? <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {canceledJobs.map(job => <JobCard key={job.id} id={job.id} status={job.status as "waiting" | "dispatched" | "enroute" | "on-site" | "dropped_off" | "completed" | "canceled" | "disputed" | "awaiting_payment" | "appointment"} customer={job.customer_name} vehicle={`${job.year} ${job.make} ${job.model} (${job.color})`} location={job.pickup_location} time={new Date(job.created_at).toLocaleString()} phone={job.phone} driver={(job as any).driver?.name || (job as any).driver?.email} createdAt={job.created_at} fullJobData={job} onJobUpdated={fetchJobs} hasUnreadMessages={unreadMessageJobs.has(job.id)} onChatOpen={() => handleChatOpen(job.id)} isSelected={selectedJobs.has(job.id)} onSelect={handleJobSelect} />)}
              </div> : <div className="text-center py-12 bg-card rounded-lg border border-border">
                <XCircle className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">No canceled jobs</p>
              </div>}
          </TabsContent>

          <TabsContent value="disputed" className="space-y-4">
            {isLoading ? <div className="text-center py-12">Loading...</div> : disputedJobs.length > 0 ? <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {disputedJobs.map(job => <JobCard key={job.id} id={job.id} status={job.status as "waiting" | "dispatched" | "enroute" | "on-site" | "dropped_off" | "completed" | "canceled" | "disputed" | "awaiting_payment" | "appointment"} customer={job.customer_name} vehicle={`${job.year} ${job.make} ${job.model} (${job.color})`} location={job.pickup_location} time={new Date(job.created_at).toLocaleString()} phone={job.phone} driver={(job as any).driver?.name || (job as any).driver?.email} createdAt={job.created_at} fullJobData={job} onJobUpdated={fetchJobs} hasUnreadMessages={unreadMessageJobs.has(job.id)} onChatOpen={() => handleChatOpen(job.id)} isSelected={selectedJobs.has(job.id)} onSelect={handleJobSelect} />)}
              </div> : <div className="text-center py-12 bg-card rounded-lg border border-border">
                <AlertTriangle className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">No disputed jobs</p>
              </div>}
          </TabsContent>
        </Tabs>
      </main>
      <InstallPrompt />

      {/* Bulk Delete Confirmation Dialog */}
      <AlertDialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedJobs.size} job(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This will move the selected jobs to trash. They can be restored within 30 days.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>;
};
export default Index;