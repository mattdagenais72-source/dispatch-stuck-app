import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MapPin, Phone, Mail, Car, DollarSign, MapPinned, AlertCircle, User, CreditCard, FileText, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useState } from "react";
import { Separator } from "@/components/ui/separator";


interface JobDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: {
    id: string;
    customer_name: string;
    phone: string;
    email: string | null;
    year: string;
    make: string;
    model: string;
    color: string;
    price: number;
    pickup_location: string;
    destination: string | null;
    distance_miles: number | null;
    distance?: number | null;
    in_impound_lot: boolean | null;
    been_in_accident: boolean | null;
    key_with_vehicle: boolean | null;
    customer_with_vehicle: boolean | null;
    location_type: string | null;
    notes: string | null;
    credit_card_type: string | null;
    credit_card_last4: string | null;
    status: string;
    created_at: string;
    service_type: string | null;
    assigned_driver_id: string | null;
    
  };
  onJobUpdated?: () => void;
}

export const JobDetailsDialog = ({ open, onOpenChange, job, onJobUpdated }: JobDetailsDialogProps) => {
  const [sending, setSending] = useState(false);
  const [creatingPaymentLink, setCreatingPaymentLink] = useState(false);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const createPaymentLink = async () => {
    setCreatingPaymentLink(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-payment-link', {
        body: { jobId: job.id },
      });

      if (error) throw error;

      setPaymentUrl(data.url);
      toast.success('Payment link created! You can now send it to the customer.');
    } catch (error) {
      console.error('Error creating payment link:', error);
      toast.error('Failed to create payment link');
    } finally {
      setCreatingPaymentLink(false);
    }
  };

  const sendPaymentLink = async (method: 'email' | 'sms') => {
    if (!paymentUrl) {
      toast.error('Please create a payment link first');
      return;
    }

    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-payment-link', {
        body: { jobId: job.id, method, paymentUrl },
      });

      if (error) throw error;

      // Update job status to awaiting_payment
      const { error: updateError } = await supabase
        .from('jobs')
        .update({ status: 'awaiting_payment' })
        .eq('id', job.id);

      if (updateError) {
        console.error('Error updating job status:', updateError);
        toast.error('Payment link sent but failed to update job status');
      } else {
        toast.success(`Payment link sent via ${method.toUpperCase()}! Job moved to awaiting payment.`);
        onJobUpdated?.();
      }
    } catch (error: any) {
      console.error('Error sending payment link:', error);
      const errorMessage = error?.message || `Failed to send payment link via ${method.toUpperCase()}`;
      toast.error(errorMessage);
    } finally {
      setSending(false);
    }
  };

  const sendReceipt = async (method: 'email' | 'sms') => {
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-receipt', {
        body: { jobId: job.id, method },
      });

      if (error) throw error;

      toast.success(`Receipt sent via ${method.toUpperCase()}!`);
    } catch (error) {
      console.error('Error sending receipt:', error);
      toast.error(`Failed to send receipt via ${method.toUpperCase()}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">Job Details #{job.id.slice(0, 8)}</DialogTitle>
          <DialogDescription>
            Complete information for this towing job
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Status and Timing */}
          <div className="flex items-center justify-between pb-4 border-b">
            <div className="flex gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Status</p>
                <Badge className="mt-1">{job.status}</Badge>
              </div>
              {job.service_type && (
                <div>
                  <p className="text-sm text-muted-foreground">Service Type</p>
                  <Badge variant="secondary" className="mt-1 capitalize">{job.service_type}</Badge>
                </div>
              )}
            </div>
            <div className="text-right">
              <p className="text-sm text-muted-foreground">Created</p>
              <p className="text-sm font-medium">{formatDate(job.created_at)}</p>
            </div>
          </div>

          {/* Customer Information */}
          <div>
            <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Customer Information
            </h3>
            <div className="space-y-2 bg-secondary/30 p-4 rounded-lg">
              <div className="flex items-start gap-2">
                <User className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm text-muted-foreground">Name</p>
                  <p className="font-medium">{job.customer_name || "Not provided"}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Phone className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm text-muted-foreground">Phone</p>
                  <p className="font-medium">{job.phone || "Not provided"}</p>
                </div>
              </div>
              {job.email && (
                <div className="flex items-start gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-sm text-muted-foreground">Email</p>
                    <p className="font-medium">{job.email}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Vehicle Information */}
          <div>
            <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
              <Car className="h-5 w-5 text-primary" />
              Vehicle Information
            </h3>
            <div className="space-y-2 bg-secondary/30 p-4 rounded-lg">
              <div>
                <p className="text-sm text-muted-foreground">Vehicle</p>
                <p className="font-medium">{`${job.year || ""} ${job.make || ""} ${job.model || ""}`.trim() || "Not provided"}</p>
              </div>
              {job.color && (
                <div>
                  <p className="text-sm text-muted-foreground">Color</p>
                  <p className="font-medium">{job.color}</p>
                </div>
              )}
            </div>
          </div>

          {/* Location Information */}
          <div>
            <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-primary" />
              Location Information
            </h3>
            <div className="space-y-3 bg-secondary/30 p-4 rounded-lg">
              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">Pickup Location</p>
                  <p className="font-medium">{job.pickup_location || "Not provided"}</p>
                </div>
              </div>
              {job.destination && (
                <div className="flex items-start gap-2">
                  <MapPinned className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm text-muted-foreground">Destination</p>
                    <p className="font-medium">{job.destination}</p>
                  </div>
                </div>
              )}
              {job.location_type && (
                <div>
                  <p className="text-sm text-muted-foreground">Location Type</p>
                  <p className="font-medium">{job.location_type}</p>
                </div>
              )}
              {(job.distance_miles ?? job.distance) != null && (
                <div>
                  <p className="text-sm text-muted-foreground">Distance</p>
                  <p className="font-medium">{Number(job.distance_miles ?? job.distance).toFixed(2)} miles</p>
                </div>
              )}
            </div>
          </div>

          {/* Vehicle Conditions */}
          <div>
            <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-primary" />
              Vehicle Conditions
            </h3>
            <div className="grid grid-cols-2 gap-3 bg-secondary/30 p-4 rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">In Impound Lot</span>
                <Badge variant={job.in_impound_lot ? "destructive" : "secondary"}>
                  {job.in_impound_lot ? "Yes" : "No"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Been in Accident</span>
                <Badge variant={job.been_in_accident ? "destructive" : "secondary"}>
                  {job.been_in_accident ? "Yes" : "No"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Key with Vehicle</span>
                <Badge variant={job.key_with_vehicle ? "default" : "secondary"}>
                  {job.key_with_vehicle ? "Yes" : "No"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Customer Present</span>
                <Badge variant={job.customer_with_vehicle ? "default" : "secondary"}>
                  {job.customer_with_vehicle ? "Yes" : "No"}
                </Badge>
              </div>
            </div>
          </div>

          {/* Payment Information */}
          <div>
            <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-primary" />
              Payment Information
            </h3>
            <div className="space-y-2 bg-secondary/30 p-4 rounded-lg">
              <div>
                <p className="text-sm text-muted-foreground">Total Price</p>
                <p className="font-bold text-xl text-primary">{formatCurrency(job.price)}</p>
              </div>
              {job.credit_card_type && (
                <div className="flex items-center gap-4 pt-2 border-t">
                  <CreditCard className="h-4 w-4 text-muted-foreground" />
                  <div className="flex-1">
                    <p className="text-sm text-muted-foreground">Payment Method</p>
                    <p className="font-medium">
                      {job.credit_card_type}
                      {job.credit_card_last4 && ` •••• ${job.credit_card_last4}`}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Notes */}
          {job.notes && (
            <div>
              <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Additional Notes
              </h3>
              <div className="bg-secondary/30 p-4 rounded-lg">
                <p className="text-sm whitespace-pre-wrap">{job.notes}</p>
              </div>
            </div>
          )}

          {/* Payment Link Section */}
          <div className="border-t pt-4">
            <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-primary" />
              Payment Link
            </h3>
            
            {!paymentUrl ? (
              <Button 
                onClick={createPaymentLink} 
                disabled={creatingPaymentLink}
                className="w-full"
              >
                {creatingPaymentLink ? (
                  <>Creating Payment Link...</>
                ) : (
                  <>Create Stripe Payment Link - {formatCurrency(job.price)}</>
                )}
              </Button>
            ) : (
              <div className="space-y-3">
                <div className="bg-secondary/30 p-3 rounded-lg">
                  <p className="text-sm text-muted-foreground mb-1">Payment Link Created:</p>
                  <a 
                    href={paymentUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline break-all"
                  >
                    {paymentUrl}
                  </a>
                </div>
                
                <TooltipProvider>
                  <div className="flex gap-3">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="flex-1">
                          <Button 
                            onClick={() => sendPaymentLink('email')} 
                            disabled={sending || !job.email}
                            className="w-full"
                          >
                            <Mail className="h-4 w-4 mr-2" />
                            Email Link
                          </Button>
                        </div>
                      </TooltipTrigger>
                      {!job.email && (
                        <TooltipContent>
                          <p>No email address available</p>
                        </TooltipContent>
                      )}
                    </Tooltip>
                    
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="flex-1">
                          <Button 
                            onClick={() => sendPaymentLink('sms')} 
                            disabled={sending || !job.phone}
                            variant="secondary"
                            className="w-full"
                          >
                            <Phone className="h-4 w-4 mr-2" />
                            SMS Link
                          </Button>
                        </div>
                      </TooltipTrigger>
                      {!job.phone && (
                        <TooltipContent>
                          <p>No phone number available</p>
                        </TooltipContent>
                      )}
                    </Tooltip>
                  </div>
                </TooltipProvider>
              </div>
            )}
          </div>

          <Separator />

          {/* Send Receipt Actions */}
          <div className="pt-4">
            <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
              <Send className="h-5 w-5 text-primary" />
              Send Receipt
            </h3>
            <TooltipProvider>
              <div className="flex gap-3">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex-1">
                      <Button 
                        onClick={() => sendReceipt('email')} 
                        disabled={sending || !job.email}
                        className="w-full"
                      >
                        <Mail className="h-4 w-4 mr-2" />
                        Email Receipt
                      </Button>
                    </div>
                  </TooltipTrigger>
                  {!job.email && (
                    <TooltipContent>
                      <p>No email address available for this customer</p>
                    </TooltipContent>
                  )}
                </Tooltip>
                
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex-1">
                      <Button 
                        onClick={() => sendReceipt('sms')} 
                        disabled={sending || !job.phone}
                        variant="secondary"
                        className="w-full"
                      >
                        <Phone className="h-4 w-4 mr-2" />
                        SMS Receipt
                      </Button>
                    </div>
                  </TooltipTrigger>
                  {!job.phone && (
                    <TooltipContent>
                      <p>No phone number available for this customer</p>
                    </TooltipContent>
                  )}
                </Tooltip>
              </div>
            </TooltipProvider>
            
            {!job.email && !job.phone ? (
              <p className="text-sm text-destructive mt-2">
                ⚠️ No contact information available for this customer
              </p>
            ) : (
              <p className="text-sm text-muted-foreground mt-2">
                {!job.email && "⚠️ Email not available. "}
                {!job.phone && "⚠️ Phone not available."}
              </p>
            )}
          </div>

        </div>
      </DialogContent>
    </Dialog>
  );
};
