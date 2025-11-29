import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Send, RefreshCw } from "lucide-react";
import { playJobAlert } from "@/utils/audioAlert";

interface Message {
  id: string;
  message_text: string;
  direction: 'inbound' | 'outbound';
  created_at: string;
  status: string;
}

interface ChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  customerName: string;
  phoneNumber: string;
}

export function ChatDialog({ open, onOpenChange, jobId, customerName, phoneNumber }: ChatDialogProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  // Load messages
  useEffect(() => {
    if (open && jobId) {
      loadMessages();
      
      // Subscribe to realtime updates
      const channel = supabase
        .channel(`messages-changes-${jobId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `job_id=eq.${jobId}`
          },
          (payload) => {
            console.log('🔔 New message received:', payload);
            const newMessage = payload.new as Message;
            console.log('📱 Message direction:', newMessage.direction);
            setMessages(prev => [...prev, newMessage]);
            
            // Play alert for inbound messages
            if (newMessage.direction === 'inbound') {
              console.log('🔊 Playing audio alert...');
              try {
                playJobAlert("Message from customer");
              } catch (error) {
                console.error('Audio playback error:', error);
              }
            }
          }
        )
        .subscribe((status) => {
          console.log('📡 Realtime subscription status:', status);
        });

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [open, jobId]);

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadMessages = async (showToast = false) => {
    if (showToast) setIsRefreshing(true);
    
    console.log('📨 Loading messages for job:', jobId);
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('job_id', jobId)
      .order('created_at', { ascending: true });

    console.log('📨 Messages loaded:', { count: data?.length, error });
    
    if (error) {
      console.error('Error loading messages:', error);
      toast({
        title: "Error",
        description: "Failed to load messages",
        variant: "destructive",
      });
    } else {
      setMessages((data || []) as Message[]);
      if (showToast) {
        toast({
          title: "Messages refreshed",
          description: `Loaded ${data?.length || 0} messages`,
        });
      }
    }
    
    if (showToast) setIsRefreshing(false);
  };

  const sendMessage = async () => {
    if (!newMessage.trim()) return;

    setIsSending(true);
    const messageText = newMessage.trim();
    
    // Optimistic update - add message to local state immediately
    const optimisticMessage: Message = {
      id: `temp-${Date.now()}`,
      message_text: messageText,
      direction: 'outbound',
      created_at: new Date().toISOString(),
      status: 'pending',
    };
    
    setMessages(prev => [...prev, optimisticMessage]);
    setNewMessage("");
    
    try {
      const { error } = await supabase.functions.invoke('quo-send-sms', {
        body: {
          jobId,
          phoneNumber,
          message: messageText,
        },
      });

      if (error) throw error;

      toast({
        title: "Message sent",
        description: "Your SMS has been sent successfully",
      });
    } catch (error: any) {
      console.error('Error sending message:', error);
      // Remove optimistic message on error
      setMessages(prev => prev.filter(m => m.id !== optimisticMessage.id));
      setNewMessage(messageText); // Restore message text

      // Extract a clearer error message from the function response
      const rawMsg = error?.message || '';
      let friendly = 'Failed to send message. Please try again.';
      if (rawMsg.includes('Insufficient balance')) {
        friendly = 'SMS failed: Insufficient balance. Please top up and retry.';
      } else if (rawMsg) {
        friendly = rawMsg;
      }

      toast({
        title: 'Error',
        description: friendly,
        variant: 'destructive',
      });
    } finally {
      setIsSending(false);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', { 
      hour: 'numeric', 
      minute: '2-digit',
      hour12: true 
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl h-[600px] flex flex-col">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle>Chat with {customerName}</DialogTitle>
              <p className="text-sm text-muted-foreground">{phoneNumber}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => loadMessages(true)}
              disabled={isRefreshing}
              title="Refresh messages"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-4">
            {messages.length === 0 ? (
              <div className="text-center text-muted-foreground py-8">
                No messages yet. Start a conversation!
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[70%] rounded-lg p-3 ${
                      msg.direction === 'outbound'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    <p className="text-sm">{msg.message_text}</p>
                    <p className={`text-xs mt-1 ${
                      msg.direction === 'outbound' 
                        ? 'text-primary-foreground/70' 
                        : 'text-muted-foreground'
                    }`}>
                      {formatTime(msg.created_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          <div ref={bottomRef} />
          </div>
        </ScrollArea>

        <div className="flex gap-2 pt-4 border-t">
          <Textarea
            placeholder="Type your message..."
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            className="min-h-[60px]"
          />
          <Button
            onClick={sendMessage}
            disabled={isSending || !newMessage.trim()}
            size="icon"
            className="h-[60px] w-[60px]"
          >
            <Send className="h-5 w-5" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
