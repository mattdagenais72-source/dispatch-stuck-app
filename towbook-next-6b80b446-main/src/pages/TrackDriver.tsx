import { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Navigation } from "lucide-react";
import { MAPBOX_PUBLIC_TOKEN } from '@/config/mapbox';

interface Job {
  id: string;
  customer_name: string;
  pickup_location: string;
  destination: string;
  driver_latitude: number | null;
  driver_longitude: number | null;
  driver_location_updated_at: string | null;
  status: string;
}

export default function TrackDriver() {
  const { token } = useParams<{ token: string }>();
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const driverMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const pickupMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const destinationMarkerRef = useRef<mapboxgl.Marker | null>(null);

  useEffect(() => {
    const fetchJob = async () => {
      if (!token) {
        setError("Invalid tracking link");
        setLoading(false);
        return;
      }

      try {
        const { data, error: fetchError } = await supabase.functions.invoke('get-tracking-data', {
          body: { trackingToken: token }
        });

        if (fetchError) {
          console.error('Error fetching tracking data:', fetchError);
          setError("Failed to load tracking information");
          setLoading(false);
          return;
        }

        if (data.error || !data.job) {
          setError(data.error || "Job not found");
          setLoading(false);
          return;
        }

        setJob(data.job);
        setLoading(false);
      } catch (err) {
        console.error('Error:', err);
        setError("Failed to load tracking information");
        setLoading(false);
      }
    };

    fetchJob();
  }, [token]);

  useEffect(() => {
    if (!job || !mapContainerRef.current || mapRef.current) return;

    const initMap = async () => {
      // Set Mapbox access token
      mapboxgl.accessToken = MAPBOX_PUBLIC_TOKEN;

      // Initialize map
      const map = new mapboxgl.Map({
        container: mapContainerRef.current!,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [-112.0740, 33.4484], // Phoenix, AZ
        zoom: 12,
      });

      map.addControl(new mapboxgl.NavigationControl(), 'top-right');
      mapRef.current = map;

      // Wait for map to load
      await new Promise((resolve) => map.on('load', resolve));

      const bounds = new mapboxgl.LngLatBounds();
      let hasMarkers = false;

      // Geocode pickup location
      try {
        const geocodeResponse = await supabase.functions.invoke('mapbox-geocode', {
          body: { action: 'search', query: job.pickup_location }
        });

        if (geocodeResponse.data?.suggestions?.[0]) {
          const pickupCoords = geocodeResponse.data.suggestions[0].center;
          
          const pickupEl = document.createElement('div');
          pickupEl.className = 'w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg';
          
          pickupMarkerRef.current = new mapboxgl.Marker({ element: pickupEl })
            .setLngLat(pickupCoords)
            .setPopup(
              new mapboxgl.Popup({ offset: 25 })
                .setHTML(`
                  <div style="background-color: #1a1a1a; color: #ffffff; padding: 12px; border-radius: 8px; min-width: 200px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 8px;">Pickup Location</strong>
                    <p style="margin: 4px 0; font-size: 13px;">${job.pickup_location}</p>
                  </div>
                `)
            )
            .addTo(map);

          bounds.extend(pickupCoords);
          hasMarkers = true;
        }
      } catch (err) {
        console.error('Error geocoding pickup:', err);
      }

      // Geocode destination if exists
      if (job.destination) {
        try {
          const geocodeResponse = await supabase.functions.invoke('mapbox-geocode', {
            body: { action: 'search', query: job.destination }
          });

          if (geocodeResponse.data?.suggestions?.[0]) {
            const destCoords = geocodeResponse.data.suggestions[0].center;
            
            const destEl = document.createElement('div');
            destEl.className = 'w-6 h-6 bg-red-500 rounded-full border-2 border-white shadow-lg';
            
            destinationMarkerRef.current = new mapboxgl.Marker({ element: destEl })
              .setLngLat(destCoords)
              .setPopup(
                new mapboxgl.Popup({ offset: 25 })
                  .setHTML(`
                    <div style="background-color: #1a1a1a; color: #ffffff; padding: 12px; border-radius: 8px; min-width: 200px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 8px;">Destination</strong>
                      <p style="margin: 4px 0; font-size: 13px;">${job.destination}</p>
                    </div>
                  `)
              )
              .addTo(map);

            bounds.extend(destCoords);
            hasMarkers = true;
          }
        } catch (err) {
          console.error('Error geocoding destination:', err);
        }
      }

      // Add driver marker if location exists
      if (job.driver_latitude && job.driver_longitude) {
        const driverEl = document.createElement('div');
        driverEl.className = 'w-8 h-8 bg-blue-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center animate-pulse';
        driverEl.innerHTML = '<svg class="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2l3 6h5l-4 4 2 6-6-3-6 3 2-6-4-4h5l3-6z"/></svg>';
        
        driverMarkerRef.current = new mapboxgl.Marker({ element: driverEl })
          .setLngLat([job.driver_longitude, job.driver_latitude])
          .setPopup(
            new mapboxgl.Popup({ offset: 25 })
              .setHTML(`
                <div style="background-color: #1a1a1a; color: #ffffff; padding: 12px; border-radius: 8px; min-width: 200px;">
                  <strong style="font-size: 14px; display: block; margin-bottom: 8px;">Driver Location</strong>
                  <p style="margin: 4px 0; font-size: 13px;">Customer: ${job.customer_name}</p>
                  <p style="margin: 4px 0; font-size: 13px;">Status: <span style="text-transform: capitalize;">${job.status}</span></p>
                  <p style="margin: 2px 0; font-size: 11px; color: #22c55e;">● Live</p>
                </div>
              `)
          )
          .addTo(map);

        bounds.extend([job.driver_longitude, job.driver_latitude]);
        hasMarkers = true;
      }

      // Fit map to show all markers only once on initial load
      if (hasMarkers) {
        map.fitBounds(bounds, { padding: 50, maxZoom: 15 });
      }
    };

    initMap();

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [job?.id]);

  useEffect(() => {
    if (!job || !token) return;

    console.log('Setting up real-time subscription for job:', job.id);

    // Subscribe to real-time updates for this specific job
    const channel = supabase
      .channel(`job-tracking-${job.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'jobs',
          filter: `id=eq.${job.id}`,
        },
        (payload) => {
          console.log('Real-time update received:', payload);
          const updatedJob = payload.new as Job;
          setJob(updatedJob);

          // Update driver marker position without re-centering
          if (
            updatedJob.driver_latitude &&
            updatedJob.driver_longitude &&
            mapRef.current
          ) {
            const newPos: [number, number] = [
              updatedJob.driver_longitude,
              updatedJob.driver_latitude,
            ];

            console.log('Updating driver marker to:', newPos);

            if (driverMarkerRef.current) {
              driverMarkerRef.current.setLngLat(newPos);
              
              // Update popup content
              const popup = driverMarkerRef.current.getPopup();
              if (popup) {
                popup.setHTML(`
                  <div style="background-color: #1a1a1a; color: #ffffff; padding: 12px; border-radius: 8px; min-width: 200px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 8px;">Driver Location</strong>
                    <p style="margin: 4px 0; font-size: 13px;">Customer: ${updatedJob.customer_name}</p>
                    <p style="margin: 4px 0; font-size: 13px;">Status: <span style="text-transform: capitalize;">${updatedJob.status}</span></p>
                    <p style="margin: 2px 0; font-size: 11px; color: #22c55e;">● Live</p>
                  </div>
                `);
              }
            } else {
              // Create marker if it doesn't exist yet
              const driverEl = document.createElement('div');
              driverEl.className = 'w-8 h-8 bg-blue-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center animate-pulse';
              driverEl.innerHTML = '<svg class="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2l3 6h5l-4 4 2 6-6-3-6 3 2-6-4-4h5l3-6z"/></svg>';
              
              driverMarkerRef.current = new mapboxgl.Marker({ element: driverEl })
                .setLngLat(newPos)
                .setPopup(
                  new mapboxgl.Popup({ offset: 25 })
                    .setHTML(`
                      <div style="background-color: #1a1a1a; color: #ffffff; padding: 12px; border-radius: 8px; min-width: 200px;">
                        <strong style="font-size: 14px; display: block; margin-bottom: 8px;">Driver Location</strong>
                        <p style="margin: 4px 0; font-size: 13px;">Customer: ${updatedJob.customer_name}</p>
                        <p style="margin: 4px 0; font-size: 13px;">Status: <span style="text-transform: capitalize;">${updatedJob.status}</span></p>
                        <p style="margin: 2px 0; font-size: 11px; color: #22c55e;">● Live</p>
                      </div>
                    `)
                )
                .addTo(mapRef.current);
            }
          }
        }
      )
      .subscribe((status) => {
        console.log('Subscription status:', status);
      });

    return () => {
      console.log('Cleaning up subscription');
      supabase.removeChannel(channel);
    };
  }, [job?.id, token]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="w-full max-w-md mx-4">
          <CardHeader>
            <CardTitle>Error</CardTitle>
          </CardHeader>
          <CardContent>
            <p>{error || "Job not found"}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-4 max-w-6xl">
        <Card className="mb-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Navigation className="h-5 w-5" />
              Track Your Driver
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <p className="text-sm">
                <span className="font-medium">Customer:</span> {job.customer_name}
              </p>
              <p className="text-sm">
                <span className="font-medium">Pickup:</span> {job.pickup_location}
              </p>
              {job.destination && (
                <p className="text-sm">
                  <span className="font-medium">Destination:</span> {job.destination}
                </p>
              )}
              <p className="text-sm">
                <span className="font-medium">Status:</span>{" "}
                <span className="capitalize">{job.status}</span>
              </p>
              <div className="flex items-center gap-2 mt-2">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  <span className="text-xs font-medium text-green-600">Live Tracking</span>
                </div>
                {job.driver_location_updated_at && (
                  <p className="text-xs text-muted-foreground">
                    Updated: {new Date(job.driver_location_updated_at).toLocaleTimeString()}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            <div ref={mapContainerRef} className="w-full h-[600px] rounded-lg" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
