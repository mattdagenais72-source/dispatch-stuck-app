import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export default function PaymentSuccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [paymentStatus, setPaymentStatus] = useState<'success' | 'pending' | 'failed'>('pending');
  const [jobDetails, setJobDetails] = useState<any>(null);

  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    
    if (!sessionId) {
      setPaymentStatus('failed');
      setLoading(false);
      return;
    }

    // Set up realtime subscription for payment status changes
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const checkPaymentStatus = async (retryCount = 0): Promise<void> => {
      const maxRetries = 15; // Increased to 15 retries
      const retryDelay = retryCount === 0 ? 1000 : Math.min(2000 * Math.pow(1.3, retryCount - 1), 8000); // Start with 1s, then exponential backoff
      
      try {
        // Find the job by session ID
        const { data: job, error: jobError } = await supabase
          .from('jobs')
          .select('*')
          .eq('stripe_checkout_session_id', sessionId)
          .single();

        if (jobError || !job) {
          console.error('Job not found:', jobError);
          setPaymentStatus('failed');
          setLoading(false);
          return;
        }

        setJobDetails(job);

        // Check if already marked as paid in database
        if (job.payment_status === 'paid') {
          console.log('Payment already confirmed in database');
          setPaymentStatus('success');
          setLoading(false);
          
          // Clean up channel if exists
          if (channel) {
            await supabase.removeChannel(channel);
          }
          return;
        }

        // Set up realtime subscription on first check
        if (retryCount === 0) {
          channel = supabase
            .channel(`payment-${sessionId}`)
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'jobs',
                filter: `id=eq.${job.id}`,
              },
              (payload) => {
                console.log('Job updated via realtime:', payload);
                if (payload.new.payment_status === 'paid') {
                  console.log('Payment confirmed via realtime!');
                  setPaymentStatus('success');
                  setLoading(false);
                  setJobDetails(payload.new);
                }
              }
            )
            .subscribe();
        }

        // Check payment status with Stripe using sessionId
        const { data: statusData, error: statusError } = await supabase.functions.invoke(
          'check-payment-status',
          {
            body: { sessionId: sessionId }
          }
        );

        if (statusError) {
          console.error('Error checking payment status:', statusError);
          if (retryCount < maxRetries) {
            console.log(`Retrying payment check in ${retryDelay}ms (attempt ${retryCount + 1}/${maxRetries})`);
            setTimeout(() => checkPaymentStatus(retryCount + 1), retryDelay);
            return;
          }
          setPaymentStatus('failed');
          setLoading(false);
          if (channel) await supabase.removeChannel(channel);
        } else if (statusData?.paid) {
          console.log('Payment confirmed via API check!');
          setPaymentStatus('success');
          setLoading(false);
          if (channel) await supabase.removeChannel(channel);
        } else {
          // Payment still pending, retry if we haven't exceeded max retries
          if (retryCount < maxRetries) {
            console.log(`Payment pending, retrying in ${retryDelay}ms (attempt ${retryCount + 1}/${maxRetries})`);
            setTimeout(() => checkPaymentStatus(retryCount + 1), retryDelay);
            return;
          }
          // Max retries exceeded, show pending status
          console.log('Max retries exceeded, showing pending status');
          setPaymentStatus('pending');
          setLoading(false);
          if (channel) await supabase.removeChannel(channel);
        }
      } catch (error) {
        console.error('Error verifying payment:', error);
        if (retryCount < maxRetries) {
          console.log(`Error occurred, retrying in ${retryDelay}ms (attempt ${retryCount + 1}/${maxRetries})`);
          setTimeout(() => checkPaymentStatus(retryCount + 1), retryDelay);
          return;
        }
        setPaymentStatus('failed');
        setLoading(false);
        if (channel) await supabase.removeChannel(channel);
      }
    };

    checkPaymentStatus();

    // Cleanup function
    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [searchParams]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-background to-muted">
        <Card className="w-full max-w-md mx-4">
          <CardContent className="pt-6 flex flex-col items-center">
            <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
            <p className="text-lg">Verifying your payment...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-background to-muted p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          {paymentStatus === 'success' && (
            <>
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
                <CheckCircle2 className="h-12 w-12 text-green-600" />
              </div>
              <CardTitle className="text-2xl">Payment Successful!</CardTitle>
              <CardDescription>
                Thank you for booking with STUCK, the driver will be in contact shortly.
              </CardDescription>
            </>
          )}
          
          {paymentStatus === 'pending' && (
            <>
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-yellow-100">
                <Loader2 className="h-12 w-12 text-yellow-600 animate-spin" />
              </div>
              <CardTitle className="text-2xl">Payment Processing</CardTitle>
              <CardDescription>
                Your payment is being processed. This may take a few moments.
              </CardDescription>
            </>
          )}
          
          {paymentStatus === 'failed' && (
            <>
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-red-100">
                <XCircle className="h-12 w-12 text-red-600" />
              </div>
              <CardTitle className="text-2xl">Payment Verification Failed</CardTitle>
              <CardDescription>
                We couldn't verify your payment. Please contact support if you were charged.
              </CardDescription>
            </>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {jobDetails && paymentStatus === 'success' && (
            <div className="bg-muted rounded-lg p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Customer:</span>
                <span className="text-sm font-medium">{jobDetails.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Vehicle:</span>
                <span className="text-sm font-medium">
                  {jobDetails.year} {jobDetails.make} {jobDetails.model}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Amount Paid:</span>
                <span className="text-sm font-medium">${jobDetails.price}</span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {paymentStatus === 'success' && (
              <>
                <p className="text-sm text-center text-muted-foreground">
                  A confirmation has been sent to your phone/email. Our driver will be dispatched shortly.
                </p>
                <p className="text-sm text-center text-muted-foreground">
                  You can close this window now.
                </p>
              </>
            )}

            {paymentStatus === 'pending' && (
              <p className="text-sm text-center text-muted-foreground">
                Please wait while we confirm your payment. Do not close this window.
              </p>
            )}

            {paymentStatus === 'failed' && (
              <p className="text-sm text-center text-muted-foreground">
                If you were charged, please contact our support team with your payment details.
              </p>
            )}
          </div>

          {paymentStatus === 'success' && (
            <Button 
              className="w-full" 
              onClick={() => window.close()}
            >
              Close Window
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
