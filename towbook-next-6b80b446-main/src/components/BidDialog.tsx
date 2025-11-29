import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { DollarSign, Clock } from "lucide-react";

interface BidDialogProps {
  jobId: string;
  jobDetails: {
    customer_name: string;
    service_type: string;
    pickup_location: string;
    destination?: string;
  };
  onBidSubmitted?: () => void;
}

export const BidDialog = ({ jobId, jobDetails, onBidSubmitted }: BidDialogProps) => {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [etaMinutes, setEtaMinutes] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!price || !etaMinutes) {
      toast({
        title: "Missing Information",
        description: "Please enter both price and ETA",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Calculate expiration time (e.g., 30 minutes from now)
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + 30);

      const { error } = await supabase.from("bids").insert({
        job_id: jobId,
        driver_id: user.id,
        price: parseFloat(price),
        eta_minutes: parseInt(etaMinutes),
        driver_notes: notes || null,
        expires_at: expiresAt.toISOString(),
      });

      if (error) throw error;

      toast({
        title: "Bid Submitted",
        description: "Your bid has been submitted successfully",
      });

      setOpen(false);
      setPrice("");
      setEtaMinutes("");
      setNotes("");
      onBidSubmitted?.();
    } catch (error) {
      console.error("Error submitting bid:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to submit bid",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="w-full">
          <DollarSign className="mr-2 h-4 w-4" />
          Submit Bid
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Submit Your Bid</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="p-4 bg-secondary/20 rounded-lg">
            <p className="text-sm font-medium">{jobDetails.customer_name}</p>
            <p className="text-sm text-muted-foreground">{jobDetails.service_type}</p>
            <p className="text-sm text-muted-foreground mt-1">From: {jobDetails.pickup_location}</p>
            {jobDetails.destination && (
              <p className="text-sm text-muted-foreground">To: {jobDetails.destination}</p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="price">Your Price ($)</Label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="price"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="150.00"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="pl-9"
                  required
                />
              </div>
            </div>

            <div>
              <Label htmlFor="eta">Estimated Time of Arrival (minutes)</Label>
              <div className="relative">
                <Clock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="eta"
                  type="number"
                  min="1"
                  placeholder="30"
                  value={etaMinutes}
                  onChange={(e) => setEtaMinutes(e.target.value)}
                  className="pl-9"
                  required
                />
              </div>
            </div>

            <div>
              <Label htmlFor="notes">Additional Notes (Optional)</Label>
              <Textarea
                id="notes"
                placeholder="Any additional information for the customer..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="flex-1">
                {isSubmitting ? "Submitting..." : "Submit Bid"}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
};
