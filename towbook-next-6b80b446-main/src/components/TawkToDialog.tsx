import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MessageSquare } from "lucide-react";
import { TawkToChat } from "./TawkToChat";

export const TawkToDialog = () => {
  const [open, setOpen] = useState(false);
  
  // Your Tawk.to property ID - you can find this in your Tawk.to dashboard
  const propertyId = "67fef216312b4c190fc69c09";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon">
          <MessageSquare className="h-5 w-5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-6xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Customer Chat</DialogTitle>
          <DialogDescription>
            Respond to customer inquiries from Tawk.to
          </DialogDescription>
        </DialogHeader>
        <TawkToChat propertyId={propertyId} />
      </DialogContent>
    </Dialog>
  );
};
