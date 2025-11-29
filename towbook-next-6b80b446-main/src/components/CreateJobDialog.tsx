import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";

export const CreateJobDialog = () => {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serviceType, setServiceType] = useState("towing");
  const [pickupLocation, setPickupLocation] = useState("");
  const [destination, setDestination] = useState("");
  const [calculatedDistance, setCalculatedDistance] = useState<number | null>(null);
  const [calculatedPrice, setCalculatedPrice] = useState<number | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  // Function to calculate distance between two addresses using Mapbox via backend function
  const calculateDistance = async (pickup: string, destination: string): Promise<number | null> => {
    if (!pickup || !destination) return null;
    try {
      // Geocode pickup and destination to coordinates
      const [{ data: pickupSearch, error: pickupErr }, { data: destSearch, error: destErr }] = await Promise.all([
        supabase.functions.invoke('mapbox-geocode', { body: { action: 'search', query: pickup.trim() } }),
        supabase.functions.invoke('mapbox-geocode', { body: { action: 'search', query: destination.trim() } }),
      ]);

      if (pickupErr || destErr || !pickupSearch?.suggestions?.length || !destSearch?.suggestions?.length) {
        console.error('Distance calculation geocode error:', pickupErr || destErr);
        toast.error('Failed to calculate distance');
        return null;
      }

      const origin = pickupSearch.suggestions[0].center; // [lng, lat]
      const dest = destSearch.suggestions[0].center;     // [lng, lat]

      const { data: distData, error: distErr } = await supabase.functions.invoke('mapbox-geocode', {
        body: { action: 'distance', origin, destination: dest },
      });

      if (distErr) {
        console.error('Distance calculation error:', distErr);
        toast.error('Failed to calculate distance');
        return null;
      }

      return distData?.distance_miles ?? null;
    } catch (error) {
      console.error('Distance calculation error:', error);
      toast.error('Failed to calculate distance');
      return null;
    }
  };

  const handleAddressChange = async (type: 'pickup' | 'destination', value: string) => {
    if (type === 'pickup') {
      setPickupLocation(value);
    } else {
      setDestination(value);
    }

    // Only calculate distance for towing service
    if (serviceType !== 'towing') {
      setCalculatedDistance(null);
      return;
    }

    // Calculate distance when both addresses are available
    const pickup = type === 'pickup' ? value : pickupLocation;
    const dest = type === 'destination' ? value : destination;

    if (pickup && dest) {
      setIsCalculating(true);
      const distance = await calculateDistance(pickup, dest);
      setCalculatedDistance(distance);
      
      // Calculate price: $50 base + $3.50 per mile
      if (distance !== null) {
        const price = 50 + (distance * 3.5);
        setCalculatedPrice(price);
      }
      
      setIsCalculating(false);
    } else {
      setCalculatedDistance(null);
      setCalculatedPrice(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    const formData = new FormData(e.currentTarget);
    
    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      
      const { data: newJob, error } = await supabase.from("jobs").insert({
        customer_name: formData.get("customer") as string,
        phone: formData.get("phone") as string,
        email: formData.get("email") as string || null,
        year: formData.get("year") as string,
        make: formData.get("make") as string,
        model: formData.get("model") as string,
        color: formData.get("color") as string,
        price: calculatedPrice || parseFloat(formData.get("price") as string),
        service_type: serviceType,
        pickup_location: pickupLocation,
        destination: destination || null,
        distance_miles: calculatedDistance,
        notes: formData.get("notes") as string || null,
        created_by: user?.id || null,
      }).select().single();

      if (error) throw error;

      // Send Pushover notification for the new job
      if (newJob?.id) {
        supabase.functions.invoke('send-pushover-notification', {
          body: { jobId: newJob.id }
        }).catch(error => console.error('Pushover notification failed:', error));
        
        toast.success("Job created successfully!");
      }

      setOpen(false);
      e.currentTarget.reset();
      setServiceType("towing");
      setPickupLocation("");
      setDestination("");
      setCalculatedDistance(null);
      setCalculatedPrice(null);
    } catch (error) {
      console.error("Error creating job:", error);
      toast.error("Failed to create job. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" className="gap-2">
          <Plus className="h-5 w-5" />
          New Job
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px] bg-card border-border max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-foreground">Create New Job</DialogTitle>
        </DialogHeader>
        <ScrollArea className="flex-1 pr-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="service_type">Service Requested</Label>
              <Select value={serviceType} onValueChange={setServiceType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <SelectItem value="towing">Towing</SelectItem>
                  <SelectItem value="jumpstart">Jump Start</SelectItem>
                  <SelectItem value="tire_change">Tire Change</SelectItem>
                  <SelectItem value="fuel_delivery">Fuel Delivery</SelectItem>
                  <SelectItem value="lockout">Lockout Service</SelectItem>
                  <SelectItem value="winch_out">Winch Out</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="customer">Customer Name</Label>
              <Input id="customer" name="customer" placeholder="John Doe" required />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input id="phone" name="phone" type="tel" placeholder="(555) 123-4567" required />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" placeholder="john@example.com" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="year">Year</Label>
                <Input id="year" name="year" placeholder="2020" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="make">Make</Label>
                <Input id="make" name="make" placeholder="Honda" required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="model">Model</Label>
                <Input id="model" name="model" placeholder="Accord" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="color">Color</Label>
                <Input id="color" name="color" placeholder="Blue" required />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="price">Price</Label>
              <Input 
                id="price" 
                name="price" 
                type="number"
                step="0.01"
                value={calculatedPrice || ""}
                onChange={(e) => setCalculatedPrice(parseFloat(e.target.value) || null)}
                placeholder={serviceType === 'towing' ? "Auto-calculated based on distance" : "Enter price"}
                className={serviceType === 'towing' && calculatedPrice ? "bg-muted" : ""}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="location">Pickup Location</Label>
              <AddressAutocomplete 
                id="location" 
                name="location" 
                placeholder="123 Main St, City, ST 12345" 
                required 
                value={pickupLocation}
                onChange={(value) => handleAddressChange('pickup', value)}
              />
            </div>

            {serviceType === 'towing' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="destination">Destination</Label>
                  <AddressAutocomplete 
                    id="destination" 
                    name="destination" 
                    placeholder="456 Oak Ave, City, ST 12345"
                    value={destination}
                    onChange={(value) => handleAddressChange('destination', value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="distance">Distance (miles)</Label>
                  <Input 
                    id="distance" 
                    name="distance" 
                    type="text" 
                    value={isCalculating ? "Calculating..." : calculatedDistance ? `${calculatedDistance} miles` : ""}
                    placeholder="Auto-calculated"
                    readOnly
                    className="bg-muted"
                  />
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea id="notes" name="notes" placeholder="Additional information..." rows={3} />
            </div>

            <div className="flex gap-3 pt-4 pb-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="flex-1">
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="flex-1">
                {isSubmitting ? "Creating..." : "Create Job"}
              </Button>
            </div>
          </form>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};
