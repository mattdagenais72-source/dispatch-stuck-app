import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const FormTesting = () => {
  const [serviceType, setServiceType] = useState("lockout");
  const [loading, setLoading] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  const [formData, setFormData] = useState({
    customer_name: "Test Customer",
    phone: "1234567890",
    email: "test@example.com",
    year: "2020",
    make: "Toyota",
    model: "Camry",
    color: "Blue",
    pickup_location: "123 Main St, Dallas, TX",
    destination: "456 Oak Ave, Dallas, TX",
    notes: "Test submission"
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTestResult(null);

    try {
      const payload = {
        ...formData,
        service_type: serviceType,
        source: "test-form"
      };

      console.log("Testing form submission with payload:", payload);

      const { data, error } = await supabase.functions.invoke('external-form-submission', {
        body: payload
      });

      if (error) throw error;

      setTestResult({ success: true, data });
      toast.success("Form submission test successful!", {
        description: `Job created with ID: ${data?.job?.id}`
      });
    } catch (error: any) {
      console.error("Form submission test failed:", error);
      setTestResult({ success: false, error: error.message });
      toast.error("Form submission test failed", {
        description: error.message
      });
    } finally {
      setLoading(false);
    }
  };

  const testGravityFormsWebhook = async () => {
    setLoading(true);
    setTestResult(null);

    try {
      const gravityPayload = {
        "31.3": "Test",
        "31.6": "User",
        "32": "1234567890",
        "33": "test@example.com",
        "42": "2020",
        "56": "Toyota",
        "55": "Camry",
        "54": "Blue",
        "4": "123 Main St, Dallas, TX",
        "Destination": "456 Oak Ave, Dallas, TX",
        "Service Type": "towing",
        "48": "100"
      };

      console.log("Testing Gravity Forms webhook with payload:", gravityPayload);

      const { data, error } = await supabase.functions.invoke('gravity-forms-webhook', {
        body: gravityPayload
      });

      if (error) throw error;

      setTestResult({ success: true, data });
      toast.success("Gravity Forms webhook test successful!", {
        description: `Job created with ID: ${data?.job?.[0]?.id}`
      });
    } catch (error: any) {
      console.error("Gravity Forms webhook test failed:", error);
      setTestResult({ success: false, error: error.message });
      toast.error("Gravity Forms webhook test failed", {
        description: error.message
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Form Submission Testing</h1>
            <p className="text-muted-foreground mt-1">
              Test external form endpoints before customers use them
            </p>
          </div>
          <Button variant="outline" onClick={() => window.location.href = "/"}>
            Back to Dashboard
          </Button>
        </div>

        {testResult && (
          <Alert variant={testResult.success ? "default" : "destructive"}>
            {testResult.success ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            <AlertTitle>
              {testResult.success ? "Test Successful" : "Test Failed"}
            </AlertTitle>
            <AlertDescription>
              <pre className="mt-2 text-xs overflow-auto max-h-40 bg-muted/50 p-2 rounded">
                {JSON.stringify(testResult, null, 2)}
              </pre>
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>External Form Submission Test</CardTitle>
            <CardDescription>
              Test the main external form submission endpoint
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="customer_name">Customer Name</Label>
                  <Input
                    id="customer_name"
                    value={formData.customer_name}
                    onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="service_type">Service Type</Label>
                  <Select value={serviceType} onValueChange={setServiceType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="lockout">Lockout</SelectItem>
                      <SelectItem value="towing">Towing</SelectItem>
                      <SelectItem value="jumpstart">Jump Start</SelectItem>
                      <SelectItem value="tire_change">Tire Change</SelectItem>
                      <SelectItem value="fuel_delivery">Fuel Delivery</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="year">Year</Label>
                  <Input
                    id="year"
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="make">Make</Label>
                  <Input
                    id="make"
                    value={formData.make}
                    onChange={(e) => setFormData({ ...formData, make: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="model">Model</Label>
                  <Input
                    id="model"
                    value={formData.model}
                    onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="color">Color</Label>
                  <Input
                    id="color"
                    value={formData.color}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="pickup_location">Pickup Location</Label>
                <Input
                  id="pickup_location"
                  value={formData.pickup_location}
                  onChange={(e) => setFormData({ ...formData, pickup_location: e.target.value })}
                  required
                />
              </div>

              {serviceType === "towing" && (
                <div className="space-y-2">
                  <Label htmlFor="destination">Destination</Label>
                  <Input
                    id="destination"
                    value={formData.destination}
                    onChange={(e) => setFormData({ ...formData, destination: e.target.value })}
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </div>

              <Button type="submit" disabled={loading} className="w-full">
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Testing...
                  </>
                ) : (
                  "Test External Form Submission"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Gravity Forms Webhook Test</CardTitle>
            <CardDescription>
              Test the Gravity Forms webhook endpoint with sample data
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              onClick={testGravityFormsWebhook}
              disabled={loading}
              variant="outline"
              className="w-full"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Testing...
                </>
              ) : (
                "Test Gravity Forms Webhook"
              )}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default FormTesting;
