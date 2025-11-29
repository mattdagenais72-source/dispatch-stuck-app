import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MapPin, Phone, Car, Clock, Timer, Hourglass, Play, Pause, RotateCcw, MessageSquare, Edit, TruckIcon, Trash2, CheckCircle2, RefreshCw, Navigation, Wrench } from "lucide-react";
import { useState, useEffect } from "react";
import { playJobAlert, playCashRegisterSound } from "@/utils/audioAlert";
import { JobDetailsDialog } from "./JobDetailsDialog";
import { ChatDialog } from "./ChatDialog";
import { EditJobDialog } from "./EditJobDialog";
import { AssignDriverDialog } from "./AssignDriverDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface JobCardProps {
  id: string;
  status: "waiting" | "dispatched" | "enroute" | "on-site" | "dropped_off" | "completed" | "canceled" | "disputed" | "awaiting_payment" | "appointment";
  customer: string;
  vehicle: string;
  location: string;
  time: string;
  phone: string;
  driver?: string;
  createdAt: string;
  fullJobData: any;
  onJobUpdated?: () => void;
  hasUnreadMessages?: boolean;
  onChatOpen?: () => void;
  isSelected?: boolean;
  onSelect?: (id: string, selected: boolean) => void;
}

const statusConfig = {
  waiting: { label: "Waiting", className: "bg-warning text-warning-foreground" },
  dispatched: { label: "Dispatched", className: "bg-blue-500 text-white" },
  enroute: { label: "En Route", className: "bg-primary text-primary-foreground" },
  "on-site": { label: "On-Site", className: "bg-cyan-500 text-white" },
  dropped_off: { label: "Dropped Off", className: "bg-purple-500 text-white" },
  completed: { label: "Completed", className: "bg-success text-success-foreground" },
  canceled: { label: "Canceled", className: "bg-destructive text-destructive-foreground" },
  disputed: { label: "Disputed", className: "bg-orange-500 text-white" },
  awaiting_payment: { label: "Awaiting Payment", className: "bg-amber-500 text-white" },
  appointment: { label: "Appointment", className: "bg-indigo-500 text-white" },
};

export const JobCard = ({ id, status, customer, vehicle, location, time, phone, driver, createdAt, fullJobData, onJobUpdated, hasUnreadMessages = false, onChatOpen, isSelected = false, onSelect }: JobCardProps) => {
  const { toast } = useToast();
  const statusStyle = statusConfig[status];
  const [ageMinutes, setAgeMinutes] = useState(0);
  const [etaMinutes, setEtaMinutes] = useState("");
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isTimerActive, setIsTimerActive] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [showChatDialog, setShowChatDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showAssignDriver, setShowAssignDriver] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [isPaid, setIsPaid] = useState(fullJobData?.payment_status === 'paid');
  const [creatorEmail, setCreatorEmail] = useState<string | null>(null);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState<JobCardProps['status'] | null>(null);
  const [showStatusConfirmDialog, setShowStatusConfirmDialog] = useState(false);

  const criticalStatuses: JobCardProps['status'][] = ['canceled', 'completed', 'disputed'];

  const handleStatusChange = (newStatus: JobCardProps['status']) => {
    // Show confirmation for critical status changes
    if (criticalStatuses.includes(newStatus)) {
      setPendingStatusChange(newStatus);
      setShowStatusConfirmDialog(true);
    } else {
      handleStatusUpdate(newStatus);
    }
  };

  const confirmStatusChange = () => {
    if (pendingStatusChange) {
      handleStatusUpdate(pendingStatusChange);
    }
    setShowStatusConfirmDialog(false);
    setPendingStatusChange(null);
  };

  const handleStatusUpdate = async (newStatus: JobCardProps['status']) => {
    try {
      setUpdatingStatus(true);
      const { error } = await supabase
        .from('jobs')
        .update({ status: newStatus })
        .eq('id', id);

      if (error) {
        throw error;
      }

      toast({
        title: 'Status updated',
        description: `Job #${id.slice(0, 8)} is now ${statusConfig[newStatus].label}.`,
      });
      onJobUpdated?.();
    } catch (error: any) {
      toast({
        title: 'Update failed',
        description: error?.message || 'Could not update status.',
        variant: 'destructive',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDelete = async () => {
    try {
      const { error } = await supabase
        .from('jobs')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id);

      if (error) {
        throw error;
      }

      toast({
        title: 'Job deleted',
        description: `Job #${id.slice(0, 8)} has been moved to trash. It will be permanently deleted after 30 days.`,
      });
      onJobUpdated?.();
    } catch (error: any) {
      toast({
        title: 'Delete failed',
        description: error?.message || 'Could not delete job.',
        variant: 'destructive',
      });
    }
  };

  const handleCheckPayment = async () => {
    try {
      setCheckingPayment(true);
      const { data, error } = await supabase.functions.invoke('check-payment-status', {
        body: { jobId: id }
      });

      if (error) throw error;

      if (data.paid) {
        setIsPaid(true);
        toast({
          title: 'Payment confirmed',
          description: 'This job has been paid!',
        });
        onJobUpdated?.();
      } else {
        toast({
          title: 'Payment pending',
          description: 'Payment has not been completed yet.',
        });
      }
    } catch (error: any) {
      toast({
        title: 'Check failed',
        description: error?.message || 'Could not check payment status.',
        variant: 'destructive',
      });
    } finally {
      setCheckingPayment(false);
    }
  };

  const handleRequestLocation = async () => {
    try {
      setRequestingLocation(true);
      const appBaseUrl = window.location.origin;
      
      const { error } = await supabase.functions.invoke('request-customer-location', {
        body: { 
          jobId: id, 
          phoneNumber: phone,
          customerName: customer,
          appBaseUrl
        }
      });

      if (error) throw error;

      toast({
        title: 'Location request sent',
        description: `SMS sent to ${customer} to share their location.`,
      });
    } catch (error: any) {
      toast({
        title: 'Request failed',
        description: error?.message || 'Could not send location request.',
        variant: 'destructive',
      });
    } finally {
      setRequestingLocation(false);
    }
  };

  useEffect(() => {
    const calculateAge = () => {
      const created = new Date(createdAt);
      const now = new Date();
      const diffMs = now.getTime() - created.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      setAgeMinutes(diffMins);
    };

    calculateAge();
    const interval = setInterval(calculateAge, 60000); // Update every minute

    return () => clearInterval(interval);
  }, [createdAt]);

  // Fetch creator email from profiles table
  useEffect(() => {
    const fetchCreator = async () => {
      if (!fullJobData?.created_by) {
        // Check if this is from REG TOW PRICE link
        if (fullJobData?.notes?.includes('JOB CREATED BY REG TOW PRICE LINK')) {
          setCreatorEmail('Reg Tow Price');
        } else {
          setCreatorEmail('Form Link');
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('email')
          .eq('id', fullJobData.created_by)
          .maybeSingle();
        
        if (error) throw error;
        setCreatorEmail(data?.email || 'Unknown');
      } catch (error) {
        console.error('Failed to fetch creator:', error);
        setCreatorEmail('Unknown');
      }
    };

    fetchCreator();
  }, [fullJobData?.created_by, fullJobData?.notes]);

  // Listen for payment status changes via realtime
  useEffect(() => {
    const channel = supabase
      .channel(`job-${id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'jobs',
          filter: `id=eq.${id}`,
        },
        (payload) => {
          const newPaymentStatus = payload.new.payment_status;
          if (newPaymentStatus === 'paid' && !isPaid) {
            setIsPaid(true);
            playJobAlert('Payment received! Job has been paid.');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, isPaid]);

  // Automatic payment status polling every 2 minutes
  useEffect(() => {
    const hasPaymentLink = fullJobData?.stripe_checkout_session_id;
    const shouldPoll = hasPaymentLink && !isPaid;

    if (!shouldPoll) return;

    const pollInterval = setInterval(async () => {
      try {
        const { data, error } = await supabase.functions.invoke('check-payment-status', {
          body: { jobId: id }
        });

        if (!error && data.paid) {
          setIsPaid(true);
          playCashRegisterSound(); // Play cash register sound when payment detected
          toast({
            title: '💰 Payment Received!',
            description: `Job #${id.slice(0, 8)} has been paid!`,
          });
          onJobUpdated?.();
        }
      } catch (error) {
        console.error('Auto payment check failed:', error);
      }
    }, 120000); // 2 minutes = 120000ms

    return () => clearInterval(pollInterval);
  }, [id, isPaid, fullJobData?.stripe_checkout_session_id, onJobUpdated, toast]);

  // Initialize timer from database on mount
  useEffect(() => {
    if (!fullJobData) return;

    const { eta_minutes, eta_start_time, eta_is_active } = fullJobData;

    if (eta_is_active && eta_start_time && eta_minutes) {
      const startTime = new Date(eta_start_time).getTime();
      const now = new Date().getTime();
      const elapsedSeconds = Math.floor((now - startTime) / 1000);
      const totalSeconds = eta_minutes * 60;
      const remaining = totalSeconds - elapsedSeconds;

      if (remaining > 0) {
        setEtaMinutes(eta_minutes.toString());
        setRemainingSeconds(remaining);
        setIsTimerActive(true);
        setIsExpired(false);
      } else {
        // Timer has expired
        setEtaMinutes(eta_minutes.toString());
        setRemainingSeconds(0);
        setIsTimerActive(false);
        setIsExpired(true);
      }
    } else if (eta_minutes && eta_start_time && !eta_is_active) {
      // Timer was paused - calculate remaining time
      const startTime = new Date(eta_start_time).getTime();
      const now = new Date().getTime();
      const elapsedSeconds = Math.floor((now - startTime) / 1000);
      const totalSeconds = eta_minutes * 60;
      const remaining = Math.max(0, totalSeconds - elapsedSeconds);
      
      setEtaMinutes(eta_minutes.toString());
      setRemainingSeconds(remaining);
      setIsTimerActive(false);
      setIsExpired(remaining === 0);
    }
  }, [fullJobData?.id]); // Only run when job changes

  useEffect(() => {
    if (!isTimerActive || remainingSeconds <= 0) return;

    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setIsTimerActive(false);
          setIsExpired(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isTimerActive, remainingSeconds]);

  const handleStartTimer = async () => {
    // If resuming an existing timer
    if (remainingSeconds > 0 && !isTimerActive) {
      setIsTimerActive(true);
      setIsExpired(false);
      
      // Update database to mark as active
      try {
        const { error } = await supabase
          .from('jobs')
          .update({
            eta_is_active: true,
            eta_start_time: new Date().toISOString(),
            eta_minutes: Math.ceil(remainingSeconds / 60)
          })
          .eq('id', id);
        
        if (error) throw error;
      } catch (error) {
        console.error('Failed to resume ETA timer:', error);
      }
      return;
    }
    
    // Starting a new timer
    const minutes = parseInt(etaMinutes);
    if (minutes > 0) {
      setRemainingSeconds(minutes * 60);
      setIsTimerActive(true);
      setIsExpired(false);
      
      // Persist timer state to database
      try {
        const { error } = await supabase
          .from('jobs')
          .update({
            eta_minutes: minutes,
            eta_start_time: new Date().toISOString(),
            eta_is_active: true
          })
          .eq('id', id);
        
        if (error) throw error;
      } catch (error) {
        console.error('Failed to save ETA timer:', error);
      }
    }
  };

  const handlePauseTimer = async () => {
    setIsTimerActive(false);
    
    // Save remaining time by updating eta_minutes and eta_start_time
    // This way when resumed, it continues from the paused point
    const remainingMinutes = Math.ceil(remainingSeconds / 60);
    
    try {
      await supabase
        .from('jobs')
        .update({ 
          eta_is_active: false,
          eta_minutes: remainingMinutes,
          eta_start_time: new Date().toISOString() // Reset start time to now for accurate resume
        })
        .eq('id', id);
    } catch (error) {
      console.error('Failed to pause ETA timer:', error);
    }
  };

  const handleResetTimer = async () => {
    setIsTimerActive(false);
    setRemainingSeconds(0);
    setIsExpired(false);
    setEtaMinutes("");
    
    // Clear database timer
    try {
      await supabase
        .from('jobs')
        .update({
          eta_minutes: null,
          eta_start_time: null,
          eta_is_active: false
        })
        .eq('id', id);
    } catch (error) {
      console.error('Failed to reset ETA timer:', error);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatAge = (minutes: number) => {
    if (minutes < 60) {
      return `${minutes}m`;
    }
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  return (
    <div className={`bg-card rounded-lg p-5 border transition-all relative ${
      isPaid 
        ? 'border-green-500 border-2 bg-green-50 dark:bg-green-950/20' 
        : isExpired 
          ? 'animate-pulse border-destructive border-2' 
          : isSelected
            ? 'border-primary border-2 bg-primary/5'
            : 'border-border hover:border-primary/50'
    }`}>
      {onSelect && (
        <div className="absolute top-3 right-3 z-10">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={(e) => onSelect(id, e.target.checked)}
            className="w-5 h-5 rounded border-2 border-primary cursor-pointer"
          />
        </div>
      )}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${isPaid ? 'bg-green-100 dark:bg-green-900/30' : 'bg-primary/10'}`}>
            {isPaid ? (
              <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400" />
            ) : (
              <Car className="h-5 w-5 text-primary" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-foreground text-lg">#{id}</h3>
              {isPaid && (
                <Badge className="bg-green-600 text-white">PAID</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">{vehicle}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Badge className={statusStyle.className}>{statusStyle.label}</Badge>
          <Select value={status} onValueChange={(v) => handleStatusChange(v as JobCardProps['status'])} disabled={updatingStatus}>
            <SelectTrigger className="h-7 px-2 text-xs w-[140px]">
              <SelectValue placeholder="Update status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="waiting">Waiting</SelectItem>
              <SelectItem value="dispatched">Dispatched</SelectItem>
              <SelectItem value="enroute">En Route</SelectItem>
              <SelectItem value="on-site">On-Site</SelectItem>
              <SelectItem value="dropped_off">Dropped Off</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="canceled">Canceled</SelectItem>
              <SelectItem value="disputed">Disputed</SelectItem>
              <SelectItem value="awaiting_payment">Awaiting Payment</SelectItem>
              <SelectItem value="appointment">Appointment</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1 text-xs text-muted-foreground bg-secondary/50 px-2 py-1 rounded">
            <Timer className="h-3 w-3" />
            <span>{formatAge(ageMinutes)}</span>
          </div>
        </div>
      </div>

      <div className="space-y-2 mb-4">
        {fullJobData?.service_type && (
          <div className="flex items-center gap-2 text-sm font-medium">
            <Wrench className="h-4 w-4 text-primary" />
            <span className="capitalize text-foreground">
              {fullJobData.service_type.replace(/_/g, ' ')}
            </span>
          </div>
        )}
        {fullJobData?.price && (
          <div className="flex items-center gap-2 text-lg font-bold text-primary">
            <span>${parseFloat(fullJobData.price).toFixed(2)}</span>
          </div>
        )}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <MapPin className="h-4 w-4 text-primary" />
          <span>{location}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Phone className="h-4 w-4 text-primary" />
          <span>{customer} • {phone}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Clock className="h-4 w-4 text-primary" />
          <span>{time}</span>
        </div>
      </div>

      {driver && (
        <div className="mb-4 p-3 bg-secondary/50 rounded-lg">
          <p className="text-sm text-muted-foreground">Assigned to</p>
          <p className="font-medium text-foreground">{driver}</p>
        </div>
      )}

      <div className={`mb-4 p-3 rounded-lg border ${
        isExpired ? 'bg-destructive/10 border-destructive' : 'bg-secondary/30 border-border'
      }`}>
        <div className="flex items-center gap-2 mb-2">
          <Hourglass className={`h-4 w-4 ${isExpired ? 'text-destructive' : 'text-primary'}`} />
          <p className="text-sm font-medium text-foreground">ETA Timer</p>
        </div>
        
        {!isTimerActive && remainingSeconds === 0 ? (
          <div className="flex gap-2">
            <Input
              type="number"
              placeholder="Minutes"
              value={etaMinutes}
              onChange={(e) => setEtaMinutes(e.target.value)}
              className="flex-1 h-8 text-sm"
              min="1"
            />
            <Button 
              onClick={handleStartTimer} 
              size="sm" 
              disabled={!etaMinutes || parseInt(etaMinutes) <= 0}
              className="h-8"
            >
              <Play className="h-3 w-3 mr-1" />
              Start
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div className={`text-2xl font-bold ${isExpired ? 'text-destructive' : 'text-foreground'}`}>
              {isExpired ? 'EXPIRED!' : formatTime(remainingSeconds)}
            </div>
            <div className="flex gap-1">
              {isTimerActive && (
                <Button onClick={handlePauseTimer} size="sm" variant="outline" className="h-8 w-8 p-0">
                  <Pause className="h-3 w-3" />
                </Button>
              )}
              <Button onClick={handleResetTimer} size="sm" variant="outline" className="h-8 w-8 p-0">
                <RotateCcw className="h-3 w-3" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2 flex-wrap">
        <Button 
          variant="default" 
          size="sm" 
          className="flex-1"
          onClick={() => setShowDetailsDialog(true)}
        >
          View Details
        </Button>
        <Button 
          variant="outline" 
          size="sm" 
          className="flex-1"
          onClick={() => setShowEditDialog(true)}
        >
          <Edit className="h-4 w-4 mr-2" />
          Edit
        </Button>
        <Button 
          variant="outline" 
          size="sm" 
          className={`flex-1 relative ${hasUnreadMessages ? 'animate-pulse' : ''}`}
          onClick={() => {
            setShowChatDialog(true);
            onChatOpen?.();
          }}
        >
          <MessageSquare className="h-4 w-4 mr-2" />
          Chat
          {hasUnreadMessages && (
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-card" />
          )}
        </Button>
        <Button 
          variant="outline" 
          size="sm" 
          className="flex-1"
          onClick={handleRequestLocation}
          disabled={requestingLocation}
        >
          <Navigation className={`h-4 w-4 mr-2 ${requestingLocation ? 'animate-pulse' : ''}`} />
          Request Location
        </Button>
        {status === "waiting" && (
          <Button 
            variant="outline" 
            size="sm" 
            className="flex-1"
            onClick={() => setShowAssignDriver(true)}
          >
            <TruckIcon className="h-4 w-4 mr-2" />
            Assign Driver
          </Button>
        )}
        {fullJobData?.stripe_checkout_session_id && !isPaid && (
          <Button 
            variant="outline" 
            size="sm" 
            className="flex-1"
            onClick={handleCheckPayment}
            disabled={checkingPayment}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${checkingPayment ? 'animate-spin' : ''}`} />
            Check Payment
          </Button>
        )}
        <Button 
          variant="destructive" 
          size="sm" 
          onClick={() => setShowDeleteDialog(true)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {creatorEmail && (
        <div className="mt-4 pt-3 border-t border-border">
          <p className="text-xs text-muted-foreground text-center uppercase tracking-wider">
            Job created by {creatorEmail}
          </p>
        </div>
      )}

      <JobDetailsDialog
        open={showDetailsDialog}
        onOpenChange={setShowDetailsDialog}
        job={fullJobData}
        onJobUpdated={onJobUpdated}
      />
      
      <EditJobDialog
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
        job={fullJobData}
        onJobUpdated={() => onJobUpdated?.()}
      />
      
      <ChatDialog
        open={showChatDialog}
        onOpenChange={setShowChatDialog}
        jobId={id}
        customerName={customer}
        phoneNumber={phone}
      />

      <AssignDriverDialog
        open={showAssignDriver}
        onOpenChange={setShowAssignDriver}
        jobId={id}
        currentDriverId={fullJobData?.assigned_driver_id}
        onAssigned={() => onJobUpdated?.()}
      />

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete job #{id.slice(0, 8)}. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showStatusConfirmDialog} onOpenChange={setShowStatusConfirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Status Change</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to change this job's status to {pendingStatusChange && statusConfig[pendingStatusChange].label}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingStatusChange(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmStatusChange}>
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
