import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface EmailComposeProps {
  onClose: () => void;
  onSent: () => void;
  defaultTo?: string;
  defaultSubject?: string;
  jobId?: string;
}

export const EmailCompose = ({ 
  onClose, 
  onSent, 
  defaultTo = "", 
  defaultSubject = "",
  jobId 
}: EmailComposeProps) => {
  const [to, setTo] = useState(defaultTo);
  const [subject, setSubject] = useState(defaultSubject);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!to || !subject || !message) {
      toast.error('Please fill in all fields');
      return;
    }

    setSending(true);
    try {
      const { error } = await supabase.functions.invoke('send-email', {
        body: {
          to,
          subject,
          text: message,
          html: message.replace(/\n/g, '<br>'),
          jobId: jobId || null,
        },
      });

      if (error) throw error;

      toast.success('Email sent successfully!');
      onSent();
    } catch (error: any) {
      console.error('Error sending email:', error);
      toast.error(error.message || 'Failed to send email');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <h3 className="text-lg font-semibold">Compose Email</h3>
        <div className="w-20" /> {/* Spacer for alignment */}
      </div>

      <div className="space-y-4 border rounded-lg p-6">
        <div>
          <Label htmlFor="to">To</Label>
          <Input
            id="to"
            type="email"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="customer@example.com"
          />
        </div>

        <div>
          <Label htmlFor="subject">Subject</Label>
          <Input
            id="subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Email subject"
          />
        </div>

        <div>
          <Label htmlFor="message">Message</Label>
          <Textarea
            id="message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type your message here..."
            rows={10}
          />
        </div>

        <Button onClick={handleSend} disabled={sending} className="w-full">
          <Send className="h-4 w-4 mr-2" />
          {sending ? 'Sending...' : 'Send Email'}
        </Button>
      </div>
    </div>
  );
};