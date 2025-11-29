import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Mail, Send, Link as LinkIcon, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { EmailCompose } from "./EmailCompose";
import { EmailViewer } from "./EmailViewer";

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

interface EmailInboxDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const EmailInboxDialog = ({ open, onOpenChange }: EmailInboxDialogProps) => {
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [showCompose, setShowCompose] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchEmails = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('emails')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      setEmails(data || []);
      
      // Count unread inbound emails
      const unread = (data || []).filter(
        (e) => e.direction === 'inbound' && e.status === 'received'
      ).length;
      setUnreadCount(unread);
    } catch (error) {
      console.error('Error fetching emails:', error);
      toast.error('Failed to load emails');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      fetchEmails();
    }
  }, [open]);

  useEffect(() => {
    // Subscribe to realtime email updates
    const channel = supabase
      .channel('emails-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'emails',
        },
        (payload) => {
          console.log('Email change:', payload);
          fetchEmails();
          if (payload.eventType === 'INSERT' && payload.new.direction === 'inbound') {
            toast.success('New email received!');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const inboundEmails = emails.filter((e) => e.direction === 'inbound');
  const outboundEmails = emails.filter((e) => e.direction === 'outbound');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh]">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Mail className="h-6 w-6 text-primary" />
              <div>
                <DialogTitle>Email Inbox</DialogTitle>
                <DialogDescription>
                  Manage customer emails and communications
                </DialogDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <Badge variant="destructive">{unreadCount} unread</Badge>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={fetchEmails}
                disabled={loading}
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
              <Button onClick={() => setShowCompose(true)} size="sm">
                <Send className="h-4 w-4 mr-2" />
                Compose
              </Button>
            </div>
          </div>
        </DialogHeader>

        {showCompose ? (
          <EmailCompose
            onClose={() => setShowCompose(false)}
            onSent={() => {
              setShowCompose(false);
              fetchEmails();
            }}
          />
        ) : selectedEmail ? (
          <EmailViewer
            email={selectedEmail}
            onClose={() => setSelectedEmail(null)}
            onReply={() => {
              setShowCompose(true);
              setSelectedEmail(null);
            }}
          />
        ) : (
          <Tabs defaultValue="inbox" className="w-full">
            <TabsList className="w-full">
              <TabsTrigger value="inbox" className="flex-1">
                Inbox ({inboundEmails.length})
              </TabsTrigger>
              <TabsTrigger value="sent" className="flex-1">
                Sent ({outboundEmails.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="inbox">
              <ScrollArea className="h-[500px]">
                <div className="space-y-2">
                  {inboundEmails.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground">
                      <Mail className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No emails received yet</p>
                    </div>
                  ) : (
                    inboundEmails.map((email) => (
                      <div
                        key={email.id}
                        className="p-4 border rounded-lg hover:bg-secondary/50 cursor-pointer"
                        onClick={() => setSelectedEmail(email)}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-semibold">{email.from_address}</span>
                              {email.job_id && (
                                <Badge variant="outline" className="text-xs">
                                  <LinkIcon className="h-3 w-3 mr-1" />
                                  Linked
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {email.subject || '(No Subject)'}
                            </p>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(email.created_at)}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-2">
                          {email.text_body || 'No preview available'}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="sent">
              <ScrollArea className="h-[500px]">
                <div className="space-y-2">
                  {outboundEmails.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground">
                      <Send className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No sent emails yet</p>
                    </div>
                  ) : (
                    outboundEmails.map((email) => (
                      <div
                        key={email.id}
                        className="p-4 border rounded-lg hover:bg-secondary/50 cursor-pointer"
                        onClick={() => setSelectedEmail(email)}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-semibold">To: {email.to_address}</span>
                              {email.job_id && (
                                <Badge variant="outline" className="text-xs">
                                  <LinkIcon className="h-3 w-3 mr-1" />
                                  Linked
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {email.subject || '(No Subject)'}
                            </p>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(email.created_at)}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-2">
                          {email.text_body || 'No preview available'}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
};