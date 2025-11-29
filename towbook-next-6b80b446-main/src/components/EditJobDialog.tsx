import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";

interface EditJobDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: any;
  onJobUpdated: () => void;
}

export function EditJobDialog({ open, onOpenChange, job, onJobUpdated }: EditJobDialogProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isCalculatingDistance, setIsCalculatingDistance] = useState(false);
  const { toast } = useToast();
  
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [destinationCoords, setDestinationCoords] = useState<{ lat: number; lng: number } | null>(null);
  
  const [formData, setFormData] = useState<{
    customer_name: string;
    phone: string;
    email: string;
    year: string;
    make: string;
    model: string;
    color: string;
    price: string;
    service_type: string;
    pickup_location: string;
    destination: string;
    distance_miles: string;
    location_type: string;
    notes: string;
    status: "waiting" | "dispatched" | "enroute" | "dropped_off" | "completed" | "canceled" | "appointment";
  }>({
    customer_name: "",
    phone: "",
    email: "",
    year: "",
    make: "",
    model: "",
    color: "",
    price: "",
    service_type: "towing",
    pickup_location: "",
    destination: "",
    distance_miles: "",
    location_type: "",
    notes: "",
    status: "waiting",
  });

  useEffect(() => {
    if (job && open) {
      setFormData({
        customer_name: job.customer_name || "",
        phone: job.phone || "",
        email: job.email || "",
        year: job.year || "",
        make: job.make || "",
        model: job.model || "",
        color: job.color || "",
        price: job.price?.toString() || "",
        service_type: job.service_type || "towing",
        pickup_location: job.pickup_location || "",
        destination: job.destination || "",
        distance_miles: job.distance_miles?.toString() || "",
        location_type: job.location_type || "",
        notes: job.notes || "",
        status: (job.status || "waiting") as "waiting" | "dispatched" | "enroute" | "dropped_off" | "completed" | "canceled" | "appointment",
      });
      // Reset coordinates when job changes
      setPickupCoords(null);
      setDestinationCoords(null);
    }
  }, [job, open]);

  // Calculate distance when both coordinates are available
  useEffect(() => {
    const calculateDistance = async () => {
      if (!pickupCoords || !destinationCoords || formData.service_type !== 'towing') return;

      setIsCalculatingDistance(true);
      try {
        const { data, error } = await supabase.functions.invoke('mapbox-geocode', {
          body: {
            action: 'distance',
            origin: [pickupCoords.lng, pickupCoords.lat],
            destination: [destinationCoords.lng, destinationCoords.lat],
          },
        });

        if (error) throw error;

        if (data?.distance_miles) {
          const miles = parseFloat(data.distance_miles.toFixed(2));
          setFormData(prev => ({ 
            ...prev, 
            distance_miles: miles.toString(),
            price: (50 + (Math.max(0, miles - 5) * 4)).toFixed(2)
          }));
        }
      } catch (error) {
        console.error('Error calculating distance:', error);
      } finally {
        setIsCalculatingDistance(false);
      }
    };

    calculateDistance();
  }, [pickupCoords, destinationCoords, formData.service_type]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // Ensure status is valid before updating
      const validStatus = formData.status || "waiting";
      
      const { error } = await supabase
        .from('jobs')
        .update({
          customer_name: formData.customer_name,
          phone: formData.phone,
          email: formData.email,
          year: formData.year,
          make: formData.make,
          model: formData.model,
          color: formData.color,
          price: parseFloat(formData.price) || 0,
          service_type: formData.service_type,
          pickup_location: formData.pickup_location,
          destination: formData.destination,
          distance_miles: parseFloat(formData.distance_miles) || 0,
          location_type: formData.location_type,
          notes: formData.notes,
          status: validStatus,
        })
        .eq('id', job.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Job updated successfully",
      });

      onJobUpdated();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Error updating job:', error);
      const message = error?.message || error?.error_description || 'Failed to update job. Please try again.';
      const details = error?.details || '';
      toast({
        title: "Update failed",
        description: `${message}${details ? ` — ${details}` : ''}`,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Job #{job?.id?.slice(0, 8)}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="service_type">Service Requested *</Label>
              <Select value={formData.service_type} onValueChange={(value) => setFormData({ ...formData, service_type: value })}>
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
              <Label htmlFor="customer_name">Customer Name *</Label>
              <Input
                id="customer_name"
                value={formData.customer_name}
                onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone *</Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select value={formData.status} onValueChange={(value) => setFormData({ ...formData, status: value as "waiting" | "dispatched" | "enroute" | "dropped_off" | "completed" | "canceled" | "appointment" })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="waiting">Waiting</SelectItem>
                  <SelectItem value="dispatched">Dispatched</SelectItem>
                  <SelectItem value="enroute">En Route</SelectItem>
                  <SelectItem value="dropped_off">Dropped Off</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="canceled">Canceled</SelectItem>
                  <SelectItem value="appointment">Appointment</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="border-t pt-4">
            <h3 className="font-semibold mb-3">Vehicle Information</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="year">Year *</Label>
                <Input
                  id="year"
                  value={formData.year}
                  onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="make">Make *</Label>
                <Input
                  id="make"
                  value={formData.make}
                  onChange={(e) => setFormData({ ...formData, make: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="model">Model *</Label>
                <Input
                  id="model"
                  value={formData.model}
                  onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="color">Color *</Label>
                <Input
                  id="color"
                  value={formData.color}
                  onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="border-t pt-4">
            <h3 className="font-semibold mb-3">Location & Details</h3>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="pickup_location">Pickup Location *</Label>
                <AddressAutocomplete
                  id="pickup_location"
                  name="pickup_location"
                  placeholder="Enter pickup address"
                  required
                  value={formData.pickup_location}
                  onChange={(value, coords) => {
                    setFormData({ ...formData, pickup_location: value });
                    if (coords) {
                      setPickupCoords({ lat: coords[1], lng: coords[0] });
                    }
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="destination">Destination</Label>
                <AddressAutocomplete
                  id="destination"
                  name="destination"
                  placeholder="Enter destination address"
                  value={formData.destination}
                  onChange={(value, coords) => {
                    setFormData({ ...formData, destination: value });
                    if (coords) {
                      setDestinationCoords({ lat: coords[1], lng: coords[0] });
                    }
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="distance_miles">
                    Distance (miles) {isCalculatingDistance && <span className="text-muted-foreground text-xs">(calculating...)</span>}
                  </Label>
                  <Input
                    id="distance_miles"
                    type="number"
                    step="0.1"
                    value={formData.distance_miles}
                    onChange={(e) => setFormData({ ...formData, distance_miles: e.target.value })}
                    disabled={isCalculatingDistance}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="price">Price *</Label>
                  <Input
                    id="price"
                    type="number"
                    step="0.01"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="location_type">Location Type</Label>
                <Input
                  id="location_type"
                  value={formData.location_type}
                  onChange={(e) => setFormData({ ...formData, location_type: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={4}
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
