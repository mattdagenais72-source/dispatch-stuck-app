import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Driver {
  id: string;
  email: string;
}

interface AssignDriverDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  currentDriverId?: string;
  onAssigned: () => void;
}

export const AssignDriverDialog = ({ 
  open, 
  onOpenChange, 
  jobId, 
  currentDriverId,
  onAssigned 
}: AssignDriverDialogProps) => {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<string>(currentDriverId || "");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      fetchDrivers();
    }
  }, [open]);

  const fetchDrivers = async () => {
    try {
      // Get all users with driver role from profiles
      const { data: driverProfiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, email, name')
        .eq('role', 'driver');

      if (profilesError) throw profilesError;

      // Map to drivers with display name (prefer name, fallback to email)
      const driversData = (driverProfiles || []).map(profile => ({
        id: profile.id,
        email: profile.name || profile.email || `Driver ${profile.id.substring(0, 8)}`
      }));

      setDrivers(driversData);
    } catch (error) {
      console.error('Error fetching drivers:', error);
      toast.error("Failed to load drivers");
    }
  };

  const handleAssign = async () => {
    if (!selectedDriver) {
      toast.error("Please select a driver");
      return;
    }

    setLoading(true);
    try {
      // Call the notify-driver edge function
      const { data, error } = await supabase.functions.invoke('notify-driver', {
        body: { jobId, driverId: selectedDriver }
      });

      if (error) throw error;

      toast.success("Driver assigned and notified via SMS");
      onAssigned();
      onOpenChange(false);
    } catch (error) {
      console.error('Error assigning driver:', error);
      toast.error("Failed to assign driver");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign Driver</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-4">
          <Select value={selectedDriver} onValueChange={setSelectedDriver}>
            <SelectTrigger>
              <SelectValue placeholder="Select a driver" />
            </SelectTrigger>
            <SelectContent>
              {drivers.map((driver) => (
                <SelectItem key={driver.id} value={driver.id}>
                  {driver.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex gap-2">
            <Button 
              onClick={handleAssign} 
              disabled={loading || !selectedDriver}
              className="flex-1"
            >
              {loading ? "Assigning..." : "Assign Driver"}
            </Button>
            <Button 
              onClick={() => onOpenChange(false)} 
              variant="outline"
              className="flex-1"
            >
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
