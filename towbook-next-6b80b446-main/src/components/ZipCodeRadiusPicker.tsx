import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Loader2, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { AddressAutocomplete } from './AddressAutocomplete';

interface ZipCodeRadiusPickerProps {
  onZipCodesFound: (zipCodes: string[]) => void;
  currentZipCodes: string[];
}

const ZipCodeRadiusPicker: React.FC<ZipCodeRadiusPickerProps> = ({
  onZipCodesFound,
  currentZipCodes
}) => {
  const [baseAddress, setBaseAddress] = useState('');
  const [radius, setRadius] = useState('25');
  const [isLoading, setIsLoading] = useState(false);
  const [foundZipCodes, setFoundZipCodes] = useState<string[]>([]);

  const handleFindZipCodes = async () => {
    if (!baseAddress.trim()) {
      toast.error('Please enter a base address');
      return;
    }

    if (!radius || parseFloat(radius) <= 0) {
      toast.error('Please enter a valid radius');
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('find-zip-codes-in-radius', {
        body: {
          address: baseAddress,
          radiusMiles: parseFloat(radius)
        }
      });

      if (error) throw error;

      if (data.zipCodes && data.zipCodes.length > 0) {
        setFoundZipCodes(data.zipCodes);
        toast.success(`Found ${data.zipCodes.length} zip codes in ${radius} mile radius`);
      } else {
        toast.info('No zip codes found in the specified area');
        setFoundZipCodes([]);
      }
    } catch (error) {
      console.error('Error finding zip codes:', error);
      toast.error('Failed to find zip codes. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddZipCodes = () => {
    if (foundZipCodes.length === 0) {
      toast.error('No zip codes to add');
      return;
    }

    const uniqueZipCodes = Array.from(
      new Set([...currentZipCodes, ...foundZipCodes])
    ).sort();

    onZipCodesFound(uniqueZipCodes);
    toast.success(`Added ${foundZipCodes.length} zip codes to your coverage area`);
    setFoundZipCodes([]);
  };

  return (
    <Card className="p-4 space-y-4">
      <div className="space-y-2">
        <Label htmlFor="baseAddress" className="flex items-center gap-2">
          <MapPin className="h-4 w-4" />
          Find Zip Codes by Radius
        </Label>
        <p className="text-sm text-muted-foreground">
          Enter your base location and radius to automatically find all zip codes in that area
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <Label htmlFor="baseAddress">Base Address</Label>
          <AddressAutocomplete
            id="baseAddress"
            name="baseAddress"
            placeholder="Enter your base address..."
            value={baseAddress}
            onChange={setBaseAddress}
          />
        </div>

        <div>
          <Label htmlFor="radius">Radius (miles)</Label>
          <Input
            id="radius"
            type="number"
            min="1"
            max="100"
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
            placeholder="25"
          />
        </div>

        <Button
          type="button"
          onClick={handleFindZipCodes}
          disabled={isLoading}
          className="w-full"
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Finding Zip Codes...
            </>
          ) : (
            'Find Zip Codes'
          )}
        </Button>

        {foundZipCodes.length > 0 && (
          <div className="space-y-2">
            <div className="p-3 bg-muted rounded-md">
              <p className="text-sm font-medium mb-2">
                Found {foundZipCodes.length} zip codes:
              </p>
              <p className="text-sm text-muted-foreground">
                {foundZipCodes.join(', ')}
              </p>
            </div>
            <Button
              type="button"
              onClick={handleAddZipCodes}
              variant="secondary"
              className="w-full"
            >
              Add These Zip Codes
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
};

export default ZipCodeRadiusPicker;
