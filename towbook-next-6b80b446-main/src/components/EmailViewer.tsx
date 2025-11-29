import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Reply, Link as LinkIcon } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Email {
  id: string;
  from_address: string;
  to_address: string;
  subject: string;
  html_body: string;
  text_body: string;
  direction: string;
  status: string;
  job_id: string | null;
  created_at: string;
}

interface EmailViewerProps {
  email: Email;
  onClose: () => void;
  onReply: () => void;
}

export const EmailViewer = ({ email, onClose, onReply }: EmailViewerProps) => {
  const [selectedJobId, setSelectedJobId] = useState(email.job_id || "");
  const [jobs, setJobs] = useState<any[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const loadJobs = async () => {
    setLoadingJobs(true);
    try {
      const { data, error } = await supabase
        .from('jobs')
        .select('id, customer_name, phone, email, created_at')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      setJobs(data || []);
    } catch (error) {
      console.error('Error loading jobs:', error);
      toast.error('Failed to load jobs');
    } finally {
      setLoadingJobs(false);
    }
  };

  const linkToJob = async () => {
    if (!selectedJobId) return;

    try {
      const { error } = await supabase
        .from('emails')
        .update({ job_id: selectedJobId })
        .eq('id', email.id);

      if (error) throw error;

      toast.success('Email linked to job successfully');
      email.job_id = selectedJobId;
    } catch (error) {
      console.error('Error linking email to job:', error);
      toast.error('Failed to link email to job');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <div className="flex items-center gap-2">
          {email.direction === 'inbound' && (
            <Button variant="outline" size="sm" onClick={onReply}>
              <Reply className="h-4 w-4 mr-2" />
              Reply
            </Button>
          )}
        </div>
      </div>

      <div className="border rounded-lg p-6 space-y-4">
        <div>
          <h3 className="text-xl font-semibold mb-2">{email.subject || '(No Subject)'}</h3>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <div>
              <span className="font-medium">From:</span> {email.from_address}
            </div>
            <div>
              <span className="font-medium">To:</span> {email.to_address}
            </div>
            <div>
              <span className="font-medium">Date:</span> {formatDate(email.created_at)}
            </div>
            <Badge variant={email.direction === 'inbound' ? 'default' : 'secondary'}>
              {email.direction}
            </Badge>
          </div>
        </div>

        <Separator />

        {/* Link to Job Section */}
        <div className="flex items-center gap-2 p-3 bg-secondary/30 rounded-lg">
          <LinkIcon className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Link to Job:</span>
          <Select
            value={selectedJobId}
            onValueChange={setSelectedJobId}
            onOpenChange={(open) => {
              if (open && jobs.length === 0) {
                loadJobs();
              }
            }}
          >
            <SelectTrigger className="w-[300px]">
              <SelectValue placeholder={email.job_id ? "Linked to job" : "Select a job"} />
            </SelectTrigger>
            <SelectContent>
              {loadingJobs ? (
                <SelectItem value="loading" disabled>Loading jobs...</SelectItem>
              ) : jobs.length === 0 ? (
                <SelectItem value="none" disabled>No jobs available</SelectItem>
              ) : (
                jobs.map((job) => (
                  <SelectItem key={job.id} value={job.id}>
                    {job.customer_name} - {job.phone}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          {selectedJobId && selectedJobId !== email.job_id && (
            <Button size="sm" onClick={linkToJob}>
              Link
            </Button>
          )}
        </div>

        <Separator />

        {/* Email Body */}
        <div className="prose max-w-none">
          {email.html_body ? (
            <div dangerouslySetInnerHTML={{ __html: email.html_body }} />
          ) : (
            <pre className="whitespace-pre-wrap font-sans">{email.text_body}</pre>
          )}
        </div>
      </div>
    </div>
  );
};