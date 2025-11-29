import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { MessageCircle, Send, RefreshCw } from "lucide-react";
import { Separator } from "@/components/ui/separator";

interface TawkConversation {
  id: string;
  visitor: {
    name: string;
    email?: string;
  };
  lastMessage: {
    text: string;
    timestamp: string;
    sender: string;
  };
  unread: boolean;
  status: string;
}

interface TawkMessage {
  id: string;
  text: string;
  sender: string;
  timestamp: string;
  type: string;
}

export const TawkToChat = ({ propertyId }: { propertyId: string }) => {
  const [conversations, setConversations] = useState<TawkConversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null);
  const [messages, setMessages] = useState<TawkMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [apiReady, setApiReady] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const { toast } = useToast();

  const checkApi = async () => {
    try {
      const { error } = await supabase.functions.invoke('tawk-to-proxy', {
        body: { action: 'agentMe' }
      });
      if (error) throw error;
      setApiReady(true);
      setApiError(null);
    } catch (e) {
      console.error('Tawk.to API not ready:', e);
      setApiError('Tawk.to REST API access may not be enabled for this account.');
      setApiReady(false);
    }
  };

  const fetchConversations = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('tawk-to-proxy', {
        body: { 
          action: 'getConversations',
          propertyId 
        }
      });

      if (error) throw error;
      
      setConversations(data.chats || []);
    } catch (error) {
      console.error('Error fetching conversations:', error);
      toast({
        title: "Error",
        description: "Failed to fetch conversations",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async (conversationId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('tawk-to-proxy', {
        body: { 
          action: 'getConversation',
          propertyId,
          conversationId 
        }
      });

      if (error) throw error;
      
      setMessages(data.messages || []);
    } catch (error) {
      console.error('Error fetching messages:', error);
      toast({
        title: "Error",
        description: "Failed to fetch messages",
        variant: "destructive",
      });
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedConversation) return;

    try {
      const { error } = await supabase.functions.invoke('tawk-to-proxy', {
        body: { 
          action: 'sendMessage',
          propertyId,
          conversationId: selectedConversation,
          message: newMessage
        }
      });

      if (error) throw error;

      setNewMessage("");
      fetchMessages(selectedConversation);
      
      toast({
        title: "Message sent",
        description: "Your message has been sent successfully",
      });
    } catch (error) {
      console.error('Error sending message:', error);
      toast({
        title: "Error",
        description: "Failed to send message",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    checkApi();
  }, []);

  useEffect(() => {
    if (apiReady) {
      fetchConversations();
      const interval = setInterval(fetchConversations, 30000);
      return () => clearInterval(interval);
    }
  }, [apiReady, propertyId]);

  useEffect(() => {
    if (selectedConversation) {
      fetchMessages(selectedConversation);
    }
  }, [selectedConversation]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 h-[600px]">
      {/* Conversations List */}
      <Card className="md:col-span-1">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5" />
              Conversations
            </CardTitle>
            <Button
              variant="ghost"
              size="icon"
              onClick={fetchConversations}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="h-[500px]">
            {conversations.length === 0 ? (
              apiError ? (
                <div className="p-4 text-center text-destructive">
                  {apiError} <a href="https://www.tawk.to/rest-api-beta-access-request/" target="_blank" rel="noreferrer" className="underline">Request access</a>.
                </div>
              ) : (
                <div className="p-4 text-center text-muted-foreground">
                  No conversations yet
                </div>
              )
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`p-4 cursor-pointer hover:bg-accent transition-colors ${
                    selectedConversation === conv.id ? 'bg-accent' : ''
                  }`}
                  onClick={() => setSelectedConversation(conv.id)}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="font-semibold">{conv.visitor.name}</div>
                    {conv.unread && (
                      <Badge variant="default" className="ml-2">New</Badge>
                    )}
                  </div>
                  {conv.visitor.email && (
                    <div className="text-sm text-muted-foreground mb-1">
                      {conv.visitor.email}
                    </div>
                  )}
                  <div className="text-sm text-muted-foreground truncate">
                    {conv.lastMessage.text}
                  </div>
                  <Separator className="mt-4" />
                </div>
              ))
            )}
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Messages Area */}
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle>
            {selectedConversation
              ? conversations.find(c => c.id === selectedConversation)?.visitor.name || 'Chat'
              : 'Select a conversation'}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col h-[500px]">
          {selectedConversation ? (
            <>
              <ScrollArea className="flex-1 pr-4 mb-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`mb-4 ${
                      msg.sender === 'agent' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <div
                      className={`inline-block max-w-[80%] p-3 rounded-lg ${
                        msg.sender === 'agent'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted'
                      }`}
                    >
                      <p className="text-sm">{msg.text}</p>
                      <p className="text-xs opacity-70 mt-1">
                        {new Date(msg.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))}
              </ScrollArea>
              <div className="flex gap-2">
                <Input
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type your message..."
                  onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                />
                <Button onClick={sendMessage} size="icon">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              Select a conversation to start chatting
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
