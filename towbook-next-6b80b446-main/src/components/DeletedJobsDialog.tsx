import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Trash2, RefreshCw, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface DeletedJob {
  id: string;
  customer_name: string;
  phone: string;
  year: string;
  make: string;
  model: string;
  color: string;
  pickup_location: string;
  deleted_at: string;
  created_at: string;
  status: string;
}

export const DeletedJobsDialog = () => {
  const [open, setOpen] = useState(false);
  const [deletedJobs, setDeletedJobs] = useState<DeletedJob[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const { toast } = useToast();

  const fetchDeletedJobs = async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false });

      if (error) throw error;
      setDeletedJobs(data || []);
    } catch (error: any) {
      toast({
        title: 'Failed to load deleted jobs',
        description: error?.message || 'Could not fetch deleted jobs.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      fetchDeletedJobs();
    }
  }, [open]);

  const handleRestore = async (jobId: string) => {
    try {
      setRestoring(jobId);
      const { error } = await supabase
        .from('jobs')
        .update({ deleted_at: null })
        .eq('id', jobId);

      if (error) throw error;

      toast({
        title: 'Job restored',
        description: `Job has been restored successfully.`,
      });
      fetchDeletedJobs();
    } catch (error: any) {
      toast({
        title: 'Restore failed',
        description: error?.message || 'Could not restore job.',
        variant: 'destructive',
      });
    } finally {
      setRestoring(null);
    }
  };

  const getDaysUntilDeletion = (deletedAt: string) => {
    const deleted = new Date(deletedAt);
    const now = new Date();
    const diffMs = now.getTime() - deleted.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return Math.max(0, 30 - diffDays);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Trash2 className="h-4 w-4 mr-2" />
          Deleted Jobs ({deletedJobs.length})
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>Deleted Jobs (30-Day Recovery)</DialogTitle>
        </DialogHeader>
        
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : deletedJobs.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No deleted jobs found.
          </div>
        ) : (
          <ScrollArea className="h-[500px] pr-4">
            <div className="space-y-4">
              {deletedJobs.map((job) => {
                const daysLeft = getDaysUntilDeletion(job.deleted_at);
                return (
                  <div
                    key={job.id}
                    className="border rounded-lg p-4 hover:border-primary/50 transition-colors"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold">#{job.id.slice(0, 8)}</h3>
                          <Badge variant="outline" className="text-xs">
                            {daysLeft} days left
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {job.year} {job.make} {job.model} ({job.color})
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => handleRestore(job.id)}
                        disabled={restoring === job.id}
                      >
                        {restoring === job.id ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                          <RefreshCw className="h-4 w-4 mr-2" />
                        )}
                        Restore
                      </Button>
                    </div>
                    
                    <div className="space-y-1 text-sm">
                      <p><span className="font-medium">Customer:</span> {job.customer_name}</p>
                      <p><span className="font-medium">Phone:</span> {job.phone}</p>
                      <p><span className="font-medium">Location:</span> {job.pickup_location}</p>
                      <p className="text-xs text-muted-foreground mt-2">
                        Created: {new Date(job.created_at).toLocaleString()} • 
                        Deleted: {new Date(job.deleted_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
};
